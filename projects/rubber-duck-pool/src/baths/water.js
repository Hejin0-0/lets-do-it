import { DataTexture, LinearFilter } from 'three';
import { main, wetStart } from './plan.js';

// A 1/60 s step at 16 samples per metre keeps the Courant number below 1/sqrt(2).
const hz = 60, density = 16;
const travel = (1.46 * density / hz) ** 2;

function propagate(previous, height, width) {
  for (let i = width + 1; i < height.length - width - 1; i++) {
    const h = height[i];
    const curvature = height[i - 1] + height[i + 1] + height[i - width] + height[i + width] - 4 * h;
    previous[i] = h + 0.974 * (h - previous[i]) + travel * curvature;
  }
  for (let i = width; i < height.length; i += width) previous[i - 1] = previous[i] = 0;
}

function encode(data, height, width) {
  const scale = 512 * density / 2;
  for (let i = width, p = i * 4; i < height.length - width; i++, p += 4) {
    data[p] = 128 + (height[i - 1] - height[i + 1]) * scale;
    data[p + 1] = 128 + (height[i - width] - height[i + width]) * scale;
    data[p + 2] = 0;
  }
}

export function waves(pool) {
  const bounds = pool === main ? { ...main, start: wetStart } : pool;
  const width = bounds.half * 2 * density;
  const rows = Math.round((bounds.start - bounds.end) * density);
  const pixels = new Uint8ClampedArray(width * rows * 4);
  let last = new Float32Array(width * rows), height = new Float32Array(width * rows);
  let pending = 0;
  const texture = new DataTexture(new Uint8Array(pixels.buffer), width, rows);
  texture.magFilter = texture.minFilter = LinearFilter;
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i + 1] = 128;

  function footprint(x, z, radius, sample) {
    const u = (x + bounds.half) * density - 0.5;
    const v = (z - bounds.end) * density - 0.5;
    const extent = radius * density;
    const right = Math.min(width - 2, u + extent), bottom = Math.min(rows - 2, v + extent);
    for (let j = Math.max(1, Math.ceil(v - extent)); j <= bottom; j++) {
      for (let i = Math.max(1, Math.ceil(u - extent)); i <= right; i++) {
        const d2 = ((i - u) ** 2 + (j - v) ** 2) / (extent * extent);
        if (d2 < 1) sample(width * j + i, d2);
      }
    }
  }

  function disturb(x, z, strength) {
    footprint(x, z, 0.32, (index, d2) => {
      last[index] -= strength * 0.014 * (1 - d2) ** 3 * (1 - 5 * d2);
    });
  }

  function float({ root, radius, velocity, id }, dt) {
    const { x, z } = root.position;
    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed > 0.09) disturb(x, z, dt * Math.min(15, speed * 7));
    const hollow = id?.startsWith('swim-ring');
    footprint(x, z, 1.45 * radius, (i, d2) => {
      const shade = (1 - d2) ** 2 * (hollow ? Math.min(1, 5 * d2) : 1);
      pixels[4 * i + 2] = Math.max(pixels[4 * i + 2], 255 * shade);
    });
  }

  function update(dt, toys) {
    pending += dt * hz;
    while (pending >= 1) {
      propagate(last, height, width);
      [last, height] = [height, last];
      pending--;
    }
    encode(pixels, height, width);
    for (const toy of toys) {
      if (toy.floating && toy.root.position.z > bounds.end && toy.root.position.z < bounds.start) float(toy, dt);
    }
    texture.needsUpdate = true;
  }
  return { texture, bounds, disturb, update };
}
