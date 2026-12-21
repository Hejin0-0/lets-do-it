// The things for people and the island's dressing, drawn from the models made in Blender (tools/build_props.py:
// public/props/props.bin, its table in prop-shapes.js): where each stands, the one mesh the props layer draws (each
// vertex knowing its placement), and each placement's transform and tint written into inst every frame. The floats,
// the swan, the radio and the boat by the jetty follow the world; the rest stand where they are put: by hand round the
// pools (clear of the ducks' circuit and the swan's way), scattered over the island beyond (rocks along the rocky
// shores, shrubs on the turf, dune grass on the beach), so that the same few models make a varied place.
import { A, MAT, partsBuilder } from '@lid/diorama/parts.js';
import { srgbToLinear } from '@lid/diorama/math.js';
import { PROP_SHAPES } from './prop-shapes.js';
import { SAMPLING_SHAPES } from './sampling-shapes.js';
import { CHAIR_SHAPES } from './chair-shapes.js';
import { COOLER_SHAPES } from './cooler-shapes.js';
import { LOOKDEV_SHAPES } from './lookdev-shapes.js';
import { COOLER_SITES, LID_OPEN } from './cooler-sites.js';
import { COLONNADE, buildArchitecture } from './scenery.js';
import { STATIONS } from './radio.js';
import { P } from './layout.js';
import { isleH, isleSd, isleCover, JETTY } from './island.js';
import { oceanAt } from './ocean.js';
import { COLLECTIBLES } from './collectibles.js';

export const PROP_FLOATS = 16;   // four vec4 a placement: its 3x4 transform as rows, then its tint
const k = (v) => v * P.K;
const SHAPES = { ...PROP_SHAPES.models, ...SAMPLING_SHAPES.models, ...CHAIR_SHAPES.models, ...COOLER_SHAPES.models, ...LOOKDEV_SHAPES.models };   // each model in one table (tools/pack-props.mjs)
const PLANTS = new Set(['palm', 'palm2', 'shrub', 'shrub2', 'flowerbush', 'oleander', 'fern', 'agave', 'tuft', 'potpalm', 'potflower', 'potshrub']);
/** The lowest ground under a plant's roots (a ring round its foot), where it is seated so that no root shows on a slope. */
const soil = (model, x, z, scale) => { const r = (model.startsWith('palm') ? 0.12 : 0.16) * scale; return Math.min(isleH(x, z), ...Array.from({ length: 8 }, (_, i) => isleH(x + r * Math.cos(i * Math.PI / 4), z + r * Math.sin(i * Math.PI / 4)))); };
const STEEP = 0.12;   // the most a plant may be seated below the ground at its centre: past that it stands on a drop, its foot in the air

/** Every placement: { model, tint?, follow? ('toy0' 'toy1' 'toy2' 'swan' 'radio': posed each frame) or at, yaw, scale }; an
 * inflatable's ring [R, r, side] (its tube's radius and thickness, the side its neck or palm stands on) lets the props
 * layer let the air out of it (the world's deflate, in place of a tint). */
export const PLACEMENTS = (() => {
  const R = P.rng(11), list = [{ model: 'flamingo', follow: 'toy0', ring: [0.3, 0.103, 1] }, { model: 'palmring', follow: 'toy1', ring: [0.28, 0.11, -1] }, { model: 'ball', follow: 'toy2' },
    { model: 'swan', follow: 'swan', ring: [P.SWAN.R, P.SWAN.r, 1] }, { model: 'radio', follow: 'radio' }];
  // Each collectible is its own model (tools/create_collectibles.py, in lookdev.bin): adrift or aboard, and in the pool once summoned.
  for (const {id} of COLLECTIBLES) list.push({ model: `collectible-${id}`, follow: 'collectible', collectibleId: id });
  for (const {id} of COLLECTIBLES) list.push({ model: `collectible-${id}`, follow: 'summon', summonId: id });
  const put = (model, x, z, y, yaw = 0, scale = 1, tint) => list.push({ model, at: [x, y ?? P.terrainH(x, z), z], yaw, scale, tint });
  for (const [s, tint] of [[P.SEATS[0], '#3ab89a'], [P.SEATS[1], '#3ab89a']]) put('chair', s.at[0], s.at[1], s.y, s.yaw, 1, tint);   // the seats (P.SEATS)
  COOLER_SITES.forEach((s, coolerIndex) => {
    list.push({ model: 'cooler', ...s, coolerIndex });
    list.push({ model: 'cooler_lid', ...s, coolerIndex });
  });
  put('chair', k(0.95), k(1.65), P.LAWN, -1.75, 1, '#e8405a');
  put('parasol', k(-2.1), k(1.4), P.LAWN, 0.3, 1, '#f2c62a');   // its canopy clear of the wall
  put('parasol', k(0.2), k(2.2), undefined, 1.1, 1, '#e8405a');
  // in the planters: the left one's against the mural wall, so tall palms (a short one's crown is all below the wall's top)
  // and far enough off it that neither trunk nor frond goes into it, whichever way they lean
  for (const side of [-1, 1]) for (const z of [-1.2, -0.6]) put(z < -1 || side < 0 ? 'palm' : 'palm2', side * k(side < 0 ? 2.1 : 2.3), k(z), P.TER + 0.08, R() * 6.28, 0.85 + 0.25 * R());
  for (const [x, z] of [[-1.95, 2.15], [-1.7, 2.35], [-1.45, 2.1], [1.3, 2.25], [2.25, 2.0]]) put(R() < 0.5 ? 'palm' : 'palm2', k(x), k(z), undefined, R() * 6.28, 0.50 + 0.15 * R());   // low crowns leave the water rides visible
  for (let i = 0; i + 1 < COLONNADE.xs.length; i++) put('arch', (COLONNADE.xs[i] + COLONNADE.xs[i + 1]) / 2, COLONNADE.z, COLONNADE.lintel);
  for (const x of COLONNADE.xs) put('uplight', x, COLONNADE.z + 0.16, undefined);   // a lamp at each column's foot, lighting it up by night
  for (const [x, z, s, m] of [[-3.3, 1.5, 1.35, 'palm'], [-3.15, -0.45, 1.25, 'palm2'], [-2.7, 2.95, 1.2, 'palm']]) put(m, x, z, undefined, R() * 6.28, s);   // palms by the pool: their shade over the deck and the water
  list.push({ model: 'architecture', at: [0, 0, 0], yaw: 0, scale: 1 });   // the walls and the colonnade (built in scenery.js), lit by the lamps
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
  const own = (p) => built.push([p.at[0], p.at[2], reach(p.model) * p.scale]);   // nothing scattered under it
  const out = (x, z, m = 0.05) => Math.abs(x) > H + m || Math.abs(z) > H + m;   // beyond the courtyard
  const bays = COLONNADE.xs.slice(1).map((x, i) => (x + COLONNADE.xs[i]) / 2), wallZ = P.WALL_B + 0.27;
  bays.forEach((x, i) => {
    if (i % 2) put('daybed', x, wallZ, P.PORCH, 0, 1, ['#2a7fc8', '#e0a826', '#2aa08a', '#d8485a'][(i >> 1) % 4]);
    else put(['potpalm', 'potflower', 'potshrub', 'potpalm'][(i >> 1) % 4], x, wallZ + 0.03, P.PORCH, Q() * TAU, 1.1, ['#e8405a', '#f2a03a', '#f6efe2', '#d8307a'][(i >> 1) % 4]);
    put('hanglamp', x, COLONNADE.z, COLONNADE.lintel - 0.18);
  });
  for (const x of [-4.48, -2.24, 2.24]) put('bougain', x, P.COLS + 0.31, P.TER + 1.67, -Math.PI / 2, 0.75, '#d8307a');
  const wallTop = P.TER + 1.63, wallIn = P.WALL_L + 0.04;
  put('bougain', wallIn, 3.12, wallTop, 0, 0.8, '#d8307a');   // only at its end: the duck mural's sun and clouds have the gaps between the windows
  put('mural', P.WALL_L + 0.002, -0.3, P.TER + 0.18);
  // The authored backing extends behind its origin; bring its back face just inside the wall.
  put('art_wall', P.WALL_L + 0.002 - SAMPLING_SHAPES.models.art_wall.bounds[0][0], -0.3, P.TER + 0.18);
  // These fitted models carry block-local coordinates, compiled from this same layout.
  for (const model of ['pool_structure','whirlpool_bowl','return_glass','return_fittings','slide_flume','flume_water','architecture_lights']) put(model,0,0,0);
  put('lifebuoy', 2.98, 0.3, P.TER + .005);
  for (const [z, y] of [[-1.22, 2.2], [1.48, 2.0], [-4.55, 2.3]]) put('sconce', P.WALL_L, z, y);
  // and over the walls' outer faces, seen from the sea (between the round windows and the palms behind)
  for (const [x, c] of [[-4.3, '#d8307a'], [-1.6, '#e0589a'], [2.2, '#d8307a'], [4.7, '#e0589a']]) put('bougain', x, -H - 0.04, wallTop, Math.PI / 2, 1.1, c);
  for (const [z, c] of [[-4.45, '#e0589a'], [1.35, '#d8307a']]) put('bougain', -H - 0.04, z, wallTop, Math.PI, 1, c);
  // ----- round the pools: pots on the stone and lanterns at the lawn's corners, clear of the swan's way and the toys -----
  put('potflower', 3.05, -3.35, P.TER, 0.4, 1.1, '#f2a03a');
  put('potflower', 4.55, -0.22, P.TER, 1.3, 1.0, '#e8405a');
  put('potpalm', 4.86, 1.66, P.TER, 2.0, 1.15);
  put('potshrub', 3.86, 1.52, P.TER, 0.7, 1.0);
  for (const [x, z] of [[-4.72, 3.36], [3.22, 3.4], [4.96, 3.36]]) own(put('lantern', x, z));   // the outer two by the edge: no planting over its foot
  // Pool gear on the stone: noodles by the back corner, folded towels beside the pool chair.
  put('noodles', 3.4, -3.0, P.terrainH(3.4, -3.0));
  const tw = [P.SEATS[0].at[0] + 0.5, P.SEATS[0].at[1] + 0];   // beside the pool chair, wherever it stands
  put('towels', tw[0], tw[1], P.terrainH(tw[0], tw[1]), 27 * Math.PI / 16);
  // ----- the headland: a gate in the planting, a stepping-stone path to the pool house and the jetty -----
  for (const z of [-0.15, 1.75]) put('lantern', H + 0.22, z, undefined, 0, 1, undefined, 0.3);
  const house = [6.55, -2.6];
  put('poolhouse', house[0], house[1], P.TER - 0.02, -Math.PI / 2, 1, '#2a9ab0');
  for (const dx of [-0.6, 0, 0.6]) built.push([house[0] + dx, house[1] + 0.125, 1.0]);   // its plinth, 2.1 by 1.75: the corners too
  taken.push([house[0], -1.5, 0.45]);
  put('sconce', house[0] + 0.5, house[1] + 0.71, 1.95, -Math.PI / 2);
  const path = (pts, step, from = 0) => {   // from: stones to leave out at its start (a branch starts on a stone already laid)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = i ? 0 : from; j < n; j++) {
        const t = j / n, x = a[0] + (b[0] - a[0]) * t + (Q() - 0.5) * 0.05, z = a[1] + (b[1] - a[1]) * t + (Q() - 0.5) * 0.05;
        put('stepstone', x, z, isleH(x, z) - 0.012, Math.atan2(b[1] - a[1], b[0] - a[0]) + (Q() - 0.5) * 0.5, 0.95 + 0.15 * Q(), ['#c2b7a3', '#b3a893', '#cbc1ae'][(i + j) % 3], 0.32);   // weathered stone, not paper white in the sun
      }
    }
  };
  path([[H + 0.3, 0.8], [6.1, 0.85], [6.8, 1.0], [JETTY.x0 - 0.15, JETTY.z]], 0.36);
  path([[6.1, 0.72], [6.45, 0.0], [6.55, -0.75], [house[0], -1.42]], 0.36, 1);
  // the jetty: steps down onto the deck, three bays, the end with its ladder; lanterns along it; a rowing boat tied up
  put('jettysteps', JETTY.x0, JETTY.z, JETTY.y);
  for (const x of [JETTY.x0+1.16875,JETTY.x0+3.50625]) put('pier_dock',x,JETTY.z,JETTY.y-.5);
  for (const [x, s] of [[JETTY.x0 + 1.65, -1], [JETTY.x0 + 3.6, 1], [JETTY.x1 - 0.12, -1]]) put('lantern', x, JETTY.z + s * 0.4, JETTY.y);
  list.push({ model: 'boat', follow: 'boat', at: [JETTY.x1 - 0.55, P.SEA, JETTY.z + 0.84], yaw: 0.05, scale: 1 });
  for (let x = JETTY.x0 + 0.3; x < JETTY.x1 + 0.2; x += 0.35) built.push([x, JETTY.z, 0.5]);   // the deck, steps to end: no rock through its planks
  taken.push([JETTY.x0-.2,JETTY.z,.85]);   // the steps and their landing stay clear of coastal shrubs and rocks
  // ----- the beach: a cabana, loungers under parasols facing the sea, torches, driftwood, rock pools on the spit -----
  put('cabana', 4.35, 6.05, isleH(4.35, 6.05) - 0.035, 0.25, 1, '#2a9ab0', 0.85);
  for (const [x, z, c] of [[-1.05, 6.2, '#f2c62a'], [-0.25, 6.2, '#2a8ad8'], [2.3, 6.3, '#e8405a']]) put('lounger', x, z, isleH(x, z) + 0.01, Math.PI / 2 + (Q() - 0.5) * 0.15, 1, c, 0.55);
  put('parasol', -0.65, 5.85, undefined, 0.4, 1, '#3ab89a', 0.3);
  put('parasol', 2.95, 6.05, undefined, 1.4, 1, '#f2c62a', 0.3);
  for (const [x, z] of [[-3.3, 6.4], [-1.9, 6.85], [1.0, 6.9], [3.4, 6.95], [5.75, 6.7]]) put('torch', x, z, undefined, Q() * TAU, 1, undefined, 0.2);
  // a log lies along the slope it is on (the yaw that does, nearest the one asked), not across it: on the spit's ridge it
  // was buried at one end and in the air at the other
  const along = (x, z, yaw) => { const e = 0.05, a = Math.atan2(isleH(x - e, z) - isleH(x + e, z), isleH(x, z - e) - isleH(x, z + e)); return a + Math.PI * Math.round((yaw - a) / Math.PI); };
  put('driftwood', -6.2, 8.0, undefined, along(-6.2, 8.0, 0.5), 1.3, undefined, 0.5);
  put('driftwood', 2.1, 7.25, undefined, along(2.1, 7.25, 2.6), 1.0, undefined, 0.4);
  put('rockpool', -7.35, 8.52, undefined, 0.9, 1.4, '#ffffff', 0.5);
  put('rockpool', -5.3, 7.85, undefined, 2.2, 1.0, '#ffffff', 0.4);
  // A child's castle and bucket on the lower beach, inland of the foam; small enough to sit on its gentle contour.
  own(put('sandcastle', -3.35, 7.45, isleH(-3.35, 7.45) - 0.0004, 7 * Math.PI / 8, 0.8));
  own(put('bucket', -3.1, 7.2, isleH(-3.1, 7.2) - 0.001, 7 * Math.PI / 8, 0.75));   // the pail and its spade lie on the slope: a flatter spot, a pail's own size
  // Boards behind the cabana face the sea; lift their authored tails to the sand's surface.
  own(put('surfboards', 3.975, 5.25, isleH(3.975, 5.25) - LOOKDEV_SHAPES.models.surfboards.bounds[0][1], 25 * Math.PI / 16));
  // A coral cooler within reach of the yellow lounger, clear of its legs and the parasol.
  // ----- palms: tall ones behind the walls (their crowns over the colonnade and the window wall, leaning out; a short one's
  // would sit in the wall), some on the headland -----
  // (on the flat between a wall and the bank's drop: at the drop's lip they sank by its height, the foot hanging in the air;
  // smaller there, so that their tops stay where they were)
  for (const [x, z, yaw, s, m] of [[-3.3, -5.42, Math.PI / 2, 1.33, 'palm'], [0.55, -5.66, Math.PI / 2 + 0.4, 1.15, 'palm'], [3.75, -5.42, Math.PI / 2 - 0.3, 1.38, 'palm'],
    [-5.42, -0.35, Math.PI + 0.3, 1.26, 'palm'], [-5.6, 2.55, Math.PI - 0.2, 1.15, 'palm'], [7.35, 2.75, -0.6, 1.15, 'palm'], [6.45, 3.55, 0.9, 1.0, 'palm2'],
    [7.5, -0.6, 0.2, 1.2, 'palm2'], [5.95, -4.35, -1.2, 1.1, 'palm'], [-6.9, 8.25, 2.6, 0.95, 'palm'], [6.3, 5.9, -0.3, 0.9, 'palm2']]) put(m, x, z, isleH(x, z) - 0.02, yaw, s, undefined, 0.35);
  // ----- scattered: what grows and lies where -----
  // each scatter draws from its own stream, so a change to one no longer redraws the others; what it places still keeps
  // later ones off (taken), which ripples through their packing, mostly nearby (four hedge plants fewer: 9 of 361 move)
  let streams = 0;
  const scatter = (models, n, box, ok, { r = 0.25, scale = [0.8, 1.2], sink = 0, tints } = {}) => {
    const q = P.rng(1000 + streams++), one = (a) => a[Math.floor(q() * a.length)];
    for (let i = 0, t = 0; i < n && t < n * 200; t++) {
      const x = box[0] + q() * (box[2] - box[0]), z = box[1] + q() * (box[3] - box[1]), s = scale[0] + q() * (scale[1] - scale[0]), m = one(models);
      if (!ok(x, z) || !free(x, z, r * s, Math.max(r, reach(m)) * s) || (PLANTS.has(m) && isleH(x, z) - soil(m, x, z, s) > STEEP)) continue;
      taken.push([x, z, r * s]);
      put(m, x, z, isleH(x, z) - sink * s, q() * TAU, s, tints ? one(tints) : undefined);
      i++;
    }
  };
  const ISLE = [-9.4, -8.0, 9.4, 10.0], sd = isleSd, cover = isleCover;
  const sandy = (x, z) => z > 4.2 && x > -7.4 && x < 6.4;   // the beach and the spit (but its tip)
  const turf = (x, z) => out(x, z, 0.12) && cover(x, z)[1] > 0.8;
  const bank = (x, z) => turf(x, z) || (out(x, z) && cover(x, z)[2] > 0.5 && sd(x, z) < -0.25);
  const stone = ['#ffffff', '#f2ece2', '#e4ddd2', '#fff8ee', '#d8d2c8'], blooms = ['#e8405a', '#f2a6c8', '#f6efe2', '#f08ab0'];
  scatter(['shrub', 'flowerbush', 'oleander', 'shrub', 'fern'], 16, [H + 0.1, -4.6, H + 0.9, 3.6], (x, z) => turf(x, z) && (z < 0.05 || z > 2.0), { r: 0.2, scale: [0.9, 1.3], tints: blooms });
  scatter(['shrub', 'shrub2', 'flowerbush', 'fern', 'agave', 'oleander'], 30, [H, -5.0, 8.6, 4.4], turf, { r: 0.3, scale: [0.8, 1.3], tints: blooms });
  scatter(['agave', 'shrub2', 'tuft', 'fern', 'agave'], 26, [-7.0, -7.0, 6.0, -5.2], bank, { r: 0.22, scale: [0.8, 1.3] });
  scatter(['agave', 'shrub2', 'tuft', 'fern'], 18, [-7.2, -5.2, -5.2, 4.6], bank, { r: 0.22, scale: [0.8, 1.3] });
  scatter(['rock', 'rock2', 'ledge'], 18, [5.4, -7.4, 9.4, -4.0], (x, z) => out(x, z) && sd(x, z) > -0.7 && sd(x, z) < 0.35, { r: 0.28, scale: [1.0, 2.4], sink: 0.12, tints: stone });
  scatter(['rock', 'rock2', 'rock', 'ledge'], 140, ISLE, (x, z) => out(x, z) && !sandy(x, z) && sd(x, z) > -0.32 && sd(x, z) < 0.3, { r: 0.2, scale: [0.6, 2.2], sink: 0.12, tints: stone });
  scatter(['ledge', 'rock', 'rock2'], 50, ISLE, (x, z) => out(x, z, 0.25) && !sandy(x, z) && sd(x, z) > -0.6 && sd(x, z) < -0.12 && cover(x, z)[2] > 0.3, { r: 0.2, scale: [0.7, 1.8], sink: 0.1, tints: stone });
  scatter(['rock2', 'rock'], 8, [-9.2, 7.6, -7.2, 9.8], (x, z) => sd(x, z) > -0.4 && sd(x, z) < 0.25, { r: 0.22, scale: [0.6, 1.4], sink: 0.12, tints: stone });
  scatter(['ledge', 'rock'], 7, [5.4, -4.5, 8.4, 4.0], (x, z) => out(x, z, 0.3) && cover(x, z)[1] > 0.9, { r: 0.4, scale: [0.9, 1.5], sink: 0.16, tints: stone });
  scatter(['tuft'], 34, [-6.0, 5.22, 6.6, 6.4], (x, z) => out(x, z, 0.02) && sd(x, z) < -0.9, { r: 0.16, scale: [0.8, 1.5] });
  scatter(['tuft'], 8, [-8.6, 7.2, -4.2, 9.4], (x, z) => sd(x, z) < -0.3, { r: 0.16, scale: [0.7, 1.2] });
  scatter(['shell', 'shell', 'starfish', 'shell'], 16, [-8.0, 6.6, 6.0, 8.6], (x, z) => sandy(x, z) && sd(x, z) < -0.12 && sd(x, z) > -0.7, { r: 0.12, scale: [0.9, 1.4] });
}

const LIN = Array.from({ length: 256 }, (_, b) => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** A props file's bytes (an ArrayBuffer) against its shape table as V (ten floats a vertex: position, unit normal, linear
 * colour, kind) and I (each model's indices from its first vertex). It comes in either format: 20 bytes a vertex (position
 * float32 x3, normal snorm8 x3, kind, colour as sRGB bytes x3, a pad: build_props.py, tools/pack-props.mjs) or 40 (ten float32). */
export function decodeProps(bin, shapes, file = 'props') {
  const nv = shapes.vertices, ni = shapes.indices;
  let V;
  if (bin.byteLength === nv * 40 + ni * 4) V = new Float32Array(bin, 0, nv * 10);
  else if (bin.byteLength === nv * 20 + ni * 4) {
    const D = new DataView(bin);
    V = new Float32Array(nv * 10);
    for (let q = 0; q < nv; q++) {
      const o = q * 20, w = q * 10, n = [0, 1, 2].map((k) => D.getInt8(o + 12 + k)), l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) { V[w + k] = D.getFloat32(o + 4 * k, true); V[w + 3 + k] = n[k] / l; V[w + 6 + k] = LIN[D.getUint8(o + 16 + k)]; }
      V[w + 9] = D.getUint8(o + 15);
    }
  } else throw new Error(`${file} does not match its shape table; rebuild assets (npm run assets:props, assets:map, assets:lookdev)`);
  return { V, I: new Uint32Array(bin, bin.byteLength - ni * 4, ni) };
}

/** A props file as fetched (an ArrayBuffer): a build sends it gzipped (vite.config.js), the dev server as it is. Gzip is
 * read only when the length fits neither layout, so a raw file that happens to start with gzip's two bytes stays raw. */
export async function unpackProps(bin, shapes) {
  if ([20, 40].some((b) => bin.byteLength === shapes.vertices * b + shapes.indices * 4)) return bin;
  const u = new Uint8Array(bin, 0, 2);
  return u[0] === 0x1f && u[1] === 0x8b ? new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bin;
}

/** The props' models (props.bin, fetched next to the page) as the one mesh the layer draws: position, normal, colour,
 * kind and the placement's number, 11 floats a vertex. */
export async function loadProps() {
  const read = async (file, shapes) => {
    const r = await fetch(new URL(`props/${file}`, document.baseURI));
    if (!r.ok) throw new Error(`props/${file}: ${r.status}`);
    const { V, I } = decodeProps(await unpackProps(await r.arrayBuffer(), shapes), shapes, `props/${file}`);
    return Object.fromEntries(Object.entries(shapes.models).map(([k, m]) => [k, { ...m, V, I }]));
  };
  const [base, sampling, chair, cooler, lookdev] = await Promise.all([read('props.bin', PROP_SHAPES), read('sampling.bin', SAMPLING_SHAPES), read('resort-chair.bin', CHAIR_SHAPES), read('resort-cooler.bin', COOLER_SHAPES), read('lookdev.bin', LOOKDEV_SHAPES)]);
  const models = { ...base, ...sampling, ...chair, ...cooler, ...lookdev, architecture: architecture() };   // later tables replace earlier models of the same name
  const ms = PLACEMENTS.map((p) => models[p.model]);
  const vert = new Float32Array(ms.reduce((n, m) => n + m.vertices, 0) * 11), index = new Uint32Array(ms.reduce((n, m) => n + m.indices, 0));
  let v = 0, i = 0;
  ms.forEach((m, pi) => {
    for (let q = 0; q < m.vertices; q++) { vert.set(m.V.subarray((m.vertex + q) * 10, (m.vertex + q + 1) * 10), (v + q) * 11); vert[(v + q) * 11 + 10] = pi; }
    for (let q = 0; q < m.indices; q++) index[i + q] = m.I[m.index + q] + v;
    v += m.vertices; i += m.indices;
  });
  // Acrylic has its own compact non-shadow-casting mesh.
  const opaque=[],glass=[];
  for(let i=0;i<index.length;i+=3) {const k=vert[index[i]*11+9];(k>=13&&k<=14?glass:opaque).push(index[i],index[i+1],index[i+2]);}
  const remap=new Map(), glassVert=[],glassIndex=glass.map(i=>{
    if(!remap.has(i)){remap.set(i,remap.size);glassVert.push(...vert.subarray(i*11,(i+1)*11));}
    return remap.get(i);
  });
  return { vert, index:new Uint32Array(opaque), glassVert:new Float32Array(glassVert), glassIndex:new Uint32Array(glassIndex) };
}
/** The courtyard's walls and colonnade (scenery.js) as a model of the props' kind: plaster where they are matte, plastic where painted. */
function architecture() {
  const B = partsBuilder();
  buildArchitecture(B);
  const { vert: pv, index: I } = B.done(), n = pv.length / 11, V = new Float32Array(n * 10);
  for (let q = 0; q < n; q++) { V.set(pv.subarray(q * 11, q * 11 + 9), q * 10); V[q * 10 + 9] = pv[q * 11 + 9] === MAT.MATTE ? 6 : 4; }
  return { vertex: 0, vertices: n, index: 0, indices: I.length, V, I };
}

/** Where each lamp's light comes from (block-local x, y, z) and how strong it is: the renderer lights the ground, the grass
 * and the props round them by night. */
export const LAMPS = PLACEMENTS.filter((p) => LIGHT[p.model]).map((p) => [...A.apply(A.mul(A.t(...p.at), A.ry(p.yaw), A.s(p.scale)), LIGHT[p.model][0]), LIGHT[p.model][1]]);

/** The palms' crowns, which the gulls fly over (block-local x, z, radius, top): each one's drawn footprint as a disc. */
const PALMS = PLACEMENTS.filter((p) => p.at && (p.model === 'palm' || p.model === 'palm2'));
export const CROWNS = PALMS.map((p) => {
  const [lo, hi] = SHAPES[p.model].bounds, M = A.mul(A.t(...p.at), A.ry(p.yaw), A.s(p.scale)), a = A.apply(M, [lo[0], 0, lo[2]]), b = A.apply(M, [hi[0], 0, hi[2]]);
  return [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.hypot(a[0] - b[0], a[2] - b[2]) / 2, p.at[1] + hi[1] * p.scale];
});

/** What hides the sea from the sea chair (block-local x, z, radius, and for a crown the height its fronds hang down to):
 * palm trunks, torch and lamp posts and parasol poles, and the palms' crowns. The world keeps a visit's item out from
 * behind them. */
// ponytail: each post counts at its foot; a palm that leans far would need its trunk as a segment.
const POST = { palm: .1, palm2: .07, torch: .04, lantern: .05, parasol: .03 };
// Each palm model's fronds (its leaves in lookdev.bin, model units; tests/props-place.test.mjs checks them against the file): the lowest tip's
// height, and the farthest tip from the centre of its footprint.
export const FRONDS = { palm: { low: 2.259, reach: 1.408 }, palm2: { low: 0.673, reach: 0.737 } };
export const SEA_VIEW_OCCLUDERS = [...PLACEMENTS.filter((p) => p.at && POST[p.model]).map((p) => [p.at[0], p.at[2], POST[p.model] * p.scale]),
  ...PALMS.map((p, i) => [CROWNS[i][0], CROWNS[i][1], FRONDS[p.model].reach * p.scale, p.at[1] + FRONDS[p.model].low * p.scale])];

const TINTS = PLACEMENTS.map((p) => (p.tint ? srgbToLinear(p.tint) : [1, 1, 1]));
const FIXED = PLACEMENTS.map((p) => (p.at ? A.mul(A.t(...p.at), A.ry(p.yaw), A.s(p.scale)) : null));
// In the pool an item is a toy among the ducks; out at sea, ten units off, it is drawn larger so it can be seen from the sea
// chair, and floats with only its lowest DRAFT (model units) under the surface, whatever the model.
const COLLECTIBLE_SCALE = .8, COLLECTIBLE_SEA_SCALE = 1.3, COLLECTIBLE_DRAFT = .02, COLLECTIBLE_BOB = .025, COLLECTIBLE_BOB_RATE = 1.5, COLLECTIBLE_ABOARD_HEIGHT = .3, COLLECTIBLE_ABOARD_OFFSET = .5;
const LIFT = PLACEMENTS.map((p) => (p.follow === 'collectible' ? (-LOOKDEV_SHAPES.models[p.model].bounds[0][1] - COLLECTIBLE_DRAFT) * COLLECTIBLE_SEA_SCALE : 0));
const BOAT_PLACEMENT = PLACEMENTS.find((p) => p.follow === 'boat');
const HIDDEN = A.s(0); // Degenerate geometry casts no shadow and covers no pixels.

/** Both authored walls stay loaded; switch their visibility without rebuilding GPU resources. */
export function setMural(W, name) {
  if (name !== 'cartoon' && name !== 'artwall') throw new RangeError('Mural must be cartoon or artwall');
  W.mural = name;
  return name;
}

/** The boat by the jetty, riding the sea as it is drawn there (the waves summed as a flyer's, calmed as the shallows calm them). */
function boatAt(p, t, boat) {
  const [x, , z] = boat && boat.state !== 'moored' ? boat.p : p.at, calm = 0.4 + 0.6 * P.ss(0, 1, isleSd(x, z)), [h, gx, gz] = oceanAt(x, z, t);
  return A.mul(A.t(x, P.SEA + h * calm, z), A.ry((boat && boat.state !== 'moored' ? boat.yaw : p.yaw) + 0.04 * Math.sin(t * 0.3)), A.rz(Math.atan(gx * calm) * 0.8), A.rx(-Math.atan(gz * calm) * 0.8));
}

/** The tops of the items adrift in the world W, where poseProps draws them now: [[x, y, z]] (for their glints, fx.js). */
export function adriftTops(W) {
  return (W.collectibles?.adrift ?? []).map(({ id, at: [x, z] }) => {
    const i = PLACEMENTS.findIndex(p => p.follow === 'collectible' && p.collectibleId === id), [h] = oceanAt(x, z, W.time);
    const top = LOOKDEV_SHAPES.models[PLACEMENTS[i].model].bounds[1][1] * COLLECTIBLE_SEA_SCALE;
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
    if ((p.model === 'mural' && W.mural === 'artwall') || (p.model === 'art_wall' && W.mural !== 'artwall')) m = HIDDEN;
    if (p.follow === 'swan') { body = W.swan; m = A.q(W.swan.q, F.origin(W.swan, o), 1); }
    else if (p.follow === 'radio') m = A.mul(A.t(P.RADIO[0], P.TER + 0.012 * bob, P.RADIO[1]), A.ry(0.4 + 0.03 * Math.sin(W.time * Math.PI * (bpm / 120))), A.s(1, 1 + 0.03 * bob, 1));   // bobbing to its station's beat
    else if (p.follow === 'boat') m = boatAt(p, W.time, W.boat);
    else if (p.follow === 'collectible') {
      const item = collectibles.get(p.collectibleId);
      if (item?.state === 'adrift') {
        const [x,z] = item.at, [h] = oceanAt(x,z,W.time);
        m = A.mul(A.t(x, P.SEA + h + LIFT[i] + COLLECTIBLE_BOB * Math.sin(W.time * COLLECTIBLE_BOB_RATE), z), A.s(COLLECTIBLE_SEA_SCALE));
      } else if (item?.state === 'aboard') {
        m = A.mul(boatAt(BOAT_PLACEMENT, W.time, W.boat), A.t((W.boat.aboard.indexOf(item.id) - (W.boat.aboard.length - 1) / 2) * COLLECTIBLE_ABOARD_OFFSET, COLLECTIBLE_ABOARD_HEIGHT, 0), A.s(COLLECTIBLE_SEA_SCALE));
      } else m = HIDDEN;
    }
    else if (p.follow === 'summon') {
      body = summons.get(p.summonId);
      const carried = body ? null : W.summons?.carried(p.summonId);   // under the gull sent for it, fading with it
      m = body ? A.q(body.q, F.origin(body, o), COLLECTIBLE_SCALE) : carried ? A.q(carried.q, carried.p, COLLECTIBLE_SCALE * carried.alpha) : HIDDEN;
    }
    else if (p.follow) { body = W.toys[+p.follow.slice(3)]; m = A.q(body.q, F.origin(body, o), 1); }
    const out = base + PROP_FLOATS * i, c = p.ring || TINTS[i];
    buf.set(m, out);
    buf[out + 12] = c[0]; buf[out + 13] = c[1]; buf[out + 14] = c[2]; buf[out + 15] = p.ring ? body.deflate : 0;
  });
}
