import { furnish } from './lido-furniture.js';
import { vault } from './lido-vault.js';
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

function threshold(parent, use, room, z, reverse) {
  const end = wall(parent, room, z, opening);
  placard(end, use, 'passage-sign-' + z, 0, 3.16, room === spa ? 0.52 : 0.32, 2.45, 0.46, 'LIDO', 0x203539, 0xe3d6ad);
  for (const side of [-1, 1]) {
    const id = reverse.toLowerCase().replaceAll(' ', '-') + (side < 0 ? '-left' : '-right');
    door(end, use, id, side * passage / 2, passage - 0.016, reverse, side, 'passage');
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
  threshold(parent, use, clinic, end, 'FIRST AID');
  infirmary(parent, use);
  wardFloor(parent, use);
  wardDetails(parent, use);
}

function recreation(parent, use) {
  vessel(parent, use, lido, playPool);
  for (const side of [-1, 1]) {
    verge(parent, lido, side);
    colonnade(parent, use, lido, side, 7, true);
  }
  vault(parent, use, fixture);
  furnish(parent, use);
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
  threshold(gallery, use, spa, spa.start, 'GLASS BATHS');
  glassBaths(gallery, use, sculpture);
  return [ward, leisure, gallery];
}
