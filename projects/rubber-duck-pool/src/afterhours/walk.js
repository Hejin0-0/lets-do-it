export const stairs = { halfWidth: 1.8, count: 6, tread: 0.35, rise: 0.18 };
export const shallow = -stairs.count * stairs.rise;
export const deep = -2.4, waterline = -2.12;
export const pool = (x, z) => Math.abs(x) < 6 && Math.abs(z) < 11;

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
  if (Math.abs(x) > 9.35 || Math.abs(z) > 14.55) return false;
  if (x > 7.45 && Math.abs(z - 3.5) < 2.2) return false;
  const dx = Math.abs(x), dz = Math.abs(z);
  if (z > 8.85 && Math.abs(dx - stairs.halfWidth) < 0.2 && z < 11.2) return false;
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
