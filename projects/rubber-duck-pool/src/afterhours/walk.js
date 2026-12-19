import { gates, inWing } from './layout.js';
export const ladders = [-6.6, 7.3];
export const blocks = [-4.5, -1.5, 1.5, 4.5];

export const stairs = { halfWidth: 1.8, count: 6, tread: 0.35, rise: 0.18 };
export const shallow = -stairs.count * stairs.rise;
export const deep = -2.4,
  waterline = -2.12;
const pool = (x, z) => Math.abs(x) < 6 && Math.abs(z) < 11;

export function floorAt({ x, z }) {
  if (!pool(x, z)) return 0;
  if (z > 11 - stairs.count * stairs.tread && Math.abs(x) < stairs.halfWidth) {
    return -Math.ceil((11 - z) / stairs.tread) * stairs.rise;
  }
  if (z >= 4) return shallow;
  return shallow + Math.min(1, (4 - z) / 10) * (deep - shallow);
}

function clear(p, q) {
  const { x, z } = q;
  if (z < -14.55) return inWing(x, z);
  if (Math.abs(x) > 9.35 || z > 14.4) return false;
  if (x > 7.45 && Math.abs(z - 3.5) < 2.2) return false;
  const dx = Math.abs(x),
    dz = Math.abs(z);
  if (Math.abs(z + 11.42) < 0.61 && blocks.some((b) => Math.abs(x - b) < 0.6)) return false;
  if (Math.abs(dx - 6.08) < 0.52 && ladders.some((l) => Math.abs(z - l) < 0.49)) return false;
  if (z > 8.65 && Math.abs(dx - stairs.halfWidth) < 0.2 && z < 11.63) return false;
  if (z < 8.85 || dx > stairs.halfWidth) {
    if (dx < 6.18 && dz < 11.18 && (dx > 5.82 || dz > 10.82)) return false;
  }
  return Math.abs(floorAt(q) - floorAt(p)) <= 0.2;
}

export function move(p, dx, dz) {
  const x = { x: p.x + dx, z: p.z };
  const side = clear(p, x) ? x : p;
  const z = { x: side.x, z: p.z + dz };
  return clear(side, z) ? z : side;
}

export function doorCrossed(p, q) {
  if (p.z < 14.24 && q.z >= 14.24) return gates.find((g) => Math.abs(q.x - g.x) < 0.88)?.href;
}
