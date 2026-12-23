// The island's foot: the wooded bank behind its walls, the worn boulders along the water, and how far the sea is from them.
import * as THREE from 'three/webgpu';
import { vec2 } from 'three/tsl';
import { V, TAU, own, heap, vert, boulder, trace, swirl } from './shapes.js';
import { SEA, footDist } from './grounds.js';

/** Where the big trees behind the walls stand; the bank bulges out to hold each. */
export const GREENS = [[-22.0, -10.9], [-12.4, -17.0], [-3.4, -15.8], [5.2, -16.2], [13.6, -15.9], [20.6, -8.6], [21.4, 0.4]];
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How far the natural bank reaches out from the walls at (x, z): behind the island and round its sides, not in front. */
function bankReach(x, z) {
  const back = 1 - ease(1.2, 5.4, z); if (!back) return 0;
  let r = 3.5 + swirl(x * 0.21, z * 0.21, 3, 5) * 1.0;
  for (const [a, b] of GREENS) r += 1.9 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 7);
  return r * back;
}
/** Metres from the land's edge, bank and all: less than 0 on it. */
export const landDist = (x, z) => footDist(x, z) - bankReach(x, z);
/** The bank's height at (x, z): it climbs from the water's edge to a shelf against the wall, in lumps and hollows. */
export function bankTop(x, z) {
  const e = -landDist(x, z);
  return SEA - 0.55 + 1.35 * ease(-0.6, 1.1, e) + 1.15 * ease(0.7, 3.4, e) + (swirl(x * 0.55, z * 0.55, 1, 9) * 0.30 + swirl(x * 1.6, z * 1.6, 4, 9) * 0.10 + swirl(x * 4.4, z * 4.4, 7, 9) * 0.03) * ease(-0.4, 0.8, e);
}
/** The bank itself, one skin over a grid. */
function buildBank(h) {
  const S = 0.24, X = 28, Z0 = -21.5, Z1 = 6, nx = Math.round((2 * X) / S), nz = Math.round((Z1 - Z0) / S), at = new Map(), E = 0.05;
  const lot = (i, j) => {
    const k = j * (nx + 1) + i; if (at.has(k)) return at.get(k);
    const x = -X + i * S, z = Z0 + j * S, e = -landDist(x, z), n = V(bankTop(x - E, z) - bankTop(x + E, z), 2 * E, bankTop(x, z - E) - bankTop(x, z + E)).normalize();
    const id = e > -1.0 && footDist(x, z) > -0.45 && bankReach(x, z) > 0.25 ? vert(h, x, bankTop(x, z), z, n.x, n.y, n.z, x, z, 0.5, 0) : -1;
    at.set(k, id); return id;
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = lot(i, j), b = lot(i + 1, j), c = lot(i, j + 1), d = lot(i + 1, j + 1); if (a >= 0 && b >= 0 && c >= 0 && d >= 0) h.i.push(a, c, b, b, c, d); }
}

/** The boulders under the arches and along the bank's foot: [{ x, z, top, r, seed }]. */
export function shoreRocks() {
  const out = [], edge = trace(landDist, 15.6, 9, 0.2);
  let s = 0, k = 0;
  while (s < edge.long) {
    const q = edge.at(s), seaward = q.nz > 0.35 && q.z > 8, r = 0.55 + own(k, 1) ** 1.5 * (seaward ? 0.75 : 1.25), off = r * (seaward ? 0.75 : 0.1) + own(k, 2) * (seaward ? 1.6 : 1.3) - (seaward ? 0 : 0.5), x = q.x + q.nx * off, z = q.z + q.nz * off;
    s += r * (seaward ? 1.55 : 1.15); k++;
    if (Math.abs(x + 3.8) < 2.0 && z > 19) continue; // the pier's water stays open
    if (seaward && own(k, 5) < 0.34) continue; // so do some of the arches
    const top = seaward ? SEA + 0.30 + own(k, 3) * 0.9 : SEA + 0.35 + own(k, 3) * (0.5 + r * 0.7);
    out.push({ x, z, top, r, seed: k });
    if (own(k, 6) > (seaward ? 0.55 : 0.3)) { const f = 0.28 + own(k, 7) * 0.5; out.push({ x: x + q.nx * (r + f * 0.7) + q.tx * (own(k, 4) - 0.5) * 1.4, z: z + q.nz * (r + f * 0.7) + q.tz * (own(k, 4) - 0.5) * 1.4, top: SEA + 0.18 + own(k, 0) * 0.35, r: f, seed: k + 500 }); }
    // and one now and then breaks through the bank above it
    if (!seaward && own(k, 8) > 0.45) { const b = 0.40 + own(k, 9) * 0.55, u = x - q.nx * (1.6 + own(k, 10) * 1.5), w = z - q.nz * (1.6 + own(k, 10) * 1.5); if (footDist(u, w) > 0.2 && bankReach(u, w) > 1 && GREENS.every(([p, o]) => Math.hypot(p - u, o - w) > 1.3)) out.push({ x: u, z: w, top: bankTop(u, w) + 0.12 + own(k, 11) * 0.45, r: b, seed: k + 900 }); }
  }
  return out.filter((q) => !(Math.abs(q.x + 3.8) < 1.9 && q.z > 19));
}
export function buildRocks(rocks) {
  const h = heap(), q = new THREE.Quaternion(), e = new THREE.Euler();
  buildBank(h);
  for (const { x, z, top, r, seed } of rocks) {
    const tall = Math.max(0.35, Math.min(1.2, (top - SEA + 0.55) / 1.5)) * (0.85 + own(seed, 2) * 0.3);
    boulder(h, seed % 23, { sunk: true, detail: r > 0.8 ? 6 : 4, m: new THREE.Matrix4().compose(V(x, top - tall * 0.92, z), q.setFromEuler(e.set((own(seed, 1) - 0.5) * 0.36, own(seed, 3) * TAU, (own(seed, 0) - 0.5) * 0.36)), V(r * (0.95 + own(seed, 4) * 0.4), tall, r * (0.8 + own(seed, 5) * 0.4))), id: seed });
  }
  return h;
}

const SPAN = 88, TEXELS = 352, MID = [0, 3]; // the field covers 88 m round the island, four texels to the metre
/** Metres from the nearest rock that stands out of the water, as a picture the sea can read: { texture, uvAt(xz) }. */
export function shoreField(rocks) {
  const d = new Float32Array(TEXELS * TEXELS).fill(1e3), texel = SPAN / TEXELS;
  const world = (k, axis) => (k + 0.5) * texel - SPAN / 2 + MID[axis];
  for (let j = 0; j < TEXELS; j++) for (let i = 0; i < TEXELS; i++) if (landDist(world(i, 0), world(j, 1)) < -0.15) d[j * TEXELS + i] = 0;
  for (const { x, z, r } of rocks) {
    const i0 = Math.round((x - MID[0] + SPAN / 2) / texel - 0.5), j0 = Math.round((z - MID[1] + SPAN / 2) / texel - 0.5), n = Math.ceil(r / texel);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * texel < r * 0.9) d[(j0 + j) * TEXELS + i0 + i] = 0;
  }
  // two sweeps carry each distance on to its neighbours
  const far = (k) => d[k] ?? 1e3, slant = texel * Math.SQRT2;
  const sweep = (from, by) => {
    for (let n = 0, k = from; n < d.length; n++, k += by) {
      const i = k % TEXELS;
      if (i) d[k] = Math.min(d[k], d[k - 1] + texel, far(k - 1 - TEXELS) + slant, far(k - 1 + TEXELS) + slant);
      if (i < TEXELS - 1) d[k] = Math.min(d[k], d[k + 1] + texel, far(k + 1 - TEXELS) + slant, far(k + 1 + TEXELS) + slant);
      d[k] = Math.min(d[k], far(k - TEXELS) + texel, far(k + TEXELS) + texel);
    }
  };
  sweep(0, 1); sweep(d.length - 1, -1);
  const texture = new THREE.DataTexture(Uint16Array.from(d, (v) => THREE.DataUtils.toHalfFloat(v)), TEXELS, TEXELS, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, uvAt: (xz) => xz.sub(vec2(...MID)).div(SPAN).add(0.5) };
}
