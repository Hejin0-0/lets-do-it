export const gates = [
  { x: 3.4, label: '1   섬', href: './index.html' },
  { x: -3.4, label: '2   성소', href: './sanctuary.html' },
];

export const passage = 1.4;
export const clinicRoom = { near: -20, far: -29, half: 4.8, height: 3.9 };
export const leisure = {
  near: -34,
  far: -62,
  half: 11,
  height: 10,
  rails: [-42, -54],
  slideX: 7.55,
  pool: { near: -38, far: -58, half: 6.5 },
};
export const gallery = {
  near: -69,
  far: -91,
  half: 9,
  height: 9.4,
  rails: [-75, -84],
  pool: { near: -73, far: -86, half: 4 },
};
export const rooms = [clinicRoom, leisure, gallery];
export const level = -0.12;
export const columns = [-72, -77, -82, -87];

export function inWing(x, z) {
  if (z < gallery.far + 0.42) return false;
  const room = rooms.find((r) => z < r.near - 0.35 && z > r.far + 0.35);
  if (!room) return Math.abs(x) < passage - 0.23;
  const dx = Math.abs(x);
  if (dx > room.half - 0.45) return false;
  if (room === clinicRoom) {
    if (x < -2.24 && z < -20.8 && z > -28.2) return false;
    return !(x > 1.44 && z < -21.8 && z > -28.7);
  }
  const pool = room.pool;
  if (dx < pool.half + 0.23 && z < pool.near + 0.23 && z > pool.far - 0.23) return false;
  if (room.rails.some((r) => Math.abs(z - r) < 0.6) && dx < pool.half + 0.7 && (room === gallery || x < 0)) return false;
  if (room === leisure) return !(x > 0 && x < room.slideX + 2.49 && z < -49.35 && z > -54.65);
  if (dx < 1.55 && z < -86.25) return false;
  return !columns.some((c) => Math.abs(dx - 6.55) < 0.74 && Math.abs(z - c) < 0.74);
}
