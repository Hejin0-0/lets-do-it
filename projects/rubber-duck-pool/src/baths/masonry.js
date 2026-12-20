import * as T from 'three';
import { box, graffiti, group, piece, pipe, placard, rng, rod } from './kit.js';
import { bath, basin, bedLevel, bottom, hall, ladderSides, main, risers, shallow, slope } from './plan.js';

const bone = 0xe5d5af, blue = 0x276766, oxide = 0x806042, steel = 0xa1a09c;
const halfTurn = Math.PI, right = halfTurn / 2;

function coping(parent, width) {
  box(parent, 0, 0, 0, width, 0.105, 0.42, bone, 'cap');
  box(parent, 0, 0.054, 0, width, 0.007, 0.046, blue, 'enamel');
  box(parent, 0, 0.004, -0.33, width, 0.018, 0.2, 0x392f29, 'grate');
}

function links(parent, use, pool, side, z) {
  const root = group(parent, pool.half * side, 0, z, -side * right);
  const depth = pool === main ? -basin(z) : 1.6;
  const metal = pool === bath ? 'brass' : pool === main ? 'iron' : 'metal';
  const tint = pool === bath ? 0xe4b360 : steel;
  for (const x of [-0.29, 0.29]) {
    pipe(root, [[x, 0, -0.39], [x, 0.66, -0.39], [x, 0.83, -0.26], [x, 0.87, 0.04],
      [x, 0.8, 0.19], [x, 0.58, 0.25], [x, 0.02, 0.25], [x, 0.14 - depth, 0.25],
      [x, 0.08 - depth, 0.12], [x, 0.08 - depth, 0]], 0.032, tint, metal, 46);
    rod(root, [x, 0, -0.39], [x, 0.065, -0.39], 0.087, pool === main ? oxide : tint, metal, 20);
    if (pool === bath) {
      for (const h of [0.09, 0.62]) {
        rod(root, [x, h - 0.018, -0.39], [x, h + 0.018, -0.39], 0.046, tint, metal, 20);
      }
      pipe(root, [[x, 0.23, -0.39], [x, 0.54, -0.225], [x, 0.55, -0.075], [x, 0.42, -0.035],
        [x, 0.364, -0.113], [x, 0.431, -0.146]], 0.016, tint, metal, 29);
    }
  }
  for (let y = -0.23; y > -depth + 0.1; y -= 0.295) {
    box(root, 0, y, 0.25, 0.56, 0.045, 0.113, tint, metal);
    box(root, 0, y + 0.026, 0.25, 0.48, 0.01, 0.076, 0x373c35, 'rubber');
  }
  use({ root, id: 'ladder-' + z + '-' + side, kind: 'ladder', side, z });
}

function entryStair(parent, use) {
  const { height, count, width, depth } = risers;
  for (let i = 0; i < count; i++) {
    const z = main.start - (i + 0.5) * depth;
    const h = (count - i) * height;
    box(parent, 0, -height * (i + 1) - h / 2, z, width, h, depth, 0xb8b194, 'tile');
    box(parent, 0, -height * (i + 1) + 0.004, z - 0.13, width, 0.01, 0.066, blue, 'enamel');
  }
  for (const sign of [-1, 1]) {
    const rail = group(parent, sign * width / 2, 0, main.start);
    pipe(rail, [[0, 0, 0.46], [0, 0.8, 0.46], [0, 0.96, 0.3], [0, 0.95, -0.1],
      [0, -0.12, -2.09], [0, -0.18, -2.34], [0, shallow, -2.34]], 0.037, steel, 'iron', 36);
    use({ root: rail, id: 'handrail-' + sign, kind: 'stairs', side: sign });
  }
}

function poolEnds(parent, use, pool) {
  const { start, end, half } = pool;
  for (const z of [start, end]) {
    const deep = z === end;
    const wall = group(parent, 0, 0, z, deep ? 0 : halfTurn);
    box(wall, 0, -1.51, -0.1, 2 * half, 3, 0.2, 0x9dc1ac, 'pool');
    if (z === start && pool === main) {
      for (const side of [-1, 1]) coping(group(wall, side * (half + risers.width / 2) / 2, 0, -0.13), half - risers.width / 2);
    } else coping(group(wall, 0, 0, -0.13), half * 2);
    if (pool === main) placard(wall, use, 'depth-' + z, deep ? 0 : 3.18, -0.36, 0.008, 0.8, 0.255, deep ? '2.55 m' : '1.05 m', bone, 0x283a38);
  }
}

export function vessel(parent, use, room, pool) {
  const { start, end, half } = pool;
  const length = start - end, middle = (start + end) / 2;
  const deck = (x, z, w, d) => box(parent, x, -0.13, z, w, 0.26, d, room === hall ? 0xb4a38b : 0xcebf9e, 'deck');
  const edge = room.half + 0.32;
  deck(0, (room.start + start) / 2, half * 2, room.start - start);
  deck(0, (room.end + end) / 2, half * 2, end - room.end);
  for (const side of [-1, 1]) {
    deck(side * (half + edge) / 2, (room.end + room.start) / 2, edge - half, room.start - room.end);
    const cap = group(parent, side * (half + 0.13), 0, middle, -side * right);
    coping(cap, length + 0.66);
    box(parent, side * (half + 0.1), -1.51, middle, 0.2, 3, length, 0x8dbdb0, 'pool');
    if (ladderSides(pool).includes(side)) for (const z of pool.rails) links(parent, use, pool, side, z);
  }
  poolEnds(parent, use, pool);
  if (pool === main) {
    const span = slope.high - slope.low;
    const bed = (z, y, len) => piece(parent, new T.PlaneGeometry(2 * half, len), 0x9bb6a4, 'pool')
      .translateY(y).translateZ(z);
    bed((start + slope.high) / 2, shallow, start - slope.high).rotation.x = -right;
    bed((slope.low + end) / 2, bottom, slope.low - end).rotation.x = -right;
    bed((slope.high + slope.low) / 2, (shallow + bottom) / 2, Math.hypot(span, shallow - bottom))
      .rotation.x = -right - Math.atan2(shallow - bottom, span);
    entryStair(parent, use);
  } else box(parent, 0, bedLevel - 0.1, middle, 2 * half, 0.2, length, 0x85b3ac, 'pool');
}

export function arch(parent, spring, radius, yTop, deep, color, skin = 'plaster') {
  const s = new T.Shape();
  s.moveTo(-radius, spring);
  s.absarc(0, spring, radius, Math.PI, 0, true);
  s.lineTo(radius, yTop);
  s.lineTo(-radius, yTop);
  s.closePath();
  const cornice = piece(parent, new T.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }), color, skin);
  cornice.position.z = -deep / 2;
}

export function rim(parent, spring, radius, z, thickness, color, skin) {
  const points = Array.from({ length: 25 }, (_, i) => {
    const a = i * Math.PI / 24;
    return [radius * Math.cos(a), spring + radius * Math.sin(a), z];
  });
  return pipe(parent, points, thickness, color, skin, 48);
}

function sash(parent, x, y, w, h, random, broken) {
  if (broken && random() < 0.43) {
    const edge = new T.Shape();
    edge.moveTo(0, 0);
    for (let i = 1; i < 7; i++) edge.lineTo(w * i / 7, h * random() * 0.46);
    edge.lineTo(w, 0);
    piece(parent, new T.ShapeGeometry(edge), 0xc7c6b6, 'glass').position.set(x - w / 2, y - h / 2, 0.02);
  } else {
    const pane = piece(parent, new T.PlaneGeometry(w, h), 0xb7c4c4, 'glass');
    pane.position.set(x, y, 0.02);
  }
}

function fanlight(bay, use, id, width, height, sill, broken, random) {
  const parent = group(bay);
  const r = width / 2;
  const bar = (a, b, radius = 0.022) => rod(parent, a, b, radius, 0x484332, 'iron', 6);
  rim(parent, height, r, 0, 0.065, 0x504435, 'iron');
  rim(parent, height, r * 0.42, 0, 0.029, 0x4a3828, 'iron');
  for (let i = 1; i < 10; i++) {
    const a = i * Math.PI / 10;
    bar([0, height, 0], [r * Math.cos(a), height + r * Math.sin(a), 0]);
  }
  const w = width / 5, h = (height - sill) / 6;
  function fixedPanes() {
    for (let col = 0; col <= 5; col++) {
      const x = -width / 2 + col * w;
      bar([x, sill, 0], [x, height, 0], col % 2 ? 0.026 : 0.037);
      if (col < 5) for (let j = 0; j < 6; j++) {
        if (col === 4 && j === 1) continue;
        sash(parent, x + w / 2, sill + h * (j + 0.5), w, h, random, broken);
      }
    }
    for (let i = 0; i <= 6; i++) {
      const y = sill + h * i;
      box(parent, 0, y, 0, width, i === 6 ? 0.09 : 0.042, 0.072, 0x4d4336, 'iron');
    }
    box(parent, 0, sill, 0.15, width + 0.22, 0.145, 0.46, bone, 'stone');
  }
  fixedPanes();
  const hinge = group(parent, 2*w, sill + 2*h, 0.048);
  sash(hinge, 0, -h/2, w-0.058, h-0.07, random, false);
  for (const side of [-1, 1]) {
    box(hinge, side*(w/2-.048), -h/2, 0.024, .046, h-.052, .048, 0x595045, 'iron');
    box(hinge, 0, -h/2+side*(h/2-.045), .024, w-.068, .058, .05, 0x595045, 'iron');
  }
  rod(hinge, [-.102, .05-h, .089], [.102, .05-h, .089], .018, 0xa18a53, 'brass');
  for (const x of [-.09, .09]) rod(hinge, [x, .05-h, .024], [x, .05-h, .089], .016, 0x9d8059, 'brass');
  use({ id, root: parent, kind: 'casement', animate(t) { hinge.rotation.x = -1.09*t; } });
}

export function colonnade(parent, use, room, side, count, windows) {
  const wall = group(parent, side * room.half, 0, (room.start + room.end) / 2, -side * right);
  const step = (room.start - room.end) / count;
  const random = rng(side + 131);
  const r = (step - 0.72) / 2, spring = room.height - r - 0.68;
  const ruined = room === hall;
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5 - count / 2) * step;
    const bay = group(wall, x, 0, 0);
    arch(bay, spring, r, room.height, 0.46, 0xc8bca0);
    rim(bay, spring, r + 0.04, 0.23, 0.09, bone, 'stone');
    rim(bay, spring, r + 0.2, 0.23, 0.036, blue, 'enamel');
    if (windows) {
      const sill = ruined ? 1.18 : 0.63;
      box(bay, 0, sill / 2, 0, step, sill, 0.4, 0x678e80, 'tile');
      fanlight(bay, use, 'sash-' + room.start + '-' + side + '-' + i, 2 * r, spring, sill, ruined, random);
    } else {
      box(bay, 0, room.height / 2, -0.36, step, room.height, 0.26, 0x908573, 'plaster');
      box(bay, 0, 0.93, -0.206, step, 1.86, 0.06, 0x446a61, 'tile');
      graffiti(bay, 0, 1.52, -0.16, 4.14, 2.52, i % 2);
    }
  }
  for (let i = 0; i <= count; i++) {
    const post = group(wall, step * (i - count / 2), 0, 0);
    box(post, 0, room.height / 2, 0, 0.72, room.height, 0.68, 0xd2c4ac, 'plaster');
    box(post, 0, 0.8, 0.06, 0.74, 1.6, 0.61, 0x608675, 'tile');
    for (const [y, size, h] of [[0.12, 0.85, 0.24], [1.65, 0.805, 0.096], [spring - 0.18, 0.88, 0.19], [spring, 1, 0.17]]) {
      box(post, 0, y, 0, size, h, size, bone, 'stone');
    }
  }
}
