// Gradient noise, -1 to 1, baked once into a small block that repeats every sixteen cells. Reading it costs a surface a
// fraction of working it out at every pixel (three's mx_noise_float, whose values it matches in size and scale).
import * as THREE from 'three/webgpu';
import { Fn, If, dFdx, dFdy, float, length, nodeObject, smoothstep, texture3D, vec3 } from 'three/tsl';

const CELLS = 16, FINE = 128, COARSE = 64; // the fine block is too big for the GPU to keep at hand: read with a stride, as from afar, it cost a tenth of the frame

export function bakeNoise(SIZE = FINE) {
  // half floats: eight bits lie in steps, and where a slope is mirrored in water every step is drawn as a contour line
  const half = Uint16Array.from({ length: 4097 }, (_, i) => THREE.DataUtils.toHalfFloat(i / 2048 - 1));
  const out = new Uint16Array(SIZE ** 3), step = CELLS / SIZE, sub = SIZE / CELLS;
  // one of twelve slants at every corner of the grid, picked by a fixed rule
  const slants = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
  const pick = Uint8Array.from({ length: CELLS ** 3 }, (_, n) => {
    let h = Math.imul(n + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) % 12;
  });
  const f = Array.from({ length: sub }, (_, i) => (i + 0.5) * step), ease = f.map((t) => t * t * t * (t * (t * 6 - 15) + 10));
  const corner = new Array(8);
  for (let cz = 0; cz < CELLS; cz++) for (let cy = 0; cy < CELLS; cy++) for (let cx = 0; cx < CELLS; cx++) {
    for (let k = 0; k < 8; k++) corner[k] = slants[pick[((cz + (k >> 2)) % CELLS) * CELLS * CELLS + ((cy + ((k >> 1) & 1)) % CELLS) * CELLS + ((cx + (k & 1)) % CELLS)]];
    for (let k = 0; k < sub; k++) for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
      const x = f[i], y = f[j], z = f[k], u = ease[i], v = ease[j], w = ease[k];
      let sum = 0;
      for (let c = 0; c < 8; c++) {
        const a = c & 1, b = (c >> 1) & 1, d = c >> 2, g = corner[c];
        sum += (g[0] * (x - a) + g[1] * (y - b) + g[2] * (z - d)) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
      }
      out[((cz * sub + k) * SIZE + cy * sub + j) * SIZE + cx * sub + i] = half[Math.round(Math.max(-1, Math.min(1, sum * 0.982)) * 2048) + 2048];
    }
  }
  return out;
}

const blocks = {};
function noiseBlock(size = FINE) {
  if (blocks[size]) return blocks[size];
  const block = blocks[size] = new THREE.Data3DTexture(bakeNoise(size), size, size, size);
  block.format = THREE.RedFormat;
  block.type = THREE.HalfFloatType;
  block.minFilter = block.magFilter = THREE.LinearFilter;
  block.wrapS = block.wrapT = block.wrapR = THREE.RepeatWrapping;
  block.needsUpdate = true;
  return block;
}

/** Noise at a point as it is, however far off: for what is walked through step by step, and for what moves. */
export const plainNoise = (at, size) => texture3D(noiseBlock(size), vec3(nodeObject(at)).div(CELLS)).level(0).r;

/** Noise at a point of a surface: a vec3, or a vec2 for a flat pattern. Where its cells grow smaller than a pixel it goes to
 * its mean, 0, and is not read at all: finer than that it would only sparkle as the eye moves, and cost the most to fetch. */
const seenNoise = Fn(([at], { shaderStage }) => {
  if (shaderStage !== 'fragment') return plainNoise(at);
  const cells = length(dFdx(at)).add(length(dFdy(at))).mul(0.5).toVar(), value = float(0).toVar();
  If(cells.lessThan(CELLS / FINE), () => { value.assign(plainNoise(at)); })
    .ElseIf(cells.lessThan(1.4), () => { value.assign(plainNoise(at, COARSE).mul(float(1).sub(smoothstep(0.45, 1.4, cells)))); });
  return value;
});
export const noise = (at) => seenNoise(vec3(nodeObject(at)));
