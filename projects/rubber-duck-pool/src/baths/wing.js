import { wardDetails } from './reception.js';
import { wardFloor } from './remains.js';
import { play } from './play.js';
import * as T from 'three';
import { box, group, panel, pipe, placard, rod } from './kit.js';
import { clinic, lido, hall, passage, playPool, reception, spa } from './plan.js';
import { door, flags, wall } from './building.js';
import { colonnade, vessel } from './masonry.js';
import { infirmary } from './possessions.js';
import { garden, verge } from './garden.js';
import { glassBaths } from './glass-baths.js';

const ivory = 0xd4c69e, slate = 0x2e3d3c, wood = 0x75513c;
const opening = [[0, passage]];

function fixture(parent, use, x, y, z, length, power, open = true) {
  const root = group(parent, x, y, z);
  box(root, 0, 0.097, 0, length, 0.128, 0.309, slate, 'metal');
  for (const side of [-1, 1]) box(root, side * (length / 2 - 0.042), 0.01, 0, 0.085, 0.113, 0.26, 0x9c865f, 'iron');
  const lamps = [-0.071, 0.071].map((offset) => {
    const left = [0.07 - length / 2, 0, offset], right = [length / 2 - 0.07, 0, offset];
    rod(root, left, right, 0.032, 0x9e9788, 'enamel');
    return rod(root, left, right, 0.036, y > 6 ? 0x848783 : 0xdce6cf, 'light');
  });
  use({ id: 'tube-' + x + '-' + z, root, kind: 'tube', power, open,
    animate(t) { for (const lamp of lamps) lamp.visible = t > 0.18; },
  });
}

function passageway(parent, use, near, far) {
  const length = near.end - far.start, width = 2 * passage;
  const shell = group(parent, 0, 0, (near.end + far.start) / 2);
  box(shell, 0, -0.08, 0, width, 0.16, length, 0xb4aa90, 'deck');
  box(shell, 0, 3.14, 0, width, 0.3, length, ivory, 'plaster');
  for (const s of [-1, 1]) {
    box(shell, s * (passage + 0.15), 1.5, 0, 0.3, 3, length, ivory, 'plaster');
    box(shell, s * passage, 0.8, 0, 0.043, 1.6, length, 0x447679, 'tile');
    for (const y of [0.09, 1.62]) box(shell, s * passage, y, 0, 0.09, 0.1, length, slate, 'enamel');
    for (const x of [0.98, 1.15]) {
      rod(shell, [s * x, 2.76, -length / 2], [s * x, 2.76, length / 2], 0.058, 0x876247, 'iron');
    }
  }
  for (const z of [-length * 0.37, 0, length * 0.37]) {
    box(shell, 0, 2.83, z, width, 0.32, 0.19, 0x45514a, 'iron');
    const x = near === hall ? 0.822 : 0;
    fixture(parent, use, x, 2.63, shell.position.z + z, 0.81, 0.67);
    box(shell, 0, 0.004, z, width, 0.016, 0.12, 0x6a6759, 'grate');
  }
}

function threshold(parent, use, room, z, label, reverse) {
  const end = wall(parent, room, z, opening);
  placard(end, use, 'passage-sign-' + z, 0, 3.16, room === spa ? 0.52 : 0.32, 2.45, 0.46, label, 0x203539, 0xe3d6ad);
  if (reverse) {
    for (const side of [-1, 1]) {
      const id = reverse.toLowerCase().replaceAll(' ', '-') + (side < 0 ? '-left' : '-right');
      door(end, use, id, side * passage / 2, passage - 0.016, reverse, side, 'passage');
    }
  }
}

function firstAid(parent, use) {
  const { half, start, end, height } = clinic;
  const ward = group(parent, 0, 0, (start + end) / 2);
  const length = start - end;
  box(ward, 0, -0.11, 0, half * 2, 0.22, length, 0x857e6d, 'deck');
  box(ward, 0, height + 0.13, 0, half * 2, 0.26, length, 0x8e8976, 'plaster');
  for (const side of [-1, 1]) {
    const wall = group(ward, side * half, 0, 0, -side * Math.PI / 2);
    box(wall, 0, height / 2, -0.12, length, height, 0.24, 0x8f8979, 'plaster');
    box(wall, 0, 0.74, 0.02, length, 1.48, 0.04, 0x2b5a66, 'tile');
    box(wall, 0, 1.48, 0.045, length, 0.1, 0.09, ivory, 'cap');
    for (const x of [-3.8, 3.8]) {
      pipe(wall, [[x, 0, 0.16], [x, 3.47, 0.16], [x, 3.6, 0.28], [x, 3.6, half]], 0.061, 0x645540, 'iron');
      for (const y of [0.24, 1.96, 3.3]) rod(wall, [x, y, 0.16], [x, y + 0.075, 0.16], 0.098, slate, 'iron');
    }
    for (const z of [-2.5, 0, 2.5]) {
      fixture(parent, use, side * 2.2, 3.62, ward.position.z + z, 1.68, 4.5, false);
    }
  }
  const chart = group(parent, -3.622, 2.037, -20.299, Math.PI);
  box(chart, 0, 0, 0, 0.87, 1.27, 0.08, wood, 'wood');
  chart.rotation.z = -0.061;
  panel(chart, 0, 0, 0.042, 0.79, 1.19, 'vision');
  use({ id: 'eye-chart', root: chart, kind: 'read' });
  const front = wall(parent, clinic, start, [[0, reception]], 2.56);
  placard(front, use, 'passage-sign-' + start, 0, 2.954, 0.31, 1.38, 0.393, 'RECEPTION', 0x143449, 0xddcda5);
  const lintel = group(parent, 0, 0, hall.end - 1.02, Math.PI);
  box(lintel, 0, 2.717, 0, 2.8, 0.584, 0.18, 0x9b9686, 'plaster');
  placard(lintel, use, 'pool-sign', 0, 2.62, 0.112, 1.03, 0.308, 'POOL', 0x173743, 0xdccfa4);
  threshold(parent, use, clinic, end, 'LIDO', 'FIRST AID');
  infirmary(parent, use);
  wardFloor(parent, use);
  wardDetails(parent, use);
}

const vaultRise = 3.88;
const vaultRadius = (lido.half ** 2 + vaultRise ** 2) / (2 * vaultRise);
const vaultHeight = (x) => lido.height + vaultRise - vaultRadius + Math.sqrt(vaultRadius ** 2 - x ** 2);

function barrelRoof(parent, z, span) {
  const width = lido.half * 2, boards = 40;
  for (let i = 0; i < boards; i++) {
    const a = (i / boards - 0.5) * width, b = a + width / boards;
    const x = (a + b) / 2, y = (vaultHeight(a) + vaultHeight(b)) / 2;
    const clear = Math.abs(x) < 1.65;
    const dy = vaultHeight(b) - vaultHeight(a);
    const plank = box(parent, x, y, z, Math.hypot(dy, b - a) + 0.01, clear ? 0.036 : 0.185, span,
      clear ? 0xa5bac6 : 0xaf875c, clear ? 'glass' : 'wood');
    plank.rotation.z = Math.atan2(dy, b - a);
    box(parent, a, vaultHeight(a) - 0.1, z, 0.043, 0.088, span, slate, 'iron');
  }
}

function vault(parent, use, z, span) {
  barrelRoof(parent, z, span);
  for (let i = 0; i <= span; i++) {
    const pos = z - span / 2 + i;
    box(parent, 0, vaultHeight(0) - 0.09, pos, 3.32, 0.1, 0.073, slate, 'iron');
    if (i % 4) continue;
    const curve = Array.from({ length: 25 }, (_, n) => {
      const x = lido.half * (n / 12 - 1);
      return [x, vaultHeight(x) - 0.32, pos];
    });
    pipe(parent, curve, 0.245, wood, 'wood', 40);
    if (i === 0 || i === span) continue;
    for (const side of [-1, 1]) {
      const x = side * 6.1;
      for (const offset of [-0.73, 0.73]) {
        rod(parent, [x + offset, vaultHeight(x + offset) - 0.43, pos], [x + offset, 8.45, pos], 0.016, slate, 'iron');
      }
      fixture(parent, use, x, 8.35, pos, 1.83, 2.9);
    }
  }
}

function sunburst(parent, use) {
  const pane = group(parent, 0, 0, lido.end);
  const sill = 3.62, span = lido.half, spring = lido.height;
  const height = (spring - sill) / 3;
  const sash = group(pane, 0, sill + height, 0);
  use({ id: 'garden-window', root: pane, kind: 'fanlight', animate(t) { sash.rotation.x = -1.08 * t; } });
  const low = { ...lido, height: sill };
  const frame = wall(parent, low, low.end, opening);
  placard(frame, use, 'glass-sign', 0, 3.14, 0.31, 2.38, 0.45, 'GLASS BATHS', slate, ivory);
  for (let i = -8; i <= 8; i++) {
    const x = i * span / 8;
    const y = vaultHeight(x);
    rod(pane, [x, sill, 0], [x, spring, 0], 0.047, slate, 'iron');
    rod(pane, [0, spring, 0], [x, y, 0], 0.034, slate, 'iron');
    if (i === 8) continue;
    const center = x + span / 16;
    box(pane, center, spring - height, 0, span / 8, 2 * height, 0.014, 0xb6c4c4, 'glass');
    box(sash, center, -height / 2, 0, span / 8 - 0.1, height, 0.014, 0xb6c4c4, 'glass');
    for (const edge of [-1, 1]) {
      box(sash, center + edge * (span / 16 - 0.062), -height / 2, 0, 0.036, height, 0.05, slate, 'iron');
    }
    box(sash, center, -height + 0.052, 0, span / 8 - 0.1, 0.045, 0.05, slate, 'iron');
  }
  for (let i = 0; i <= 3; i++) {
    box(pane, 0, sill + i * height, 0, span * 2, 0.08, 0.09, slate, 'iron');
  }
  for (const r of [0.76, 1.26, 2.06]) {
    const arc = Array.from({ length: 21 }, (_, n) => [r * Math.cos(n * Math.PI / 20), spring + r * Math.sin(n * Math.PI / 20), 0]);
    pipe(pane, arc, 0.058, slate, 'iron', 24);
  }
}

function recreation(parent, use) {
  const z = (lido.end + lido.start) / 2;
  vessel(parent, use, lido, playPool);
  for (const side of [-1, 1]) {
    verge(parent, lido, side);
    colonnade(parent, use, lido, side, 7, true);
    const x = side * (lido.half - 0.61);
    rod(parent, [x, 7.21, lido.start], [x, 7.21, lido.end], 0.179, 0x6f7776, 'metal', 24);
    for (let i = 0; i < 14; i++) {
      const a = lido.end + 2 * i + 0.75;
      rod(parent, [x, 7.21, a], [x, 7.21, a + 0.09], 0.211, 0x434743, 'iron', 24);
    }
  }
  vault(parent, use, z, lido.start - lido.end);
  threshold(parent, use, { ...lido, height: vaultHeight(0) }, lido.start, 'FIRST AID');
  sunburst(parent, use);
  flags(parent, use, -42.7, 22, 6.72, false);
  flags(parent, use, -54.6, 22, 6.61, false);
}

export function adjoining(use, sculpture) {
  const ward = new T.Group(), leisure = new T.Group(), gallery = new T.Group();
  passageway(ward, use, hall, clinic);
  firstAid(ward, use);
  passageway(ward, use, clinic, lido);
  recreation(leisure, use);
  garden(leisure);
  play(leisure, use);
  passageway(gallery, use, lido, spa);
  threshold(gallery, use, spa, spa.start, 'LIDO', 'GLASS BATHS');
  glassBaths(gallery, use, sculpture);
  return [ward, leisure, gallery];
}
