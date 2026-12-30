// Rubber Duck Pool — the island round the courtyard. The courtyard is the engine's square block (layout.js); the land
// beyond its edges is drawn here: a sandy beach running down from the courtyard's front into the sea (a spit curling
// off its left end), a grassy headland on the right with the jetty, low rocky banks under the back and left walls and
// a rocky point at the back right. The coast is a signed distance (isleSd, negative on land) mirrored in WGSL for the
// sea's shallows and surf; the ground's height (isleH) meets the block's own at its edge, so no cut side shows.
// Nothing here moves or is simulated: the ducks and the floats stay in the block.
import { P } from './layout.js';

const { HALF, SEA, TER, clamp, ss, mix } = P;

// the coast: a box with a radius at each corner (front right, back right, front left, back left), a sand spit and a
// rocky point blended in, and a wiggle that grows away from the courtyard (so the shore never comes within a step of it)
const BOX = { c: [0.9, 0.675], b: [7.3, 7.225], r: [2.0, 1.6, 2.4, 0.9] };
const SPIT = { a: [-4.2, 7.55], b: [-8.6, 8.9], r: 0.5 };
const POINT = { a: [6.6, -5.6], b: [8.3, -6.6], r: 0.6 };
/** How far outside the courtyard's square (x, z) is. */
const outside = (x, z) => Math.hypot(Math.max(Math.abs(x) - HALF, 0), Math.max(Math.abs(z) - HALF, 0));
function sdBox(px, pz) {
  const b = BOX.b, r = BOX.r[px > 0 ? (pz > 0 ? 0 : 1) : (pz > 0 ? 2 : 3)];
  const qx = Math.abs(px) - b[0] + r, qz = Math.abs(pz) - b[1] + r;
  return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - r;
}
function sdCap(x, z, cap) {
  const a = cap.a, b = cap.b, ex = b[0] - a[0], ez = b[1] - a[1];
  const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1);
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) - cap.r;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const wiggle = (x, z) => 0.26 * Math.sin(0.83 * x + 0.6 * z + 1.1) + 0.16 * Math.sin(1.9 * x - 1.3 * z + 2.3) + 0.08 * Math.sin(3.7 * x + 2.9 * z + 0.4);
/** Signed distance to the coast (units, negative on land). */
export function isleSd(x, z) {
  let d = sdBox(x - BOX.c[0], z - BOX.c[1]);
  d = smin(d, sdCap(x, z, SPIT), 1.2);
  d = smin(d, sdCap(x, z, POINT), 0.9);
  return d + wiggle(x, z) * ss(0.25, 1.2, outside(x, z));
}
/** How deep the sea floor lies under the sea's level, at sd out from the coast: a shelf, then away into the deep. */
export const seaDepth = (sd) => 0.55 * (1 - Math.exp(-sd / 1.5)) + 0.04 * sd + 0.02 * Math.max(sd - 1.5, 0) ** 2;
/** How much of their height the waves keep over the shallows: whole a step out (where a flyer lands), a little under half
 * against the rocks, none on the beach, which they reach as a sheet of water (renderer.js swash). */
export const shoreCalm = (x, z) => mix(mix(0.4, 0, ss(4.4, 5.6, z)), 1, ss(0, 1, isleSd(x, z)));

/** How much a place is beach (the front) and spit, which run down to the sea slowly; the rest drops to it within a step. */
function beachness(x, z) { return ss(4.4, 5.6, z) * (1 - ss(5.4, 7.0, x)); }
function spitness(x, z) { return ss(-4.6, -6.2, x) * ss(6.4, 7.4, z); }
/** The courtyard's ground at its edge nearest (x, z), its steps there (a curb's end, the front's) spread along the edge
 * as the land leaves it, 0.6 either side within its first 0.1 (one row of the island's grid): kept as a cliff, the grid
 * ramped it anyway and the ramp read as rock, a smear on the lawn; spread by distance alone, it stayed steep across. */
function edgeH(x, z, e) {
  const cx = clamp(x, -HALF, HALF), cz = clamp(z, -HALF, HALF), w = 0.6 * ss(0, 0.1, e), ax = Math.abs(x) > HALF, az = Math.abs(z) > HALF;
  if (w <= 0 || ax === az || e >= 0.6) return P.terrainH(cx, cz);   // at the edge itself, round a corner, or past where it counts
  let s = 0;
  for (let k = 0; k < 16; k++) {   // fine enough that the average climbs a step as a slope, not as stairs
    const o = ((k + 0.5) / 8 - 1) * w;
    s += ax ? P.terrainH(cx, clamp(cz + o, -HALF, HALF)) : P.terrainH(clamp(cx + o, -HALF, HALF), cz);
  }
  return s / 16;
}
/** The ground's height anywhere (inside the courtyard, the courtyard's own). */
export function isleH(x, z) {
  if (Math.abs(x) <= HALF && Math.abs(z) <= HALF) return P.terrainH(x, z);
  const sd = isleSd(x, z);
  if (sd > 0) return SEA - seaDepth(sd);
  const e = outside(x, z), edge = edgeH(x, z, e);
  const top = mix(edge, TER + 0.08 * ss(-4.4, -5.2, z) - 0.2 * ss(3.0, 5.0, z), ss(0, 0.6, e));
  const bch = beachness(x, z), spit = spitness(x, z), L = mix(mix(0.55, 2.4, bch), 1.0, spit);
  const soft = Math.max(bch, spit), W = Math.min(1, 0.9 * (e - sd));   // sand leaves the courtyard level and only then runs down, so no crease shows at the seam
  const t = clamp(Math.max(-sd / L, mix(1 - e / 0.3, 1 - ss(0, W, e), soft)), 0, 1);
  const p = mix(1 - (1 - t) ** 2.4, t, soft);   // banks drop steeply to the water and round off on top; sand runs straight down
  // the rocky banks broken into knuckles and ledges, most of all midway down
  const knobs = (1 - soft) * 4 * t * (1 - t) * ss(0, 0.4, e) * (P.vnoise(x * 2.6 + 11, z * 2.6) - 0.5 + 0.5 * (P.vnoise(x * 6.3, z * 6.3 + 7) - 0.5));
  return SEA + (top - SEA) * p + 0.22 * knobs;
}
export function isleNormal(x, z) {
  const e = 0.02, nx = -(isleH(x + e, z) - isleH(x - e, z)) / (2 * e), nz = -(isleH(x, z + e) - isleH(x, z - e)) / (2 * e), l = Math.hypot(nx, 1, nz);
  return [nx / l, 1 / l, nz / l];
}
/** What covers the ground beyond the courtyard: [sand, grass, rock] (each 0..1, summing to 1). */
export function isleCover(x, z) {
  // (not on the seam: there the courtyard's steps stand as they are)
  const n = isleNormal(x, z), h = isleH(x, z), steep = ss(0.86, 0.68, n[1]) * ss(0, 0.1, outside(x, z)) * (1 - ss(0.2, 0.6, beachness(x, z)));   // a dune's side is sand
  const turf = (1 - beachness(x, z)) * (1 - spitness(x, z)) * ss(SEA + 0.22, SEA + 0.4, h)
    * (1 - ss(P.FRONT + 0.35, P.FRONT + 0.8, z) * ss(0.65, 0.15, outside(x, z) + 0.25 * (P.vnoise(x * 4, z * 4) - 0.5)));   // the courtyard's beach runs a little way in under the palms
  const rock = Math.max(steep, (1 - beachness(x, z)) * (1 - spitness(x, z)) * ss(SEA + 0.24, SEA + 0.08, h));
  const grass = (1 - rock) * turf, sand = 1 - rock - grass;
  return [sand, grass, rock];
}

/** How far the skirt under the land's seam reaches in from the block's edge, and how far down. */
export const SKIRT = [0.03, 0.05];
/** The land beyond the courtyard as a mesh on a grid 0.1 across (its lines on the block's edges), down to a little
 * under the sea (the sea is drawn over the rest): position, normal, cover (sand, grass, rock), 9 floats a vertex. */
export function isleMesh() {
  const D = 0.1, X0 = -10.2, X1 = 13.6, Z0 = -9.6, Z1 = 11.6, nx = Math.round((X1 - X0) / D), nz = Math.round((Z1 - Z0) / D);
  const vert = [], index = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const at = (i, j) => [X0 + i * D, Z0 + j * D].map((v) => Math.round(v * 1e4) / 1e4);   // exact on the block's edges
  const H = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = at(i, j), u = (x - JETTY.x0) / 0.58, h = isleH(x, z);
    H[j * (nx + 1) + i] = u > 0 && u < 1.4 && Math.abs(z - JETTY.z) < 0.46 ? Math.min(h, JETTY.y + 0.285 * (1 - u) - 0.06) : h;   // dug out under the jetty's steps
  }
  const heights = (i, j) => [H[j * (nx + 1) + i], H[j * (nx + 1) + i + 1], H[(j + 1) * (nx + 1) + i], H[(j + 1) * (nx + 1) + i + 1]];
  const deep = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz || Math.max(...heights(i, j)) < SEA - 0.32;   // under the sea, where the floor goes on in the backdrop (renderer.js seaFloor)
  const vtx = (i, j) => {
    const k = j * (nx + 1) + i;
    if (id[k] < 0) {
      const [x, z] = at(i, j), seam = Math.abs(Math.abs(x) - HALF) < 1e-6 || Math.abs(Math.abs(z) - HALF) < 1e-6;
      id[k] = vert.length / 9;
      const rim = [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => deep(i - a, j - b)) ? 8 : 0;   // its last cells dive, or a low look through the sea would pass beneath them and see the block from below (fsIsle draws them as the floor that goes on past them)
      vert.push(x, H[k] + (seam ? 0.004 : 0) - rim, z, ...isleNormal(x, z), ...isleCover(x, z));   // a hair over the block's edge, so no crack shows its cut side
    }
    return id[k];
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [x, z] = at(i, j), [x1, z1] = at(i + 1, j + 1);
    if (x >= -HALF - 1e-6 && x1 <= HALF + 1e-6 && z >= -HALF - 1e-6 && z1 <= HALF + 1e-6) continue;   // the courtyard's own ground
    if (deep(i, j)) continue;
    const a = vtx(i, j), b = vtx(i + 1, j), c = vtx(i, j + 1), d = vtx(i + 1, j + 1);
    index.push(a, c, b, b, c, d);
  }
  // Seen from the courtyard, that hair is a slit onto the sea far below: a skirt from the seam in and down under the
  // block's top closes it (drawn both sides; from outside it is under the land).
  const [i0, i1] = [-HALF, HALF].map((v) => Math.round((v - X0) / D)), [j0, j1] = [-HALF, HALF].map((v) => Math.round((v - Z0) / D));
  const skirt = (cells, dx, dz) => {
    let prev;
    for (const [q, [i, j]] of cells.entries()) {
      const [x, z] = at(i, j), top = vtx(i, j), foot = vert.length / 9;
      const low = Math.min(...cells.slice(Math.max(q - 1, 0), q + 2).map(([a, b]) => H[b * (nx + 1) + a]));   // down past a step beside it (the front's, at z = FRONT)
      vert.push(x + dx * SKIRT[0], low - SKIRT[1], z + dz * SKIRT[0], ...isleNormal(x, z), ...isleCover(x, z));
      if (prev) index.push(prev[0], prev[1], top, top, prev[1], foot);
      prev = [top, foot];
    }
  };
  const run = (a, b, f) => Array.from({ length: b - a + 1 }, (_, q) => f(a + q));
  skirt(run(j0, j1, (j) => [i1, j]), -1, 0); skirt(run(j0, j1, (j) => [i0, j]), 1, 0);
  skirt(run(i0, i1, (i) => [i, j1]), 0, -1); skirt(run(i0, i1, (i) => [i, j0]), 0, 1);
  return { vert: new Float32Array(vert), index: new Uint32Array(index) };
}

/** The turf's blades of grass, strewn over the land's own triangles (isleMesh) where they are green, a square unit's worth
 * at a time: five vertices a blade, each its root (x, y, z), its side (-1..1) and how far up it is (0..1). bare(x, z): kept
 * clear (paths, floors). On the banks, where the renderer paints grass in patches over the earth, a blade also says how level
 * its ground is: 4 more on its side for each step (vsTurf). */
export function isleBlades({ vert, index }, each, bare) {
  const R = P.rng(29), out = [], at = (i, k) => vert[index[i] * 9 + k];
  let due = 0;
  for (let i = 0; i < index.length; i += 3) {
    const green = (at(i, 7) + at(i + 1, 7) + at(i + 2, 7)) / 3, up = Math.min(at(i, 4), at(i + 1, 4), at(i + 2, 4));
    const bank = (at(i, 8) + at(i + 1, 8) + at(i + 2, 8)) / 3 > 0.4 && Math.min(at(i, 1), at(i + 1, 1), at(i + 2, 1)) > SEA + 0.24;
    if (!bank && green < 0.28 || up < 0.2) continue;
    const [a, b] = [1, 2].map((q) => [0, 1, 2].map((k) => at(i + q, k) - at(i, k)));   // by the slope's own area, so the bank down to the rocks is as thick
    due += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2 * each * (bank ? 1 : Math.min(1, (green - 0.28) / 0.25));
    for (; due >= 1; due--) {
      let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const [x, y, z, , ny] = [0, 1, 2, 3, 4].map((k) => at(i, k) + u * (at(i + 1, k) - at(i, k)) + v * (at(i + 2, k) - at(i, k)));
      if (!bare(x, z)) out.push(x, y, z, bank ? 4 + 4 * Math.round(ny * 32) : 0);
    }
  }
  const n = out.length / 4, V = new Float32Array(n * 25), I = new Uint32Array(n * 9), C = [[-1, 0], [1, 0], [-0.62, 0.5], [0.62, 0.5], [0, 1]];
  for (let b = 0; b < n; b++) {
    C.forEach((c, q) => { const o = b * 4; V.set([out[o], out[o + 1], out[o + 2], c[0] + out[o + 3], c[1]], (b * 5 + q) * 5); });
    I.set([0, 1, 3, 0, 3, 2, 2, 3, 4].map((q) => b * 5 + q), b * 9);
  }
  return { vert: V, index: I };
}

/** The jetty: out from the headland along z = JETTY.z, its deck at y, from the top of its steps at x0 to its end at x1. */
export const JETTY = (() => {
  const z = 1.0, y = 1.0;
  let x0 = HALF + 0.5;
  while (isleH(x0 + 0.15, z) > TER - 0.025) x0 += 0.05;   // the steps start where the headland's edge begins to fall
  return { z, y, x0, bays: 3, x1: x0 + 0.6 + 3 + 1.1 };
})();
/** Out to sea from the courtyard's front (front) or right side, at along: the first place a step past the shore (and
 * past the jetty's end, off the headland). */
export function offshore(front, along) {
  let o = HALF;
  while (isleSd(front ? along : o, front ? o : along) < 1.1 && o < 40) o += 0.05;
  return !front && Math.abs(along - JETTY.z) < 0.8 ? Math.max(o, JETTY.x1 + 0.6) : o;
}

// The same coast in WGSL (the sea's shallows, its surf), and the depth of the sea floor there
const f = (v) => v.toFixed(4);
export const ISLE_WGSL = /* wgsl */ `
fn isleOutside(p: vec2f) -> f32 { return length(max(abs(p) - vec2f(HALF), vec2f(0.0))); }
fn isleBox(p: vec2f) -> f32 {
  var r = select(${f(BOX.r[3])}, ${f(BOX.r[2])}, p.y > 0.0);
  if (p.x > 0.0) { r = select(${f(BOX.r[1])}, ${f(BOX.r[0])}, p.y > 0.0); }
  let q = abs(p) - vec2f(${f(BOX.b[0])}, ${f(BOX.b[1])}) + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, vec2f(0.0))) - r;
}
fn isleCap(p: vec2f, a: vec2f, b: vec2f, r: f32) -> f32 {
  let e = b - a;
  let t = clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0);
  return length(p - a - e * t) - r;
}
fn isleSmin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
fn isleSd(p: vec2f) -> f32 {
  var d = isleBox(p - vec2f(${f(BOX.c[0])}, ${f(BOX.c[1])}));
  d = isleSmin(d, isleCap(p, vec2f(${SPIT.a.map(f)}), vec2f(${SPIT.b.map(f)}), ${f(SPIT.r)}), 1.2);
  d = isleSmin(d, isleCap(p, vec2f(${POINT.a.map(f)}), vec2f(${POINT.b.map(f)}), ${f(POINT.r)}), 0.9);
  let w = 0.26 * sin(0.83 * p.x + 0.6 * p.y + 1.1) + 0.16 * sin(1.9 * p.x - 1.3 * p.y + 2.3) + 0.08 * sin(3.7 * p.x + 2.9 * p.y + 0.4);
  return d + w * smoothstep(0.25, 1.2, isleOutside(p));
}
fn seaDepth(sd: f32) -> f32 { let s = max(sd, 0.0); let far = max(s - 1.5, 0.0); return 0.55 * (1.0 - exp(-s / 1.5)) + 0.04 * s + 0.02 * far * far; }
fn shoreCalm(p: vec2f, sd: f32) -> f32 { return mix(mix(0.4, 0.0, smoothstep(4.4, 5.6, p.y)), 1.0, smoothstep(0.0, 1.0, sd)); }
`;
