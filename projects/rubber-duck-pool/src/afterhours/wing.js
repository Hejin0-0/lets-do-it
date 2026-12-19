import { clinic } from './clinic.js';
import { natatorium } from './natatorium.js';
import { toys } from './toys.js';
import { palace } from './gallery.js';
import { clinicRoom, leisure, gallery, rooms, level, passage } from './layout.js';

const brass = 0xac824e,
  blue = 0x396766,
  cream = 0xe1cf9f;
const sides = [-1, 1];

function corridor({ box, bar, print }, near, far, sign, back) {
  const z = (near + far) / 2,
    length = near - far;
  box(0, -0.11, z, 2 * passage, 0.22, length, 0xafaa91, 'deck');
  box(0, 3.22, z, 3, 0.24, length, 0x756956, 'wall');
  for (const side of sides) {
    box(side * (passage + 0.1), 1.6, z, 0.2, 3.2, length, 0xa8aa97, 'wall');
    box(side * passage, 0.7, z, 0.06, 1.4, length, blue, 'tile');
    box(side * passage, 1.45, z, 0.12, 0.085, length, brass, 'metal');
    box(side * 1.06, 0.006, z, 0.1, 0.01, length, blue, 'prop');
    for (const x of [1.1, 1.26]) bar([side * x, 2.87, near], [side * x, 2.87, far], 0.047, brass);
  }
  for (const end of [near, far]) {
    for (const side of sides) box(side * passage, 1.35, end, 0.19, 2.7, 0.32, 0x543f2b, 'wood');
    box(0, 2.73, end, 3, 0.18, 0.34, 0x493925, 'wood');
    box(0, 2.58, end, 1.86, 0.025, 0.085, 0xffd59a, 'lamp');
  }
  box(0, 3.03, z, 1.25, 0.05, 0.19, 0xffe1be, 'lamp');
  print(sign, 0, 2.86, far + 0.26, 1.35, 0.4);
  print(back, 0, 2.86, near - 0.26, 1.35, 0.4, Math.PI);
}

function endWall({ box }, room, z) {
  const d = z === room.near ? 1 : -1;
  const color = room === gallery ? 0x646052 : 0xb6b39a;
  const kind = room === gallery ? 'marble' : 'wall';
  const span = room.half - passage;
  for (const s of sides) {
    const x = (s * (room.half + passage)) / 2;
    box(x, 1.35, z + 0.12 * d, span, 2.7, 0.24, color, kind);
    if (room === clinicRoom) box(x, 0.78, z - 0.02 * d, span, 1.56, 0.07, blue, 'tile');
  }
  if (room !== leisure || d === 1)
    box(0, (room.height + 2.7) / 2, z + 0.12 * d, room.half * 2, room.height - 2.7, 0.24, color, kind);
  else box(0, 2.94, z + 0.12 * d, 22, 0.48, 0.24, blue, 'prop');
}

function flooring({ box }, room) {
  const { near, far, half, pool } = room;
  const depth = near - far,
    z = (near + far) * 0.5;
  if (!pool) {
    box(0, -0.12, z, half * 2, 0.24, depth, 0x9da3a3, 'deck');
    box(0, room.height + 0.08, z, half * 2, 0.16, depth, 0x666969, 'wall');
    for (const s of sides) {
      box(s * (half + 0.09), room.height / 2, z, 0.18, room.height, depth, 0x919d9f, 'wall');
      box(s * half, 0.79, z, 0.08, 1.58, depth, 0x417173, 'tile');
      box(s * half, 1.58, z, 0.12, 0.115, depth, 0x15252f, 'wood');
      box(s * 2, 3.83, z, 0.12, 0.14, depth, 0x493e36, 'metal');
    }
    return;
  }
  const style = room === gallery ? 'marble' : 'deck';
  const pz = (pool.near + pool.far) / 2;
  for (const s of sides) {
    box((s * (half + pool.half)) / 2, -0.16, z, half - pool.half, 0.32, depth, cream, style);
    box(s * (pool.half + 0.12), 0.018, pz, 0.25, 0.044, pool.near - pool.far, brass, 'metal');
    const start = s === 1 ? near : far,
      end = s === 1 ? pool.near : pool.far;
    box(0, -0.16, (start + end) / 2, pool.half * 2, 0.32, Math.abs(start - end), cream, style);
    box(0, 0.018, end + s * 0.12, pool.half * 2 + 0.5, 0.044, 0.25, brass, 'metal');
  }
  box(0, level - 0.01, pz, 2 * pool.half, 0.02, pool.near - pool.far, 0x206981, 'water');
}

export function wing(kit) {
  corridor(kit, -15, clinicRoom.near, 'infirmary', 'back');
  corridor(kit, clinicRoom.far, leisure.near, 'park', 'infirmary');
  corridor(kit, leisure.far, gallery.near, 'shrine', 'park');
  for (const room of rooms) {
    flooring(kit, room);
    endWall(kit, room, room.near);
    if (room !== gallery) endWall(kit, room, room.far);
  }
  clinic(kit);
  natatorium(kit);
  toys(kit);
  palace(kit);
  const { print } = kit;
  print('park', 0, 3, clinicRoom.far + 0.2, 1.86, 0.5);
  print('back', 0, 3, clinicRoom.near - 0.2, 1.48, 0.48, Math.PI);
  print('park', 0, 3, gallery.near - 0.2, 1.48, 0.48, Math.PI);
  print('shrine', 0, 2.93, leisure.far + 0.2, 2.1, 0.43);
  print('infirmary', 0, 3, leisure.near - 0.2, 1.48, 0.48, Math.PI);
}
