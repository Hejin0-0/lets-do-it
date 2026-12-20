import * as T from 'three';
import { box, group, orb, piece, print, rod } from './kit.js';
import { clamp, hall, passageEnd } from './plan.js';

const brass = 0xb9945b, iron = 0x534434, blue = 0x204045;
const length = passageEnd - hall.start + 1.3;

function cage(root, z, side) {
  const x = side * 0.88;
  box(root, x, 1.76, z, 0.09, 0.34, 0.23, iron, 'iron');
  orb(root, x - side * 0.06, 1.76, z, 0.068, 0.127, 0.089, 0xf3ae5b, 'light');
  for (const s of [-1, 1]) {
    rod(root, [x - side * 0.12, 1.62, z + s * 0.045], [x - side * 0.12, 1.9, z + s * 0.045], 0.008, iron, 'iron');
    box(root, x - side * 0.09, 1.76 + s * 0.096, z, 0.10, 0.014, 0.17, iron, 'iron');
  }
}

function velvet(parent, side, color) {
  const leaf = group(parent, side * 0.985, 0, passageEnd - 1.18);
  const cloth = new T.PlaneGeometry(1, 1, 72, 24);
  const a = cloth.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const s = a.getX(i) + 0.5, t = a.getY(i) + 0.5;
    const wave = Math.sin(s * 29.6 + 0.24 * Math.sin(t * 5 + side) + 0.65 * t * s);
    a.setXYZ(i, -side * s * (0.978 + 0.022 * Math.sin(t * Math.PI)),
      0.027 + 2.723 * t + 0.024 * wave * (1 - t), (0.078 + 0.018 * t) * wave + 0.01 * Math.cos(s * 73));
  }
  cloth.computeVertexNormals();
  piece(leaf, cloth, color, 'cloth');
  for (const offset of [0.075, 0.126]) {
    const cord = new T.PlaneGeometry(1, 1, 72, 1);
    const b = cord.attributes.position;
    for (let i = 0; i < b.count; i++) {
      const j = 24 * 73 + i % 73;
      b.setXYZ(i, a.getX(j), a.getY(j) + offset + 0.016 * b.getY(i), a.getZ(j) - 0.013);
    }
    cord.computeVertexNormals();
    piece(leaf, cord, brass, 'brass');
  }
  return leaf;
}

export function exitHall(parent, use, exit) {
  const root = group(parent, exit.x, 0, hall.start);
  box(root, 0, -0.089, length * 0.5, 2.15, 0.18, length, 0x676250, 'deck');
  box(root, 0, 2.918, length * 0.5, 2.3, 0.19, length, 0x866e53, 'plaster');
  for (const side of [-1, 1]) {
    box(root, side * 1.142, 1.445, length / 2, 0.28, 2.89, length, 0x8d8776, 'plaster');
    box(root, side * 0.982, 0.65, length / 2, 0.052, 1.3, length, blue, 'tile');
    for (const y of [0.093, 1.31]) box(root, side * 0.964, y, length / 2, 0.078, 0.11, length, brass, 'metal');
    rod(root, [side * 0.77, 2.60, 0.25], [side * 0.77, 2.60, length], 0.062, iron, 'iron');
    for (let i = 0; i < 4; i++) {
      const z = 0.48 + 2.53 * i;
      box(root, side * 0.938, 1.38, z, 0.074, 2.76, 0.15, iron, 'iron');
      rod(root, [side * 0.77, 2.62, z], [side * 0.77, 2.82, z], 0.024, iron, 'iron');
    }
    cage(root, side < 0 ? 2.35 : 6.4, side);
  }
  const frame = group(parent, exit.x, 0, passageEnd - 1.39, Math.PI);
  box(frame, 0, 2.68, 0, 2.03, 0.32, 0.19, blue, 'wood');
  print(frame, 0, 2.68, 0.11, 1.57, 0.245, exit.name, 0xe3d2a3, blue);
  const rail = group(parent, exit.x);
  const curtains = [-1, 1].map(side => velvet(rail, side, exit.x > 0 ? 0x982f26 : 0x205861));
  use({ id: 'curtain-' + exit.x, kind: 'curtain', root: rail, mobile: true, draw(player) {
    const t = clamp((player.z - passageEnd + 4.3) / 2.68, 0, 1);
    for (const panel of curtains) panel.scale.x = 1 - 0.89 * t * t * (3 - 2 * t);
  } });
}
