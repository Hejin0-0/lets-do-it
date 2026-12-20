import { exitHall } from './exit-hall.js';
import { verge } from './garden.js';
import { litter } from './remains.js';
import { fittings } from './fixtures.js';
import { lostToys } from './play.js';
import * as T from 'three';
import { box, group, orb, panel, piece, pipe, placard, print, rng, rod } from './kit.js';
import { ascent, blocks, exits, hall, main, passage } from './plan.js';
import { colonnade, vessel } from './masonry.js';
import { shelter } from './possessions.js';

const cream = 0xd0bfa1, teal = 0x285452, rust = 0x72533b, trim = 0x94816a, bronze = 0xb79458;
const right = Math.PI / 2;

function clock(parent, use) {
  const dial = group(parent, 0, 4.08, 0.27);
  rod(dial, [0, 0, 0], [0, 0, 0.23], 1.06, 0x303632, 'iron', 80);
  rod(dial, [0, 0, 0.22], [0, 0, 0.25], 1.01, bronze, 'brass', 80);
  panel(dial, 0, 0, 0.26, 1.99, 1.99, 'dial');
  const hour = group(dial, 0, 0, 0.28), minute = group(dial, 0, 0, 0.313);
  box(hour, 0, 0.19, 0, 0.085, 0.75, 0.025, 0x221f1d);
  box(minute, 0, 0.31, 0, 0.046, 1, 0.02, 0x221f1d);
  orb(dial, 0, 0, 0.345, 0.076, 0.076, 0.04, rust);
  use({ root: dial, id: 'clock', range: 8, kind: 'toggle', animate(t) {
    hour.rotation.z = -2.39 - t * Math.PI / 6;
    minute.rotation.z = -3.6 - t * Math.PI * 2;
  } });
  const guide = group(parent, 0, 1.62, 0.27);
  box(guide, 0, 0, 0, 3.85, 1.76, 0.14, 0x694e34, 'wood');
  for (const sign of [-1, 1]) {
    box(guide, 0, 0.867 * sign, 0.07, 3.95, 0.08, 0.12, bronze, 'brass');
    box(guide, 1.928 * sign, 0, 0.07, 0.085, 1.74, 0.12, bronze, 'brass');
  }
  panel(guide, 0, 0, 0.078, 3.79, 1.68, 'guide');
  use({ root: guide, id: 'guide', kind: 'read' });
}

export function wall(parent, room, z, openings) {
  const face = group(parent, 0, 0, z, z === room.end ? 0 : Math.PI);
  const lintel = 2.92;
  const segment = (from, to) => {
    const x = (from + to) / 2;
    box(face, x, lintel / 2, 0, to - from, lintel, 0.36, cream, 'plaster');
    box(face, x, 0.74, 0.168, to - from, 1.48, 0.054, teal, 'tile');
    box(face, x, 1.5, 0.19, to - from, 0.1, 0.08, trim, 'cap');
    box(face, x, 0.142, 0.19, to - from, 0.28, 0.09, 0x3e453b, 'stone');
  };
  let edge = -room.half;
  for (const [center, half] of openings) {
    segment(edge, center - half);
    edge = center + half;
    const jamb = group(face, center, 0, 0.08);
    box(jamb, 0, lintel, 0, 2 * half + 0.4, 0.2, 0.39, trim, 'stone');
    for (const s of [-1, 1]) box(jamb, s * (half + 0.07), lintel / 2, 0, 0.168, lintel, 0.39, trim, 'stone');
  }
  segment(edge, room.half);
  box(face, 0, (room.height + lintel) / 2, 0, room.half * 2, room.height - lintel, 0.36, cream, 'plaster');
  for (const h of [room.height - 0.38, room.height - 0.14]) box(face, 0, h, 0.2, 2 * room.half, 0.12, 0.28, trim, 'stone');
  return face;
}

export function door(parent, use, id, center, w, label, side, kind) {
  const door = group(parent, center, 0, 0.13);
  const leaf = group(door, side * w / 2, 0, 0);
  const pane = group(leaf, -side * w / 2, 0, 0);
  box(pane, 0, 1.39, 0, w, 2.78, 0.106, 0x335352, 'wood');
  for (const d of [-1, 1]) {
    for (const x of [-1, 1]) box(pane, x * (w / 2 - 0.075), 1.39, d * 0.056, 0.14, 2.78, 0.055, teal, 'wood');
    for (const y of [0.14, 1.11, 2.65]) box(pane, 0, y, d * 0.06, w, 0.156, 0.05, teal, 'wood');
    box(pane, 0, 1.93, d * 0.064, w - 0.41, 1.14, 0.03, 0x202b2b, 'metal');
    for (let i = -1; i <= 1; i++) box(pane, 0, 1.92 + i * 0.28, d * 0.09, w - 0.38, 0.04, 0.035, trim, 'iron');
    rod(pane, [-side * (w * 0.5 - 0.2), 0.93, d * 0.128], [-side * (w * 0.5 - 0.2), 1.32, d * 0.128], 0.029, bronze, 'brass');
    box(pane, 0, 0.26, d * 0.09, w - 0.14, 0.29, 0.03, 0x99816a, 'brass');
  }
  const exit = kind === 'exit';
  print(pane, 0, 1.91, exit ? 0.118 : -0.118, w - 0.25, 0.45, label, 0xebe1bf, teal, exit ? 0 : Math.PI);
  use({ id, root: door, kind, leaf: { panel: pane, width: w }, open: kind === 'passage', animate(t) { leaf.rotation.y = -side * t * 1.52; } });
}

function headwalls(parent, use) {
  const end = wall(parent, hall, hall.end, [[0, passage]]);
  const mural = group(end, 0, 5.69, 0.25);
  box(mural, 0, 0, 0, 12.55, 4.42, 0.17, 0x5c4733, 'stone');
  for (const d of [-1, 1]) {
    box(mural, 0, d * 2.22, -0.005, 12.82, 0.15, 0.3, 0x907556, 'stone');
    box(mural, d * 6.27, 0, 0, 0.145, 4.5, 0.23, trim, 'stone');
  }
  panel(mural, 0, 0, 0.09, 12.4, 4.3, null, 0, 'mosaic');
  use({ root: mural, id: 'dolphins', range: 11, kind: 'inspect' });
  for (const side of [-1, 1]) {
    const tag = panel(end, side * 5.48, 1.62, 0.231, 7.6, 3.1, null, 0, 'tag');
    if (side === -1) tag.geometry.scale(-1, 1, 1);
    door(end, use, side < 0 ? 'ward-left' : 'ward-right', side * 0.7, 1.385, 'BASIN', side, 'passage');
  }
  placard(end, use, 'aid-sign', 0, 3.14, 0.32, 2.15, 0.39, 'FIRST AID', 0x213435, 0xefe4c7);
  const entry = wall(parent, hall, hall.start, exits.map((e) => [-e.x, 1]));
  clock(entry, use);
  for (const e of exits) {
    const side = -Math.sign(e.x);
    placard(entry, use, 'exit-sign-' + e.x, -e.x, 3.18, 0.297, 2.34, 0.5, e.name, teal, 0xfde2aa);
    door(entry, use, e.href.includes('index') ? 'island' : 'sanctuary', -e.x, 1.96, e.name, side, 'exit');
    exitHall(parent, use, e);
  }
}

function divingTower(parent, use) {
  const tower = group(parent, -5.72, 0, -12.68);
  const profile = new T.Shape();
  profile.moveTo(-0.83, 0);
  profile.lineTo(0.83, 0);
  profile.bezierCurveTo(0.56, 1.96, 0.72, 2.78, 2.14, 3.05);
  profile.lineTo(-2.14, 3.05);
  profile.bezierCurveTo(-0.72, 2.78, -0.56, 1.96, -0.83, 0);
  const hole = new T.Path();
  hole.absarc(0, 1.64, 0.45, 0, Math.PI * 2);
  profile.holes.push(hole);
  const concrete = piece(tower, new T.ExtrudeGeometry(profile, { depth: 0.97, bevelSegments: 3, bevelThickness: 0.067, bevelSize: 0.053 }), cream, 'stone');
  concrete.position.z = -0.485;
  const ring = piece(tower, new T.TorusGeometry(0.46, 0.036, 9, 48), bronze, 'iron');
  ring.position.set(0, 1.64, 0.566);
  box(tower, 0, 0.13, 0, 2.05, 0.26, 1.48, trim, 'stone');
  box(tower, 0, 3.19, 0.48, 4.72, 0.275, 3.22, 0xc0ad90, 'stone');
  box(tower, 0.23, 3.38, 2.41, 0.92, 0.125, 3.6, 0xb0996f, 'wood');
  for (const d of [-1, 1]) {
    const x = 2.28 * d;
    for (let i = 0; i <= 12; i++) {
      rod(tower, [x, 3.32, -1 + i / 4], [x, 4.35, -1 + i / 4], 0.017, rust, 'iron');
    }
    for (let i = 1; i <= 6; i++) rod(tower, [x - d * i / 4, 3.33, 2], [x - d * i / 4, 4.35, 2], 0.016, rust, 'iron');
    for (const y of [3.59, 4.35]) pipe(tower, [[x, y, -1.04], [x, y, 1.88], [x - d * 0.11, y, 2], [x - d * 1.55, y, 2]], 0.032, rust, 'iron');
    const a = d * 0.31;
    pipe(tower, [[a, 0, -1.32], [a, 3.97, -1.32], [a, 4.18, -1.1], [a, 3.35, -0.69]], 0.037, 0xab9579, 'iron');
  }
  for (let i = 1; i <= 11; i++) rod(tower, [-0.3, i * 0.296, -1.32], [0.3, i * 0.296, -1.32], 0.028, rust, 'iron');
  const climb = (from) => {
    const { x, z } = tower.position;
    const side = x + (from.x > x ? 1.43 : -1.43);
    const path = [from];
    if (from.z > z - 1.08) path.push({ x: side, y: 0, z: from.z }, { x: side, y: 0, z: z - 1.64 });
    path.push({ x, y: 0, z: z - 1.64 }, { x, y: 3.38, z: z - 1.64 }, { x, y: 3.35, z: z + 0.16 },
      { x: x + 0.23, y: 3.445, z: z + 2.72 });
    return ascent(path);
  };
  use({ root: tower, id: 'diving-tower', kind: 'tower', climb });
}

function skylight(parent) {
  const random = rng(123);
  for (let i = 0; i < 30; i++) {
    box(parent, 0, 9.62, i - 15, 3.52, 0.1, 0.085, 0x645543, 'iron');
    for (let j = -2; j < 2; j++) {
      if (random() > 0.52) box(parent, (j + 0.5) * 0.86, 9.65, i - 14.5, 0.875, 0.018, 0.99, 0x9eaba4, 'glass');
    }
  }
  for (let j = -1; j <= 1; j++) box(parent, j * 0.86, 9.62, 0, 0.058, 0.08, 30, rust, 'iron');
}

function trusses(parent) {
  for (const z of [-15, 15]) box(parent, 0, 8.91, z, 20, 1.37, 0.3, cream, 'plaster');
  for (const s of [-1, 1]) {
    const side = group(parent, s * 5.85, 8.9, 0);
    side.rotation.z = -s * 0.178;
    box(side, 0, 0, 0, 8.5, 0.26, 30.3, 0x755c43, 'wood');
    for (let x = -4; x <= 4; x++) box(side, x, -0.16, 0, 0.087, 0.16, 30, 0x614531, 'wood');
    box(parent, s * 1.69, 9.54, 0, 0.15, 0.35, 30, 0x655547, 'iron');
  }
  skylight(parent);
  for (let z = -10; z <= 10; z += 5) {
    box(parent, 0, 7.81, z, 20, 0.19, 0.17, 0x463c32, 'iron');
    for (const s of [-1, 1]) {
      const strut = box(parent, s * 5, 8.53, z, 10.22, 0.2, 0.19, 0x5b4a3b, 'iron');
      strut.rotation.z = -s * 0.165;
      for (let i = 0; i < 6; i++) {
        const x = i * s * 1.4;
        rod(parent, [x, 9.35 - i * 0.23, z], [x + s * (i % 2 ? -1.4 : 1.4), 7.84, z], 0.047, rust, 'iron');
      }
    }
  }
}

export function flags(parent, use, z, width, y, torn) {
  const line = group(parent);
  const random = rng(Math.round(693 + 10 * z));
  const drift = [];
  const colors = [0xb98a35, 0x903623, 0x264743, 0xdbbf7e, 0x354354];
  const sag = (t) => y - 1.11 * Math.sin(t * Math.PI);
  const point = (t) => [(t - 0.5) * width, sag(t), z + Math.sin(t * 4.2) * 0.23];
  pipe(line, Array.from({ length: 12 }, (_, i) => point(i / 11)), 0.014, 0x664935, 'cloth');
  for (let i = 1; i < 28; i++) {
    if (torn && random() < 0.19) continue;
    const t = i / 28;
    const shape = new T.Shape();
    shape.moveTo(-0.27, 0);
    shape.lineTo(0.27, 0);
    if (torn && random() < 0.5) {
      shape.lineTo(0.12, -0.37);
      shape.lineTo(0.09, -0.18);
    }
    shape.lineTo(0.008, -0.69 + (torn ? random() * 0.24 : 0));
    const flag = piece(line, new T.ShapeGeometry(shape), colors[i % colors.length], 'cloth');
    flag.position.set(...point(t));
    const angle = random() * 0.48 - 0.3;
    flag.rotation.set(angle, random() * 0.36, -0.16 * Math.cos(t * Math.PI));
    drift.push((time) => {
      flag.rotation.x = angle + (torn ? 0.14 : 0.065) * Math.sin(1.45 * time + i * 0.65) * Math.sin(0.69 * time - t);
    });
  }
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.08);
    const end = point(side > 0 ? 1 : 0)[2];
    rod(parent, [x, y - 1.19, end], [x, y + 0.16, end], 0.018, 0x62513b, 'cloth');
    orb(line, x, y, end, 0.076, 0.088, 0.056, 0xb69568, 'brass');
  }
  use({ root: line, id: 'line-' + z, kind: 'pennants', mobile: true,
    animate(t) { line.position.y = -1.1 * t; },
    flutter(time) { for (const turn of drift) turn(time); },
  });
}

export function drained(parent, use) {
  vessel(parent, use, hall, main);
  verge(parent, hall, -1);
  colonnade(parent, use, hall, -1, 6, true);
  colonnade(parent, use, hall, 1, 6, false);
  headwalls(parent, use);
  trusses(parent);
  flags(parent, use, -7.6, 20, 5.62, true);
  flags(parent, use, 7, 20, 5.21, true);
  divingTower(parent, use);
  shelter(parent, use);
  lostToys(parent, use);
  fittings(parent, use);
  litter(parent, use);
  for (const [i, x] of blocks.entries()) {
    const root = group(parent, x, 0, main.end - 0.43);
    box(root, 0, 0.28, 0, 0.59, 0.56, 0.52, 0xc8b080, 'stone');
    box(root, 0, 0.535, 0, 0.8, 0.134, 0.77, cream, 'stone').rotation.x = 0.08;
    box(root, 0, 0.615, 0, 0.73, 0.038, 0.72, 0x74654f, 'rubber').rotation.x = 0.08;
    for (const s of [-1, 1]) print(root, 0, 0.256, s * 0.265, 0.51, 0.408, String(i + 1), cream, 0x242e29, s === 1 ? 0 : Math.PI);
    pipe(root, [[-0.26, 0.49, 0.31], [-0.27, 0.14, 0.39], [0.27, 0.14, 0.39], [0.26, 0.49, 0.31]], 0.019, rust, 'iron');
    const climb = (from) => ascent([from, { x: (x + from.x) / 2, y: 0.73, z: (from.z + root.position.z) / 2 },
      { x, y: 0.63, z: root.position.z }]);
    use({ root, id: 'block-' + (i + 1), kind: 'block', climb });
  }
}
