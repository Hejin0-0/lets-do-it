// What is worked out while the page builds its shaders: the coarse versions of the shapes and what each place sees of the sky.
// It runs in a worker (aside.js) and must not load three.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { SIZE } from './sky-cells.js';

const RAYS = 24, FAR = 26, [NX, NY, NZ] = SIZE;

export const simplifierReady = MeshoptSimplifier.ready;

/** The triangles that are left of a shape when nothing may move by more than `error` metres; without an `index`: the `points` in order. */
export function fewer({ points, index = null, error, rules = [] }) {
  const n = points.length / 3, all = new Uint32Array(index ? index.length : n), short = new Int32Array(n).fill(-1), long = [];
  for (let i = 0; i < all.length; i++) { const v = index ? index[i] : i; if (short[v] < 0) short[v] = long.push(v) - 1; all[i] = short[v]; }
  const used = new Float32Array(long.length * 3); long.forEach((v, i) => { for (let k = 0; k < 3; k++) used[i * 3 + k] = points[v * 3 + k]; });
  return MeshoptSimplifier.simplify(all, used, 3, 0, error, ['ErrorAbsolute', 'Prune', 'Permissive', ...rules])[0].map((v) => long[v]);
}

/** What each cell sees of the sky: [the mean way the light comes, times how much gets in (3)…, how much (1)]. */
export function castSky(solid) {
  const ways = Array.from({ length: RAYS }, (_, i) => { const y = (i + 0.5) / RAYS, a = i * Math.PI * (3 - Math.sqrt(5)), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const seen = new Float32Array(NX * NY * NZ * 4);
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const n = (k * NY + j) * NX + i; if (solid[n] > 0.98) continue;
    for (const [dx, dy, dz] of ways) {
      let clear = 1;
      for (let s = 1; s < FAR && clear > 0.03; s++) { const x = Math.round(i + dx * s), y = Math.round(j + dy * s), z = Math.round(k + dz * s); if (y >= NY || x < 0 || z < 0 || x >= NX || z >= NZ) break; clear *= 1 - solid[(z * NY + y) * NX + x]; }
      seen[n * 4] += dx * clear; seen[n * 4 + 1] += dy * clear; seen[n * 4 + 2] += dz * clear; seen[n * 4 + 3] += clear;
    }
  }
  for (let i = 0; i < seen.length; i++) seen[i] /= RAYS;
  // a cell full of stone takes the light of the free ones round it, and none is left alone with its few rays
  const out = new Float32Array(seen.length);
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const n = ((k * NY + j) * NX + i) * 4; let sum = 1e-5;
    for (let c = Math.max(0, k - 1); c <= Math.min(NZ - 1, k + 1); c++) for (let b = Math.max(0, j - 1); b <= Math.min(NY - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(NX - 1, i + 1); a++) {
      const q = (c * NY + b) * NX + a, w = (1 - solid[q]) ** 2 * (a === i && b === j && c === k ? 4 : 1); if (!w) continue; sum += w; for (let e = 0; e < 4; e++) out[n + e] += seen[q * 4 + e] * w;
    }
    for (let e = 0; e < 4; e++) out[n + e] /= sum;
  }
  return out;
}

/** Opens the sky toward the sides of the block: the last cells are read for everything beyond them, out to the horizon. */
export function openSides(sky, over = 8) {
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const t = Math.min(1, Math.min(i, k, NX - 1 - i, NZ - 1 - k) / over), keep = t * t * (3 - 2 * t); if (keep === 1) continue;
    for (let j = 0; j < NY; j++) for (let e = 0; e < 4; e++) { const n = ((k * NY + j) * NX + i) * 4 + e, clear = [0, 0.5, 0, 1][e]; sky[n] = clear + (sky[n] - clear) * keep; }
  }
  return sky;
}

/** The picture the shaders read: each part of the sky as 0..255. */
export const skyBytes = (solid) => Uint8Array.from(openSides(castSky(solid)), (v, i) => Math.round(255 * (i % 4 === 3 ? v : v * 0.5 + 0.5)));

/** Takes jobs one after the other, since one may need what the one before it left; `post` gets each answer, `made` null if it failed. */
export function backroom(post, ready = simplifierReady) {
  const shapes = new Map(), kept = new Map(); let last = Promise.resolve();
  const work = async ({ n, shape, points, solid, of, index, error, rules }) => {
    if (solid) return skyBytes(solid);
    await ready;
    if (points) shapes.set(shape, points);
    if (of && !kept.has(of)) throw new Error('the shape it starts from failed');
    const made = fewer({ points: shapes.get(shape), index: of ? kept.get(of) : index, error, rules }); kept.set(n, made); return made;
  };
  return (job) => { last = last.then(() => work(job)).then((made) => post({ n: job.n, made }), (e) => post({ n: job.n, made: null, why: String(e) })); };
}

if (typeof WorkerGlobalScope !== 'undefined') { const take = backroom((answer) => self.postMessage(answer)); self.onmessage = ({ data }) => take(data); }
