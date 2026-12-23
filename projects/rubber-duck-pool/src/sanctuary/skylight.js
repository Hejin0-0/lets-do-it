// How much of the sky every place on the terraces sees. The buildings and trees are laid into a coarse block of cells once,
// when they stand; from each empty cell rays go up and out, and what gets away is kept: how much, and from which side it
// comes. The light of the surroundings is weighed by it, so it is dark under the eaves, in the arcades and inside a crown.
import * as THREE from 'three/webgpu';
import { Fn, clamp, dot, float, texture3D, vec3 } from 'three/tsl';

export const CELL = 0.4, FROM = [-21, -4.4, -13], SIZE = [100, 40, 95];
const RAYS = 24, FAR = 26, [NX, NY, NZ] = SIZE;

const map = new THREE.Data3DTexture(new Uint8Array(NX * NY * NZ * 4).fill(255), NX, NY, NZ);
map.format = THREE.RGBAFormat; map.minFilter = map.magFilter = THREE.LinearFilter; map.unpackAlignment = 1;
for (let i = 0; i < map.image.data.length; i += 4) { map.image.data[i] = map.image.data[i + 2] = 128; map.image.data[i + 1] = 191; } // open sky until it is worked out
map.needsUpdate = true;

/** Fills the cells: `solid` (0..1 a cell) from the triangles of what stands still under `root`. */
export function layCells(root) {
  const solid = new Float32Array(NX * NY * NZ), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Matrix4();
  const put = (x, y, z, w) => { const i = Math.floor((x - FROM[0]) / CELL), j = Math.floor((y - FROM[1]) / CELL), k = Math.floor((z - FROM[2]) / CELL); if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ) solid[(k * NY + j) * NX + i] += w / (CELL * CELL); };
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if (!o.isMesh || /^(Far|Mid)_/.test(o.name) || !(o.castShadow || o.userData.level) || /duck|water|flame|float|steam/i.test(o.name) || [o.material].flat().some((t) => t.transparent)) return;
    const at = o.geometry.attributes.position, index = o.geometry.index, n = index ? index.count : at.count, v = (i) => (index ? index.getX(i) : i);
    if (o.isInstancedMesh) { // leaves: each is a square of its own size, half of it air
      const box = o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox), s = box.getSize(q), area = Math.max(s.x * s.z, s.x * s.y, s.y * s.z) * 0.35, mid = box.getCenter(new THREE.Vector3());
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); const e = m.elements, size = Math.hypot(e[0], e[1], e[2]); a.copy(mid).applyMatrix4(m); put(a.x, a.y, a.z, area * size * size); }
      return;
    }
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(at, v(i)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(at, v(i + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(at, v(i + 2)).applyMatrix4(o.matrixWorld);
      const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), area = q.subVectors(b, a).cross(c.clone().sub(a)).length() / 2;
      const cut = Math.min(60, Math.ceil(long / (CELL * 0.7))), share = area / ((cut * (cut + 1)) / 2);
      for (let u = 0; u < cut; u++) for (let w = 0; w < cut - u; w++) { const s = (u + 1 / 3) / cut, t = (w + 1 / 3) / cut, r = 1 - s - t; put(a.x * r + b.x * s + c.x * t, a.y * r + b.y * s + c.y * t, a.z * r + b.z * s + c.z * t, share); }
    }
  });
  return solid.map((s) => Math.min(1, s));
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

/** Works the light out for what stands under `root` now. */
export function bakeSkylight(root) {
  const sky = openSides(castSky(layCells(root))), to = map.image.data;
  for (let i = 0; i < sky.length; i++) to[i] = Math.round(255 * (i % 4 === 3 ? sky[i] : sky[i] * 0.5 + 0.5));
  map.needsUpdate = true;
}

const GROUND = 0.14; // what the ground gives back of the sky's light
/** The sky as (x, y, z) sees it, read `off` metres out along the surface's own normal `flat`. */
export const skyAt = (p, flat, off = 0.6) => texture3D(map, p.add(flat.mul(off)).sub(vec3(...FROM)).div(vec3(...SIZE.map((n) => n * CELL)))).level(0);
/** How much of the open sky's light a surface facing `n` gets there. */
export const share = Fn(([sky, n]) => clamp(sky.w.mul(0.5 + GROUND).add(dot(n, sky.xyz.mul(2).sub(1))).div(n.y.mul(0.5).add(0.5 + GROUND)), 0, float(1.1)));
