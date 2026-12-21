import * as T from 'three';
import { box, group, piece, pipe, placard, rod } from './kit.js';
import { lido, passage } from './plan.js';
import { wall } from './building.js';

const iron = 0x334040, oak = 0x75432e, cream = 0xe8d9b7;
const rise = 3.88;
const radius = (lido.half ** 2 + rise ** 2) / (2 * rise);
const center = lido.height + rise - radius;
const elevation = x => center + Math.sqrt(radius ** 2 - x ** 2);
const panes = 8, pitch = lido.half / panes;
const rail = 3.62;

function lowerLights(parent) {
  const sill = 0.59, jamb = 1.86;
  const width = lido.half - jamb;
  const height = rail - sill;
  for (const sign of [-1, 1]) {
    const x = sign * (lido.half + jamb) / 2;
    box(parent, x, sill / 2, 0, width, sill, 0.34, 0x528279, 'tile');
    box(parent, x, sill, 0.053, width, 0.097, 0.47, cream, 'stone');
    box(parent, x, sill + height / 2, 0, width, height, 0.012, 0xd5e5e5, 'glass');
    box(parent, sign * jamb, rail / 2, 0.04, 0.114, rail, 0.38, iron, 'iron');
    for (let i = 2; i <= panes; i++) {
      const column = sign * i * pitch;
      box(parent, column, sill + height / 2, 0, 0.067, height, 0.093, iron, 'iron');
      box(parent, column, sill + 0.077, 0, 0.107, 0.133, 0.131, iron, 'iron');
    }
    for (let i = 1; i < 4; i++) {
      box(parent, x, sill + height * i / 4, 0, width, 0.049, 0.074, iron, 'iron');
    }
  }
}

function fan(parent) {
  const base = lido.height;
  const frame = group(parent, 0, base, 0);
  const pane = new T.Shape();
  pane.moveTo(-lido.half, 0);
  for (let i = -39; i <= 40; i++) {
    const x = lido.half * i / 40;
    pane.lineTo(x, elevation(x) - base);
  }
  pane.closePath();
  piece(frame, new T.ShapeGeometry(pane), 0xa7c2ce, 'glass');
  const hub = radius - rise;
  for (let i = 1; i < 22; i++) {
    const angle = Math.PI * i / 22;
    const c = Math.cos(angle), s = Math.sin(angle);
    const length = Math.sqrt(radius ** 2 - hub ** 2 * c ** 2) - hub * s;
    rod(frame, [c * 0.17, s * 0.17, 0], [c * length, s * length, 0], 0.032, iron, 'iron', 8);
  }
  for (const r of [0.24, 1.44, 2.09]) {
    const path = Array.from({ length: 29 }, (_, n) => [r * Math.cos(n * Math.PI / 28), r * Math.sin(n * Math.PI / 28), 0]);
    pipe(frame, path, 0.054, iron, 'iron', 32);
  }
}

function ventilation(parent, use, id) {
  const span = lido.half, height = (lido.height - rail) / 3;
  const upper = group(parent);
  const sash = group(upper, 0, rail + height, 0);
  use({ id, root: upper, kind: 'fanlight', animate(t) { sash.rotation.x = -1.08 * t; } });
  for (let i = -panes; i <= panes; i++) {
    const x = i * pitch;
    box(upper, x, rail + height * 1.5, 0, 0.074, height * 3, 0.104, iron, 'iron');
    if (i === panes) continue;
    const middle = x + pitch / 2;
    box(upper, middle, rail + 2 * height, 0, pitch, 2 * height, 0.014, 0xb6c4c4, 'glass');
    box(sash, middle, -height / 2, 0, pitch - 0.1, height, 0.014, 0xb6c4c4, 'glass');
    for (const side of [-1, 1]) {
      box(sash, middle + side * (pitch / 2 - 0.062), -height / 2, 0, 0.036, height, 0.05, iron, 'iron');
    }
    box(sash, middle, -height + 0.052, 0, pitch - 0.1, 0.045, 0.05, iron, 'iron');
  }
  for (let i = 0; i <= 3; i++) {
    box(upper, 0, rail + i * height, 0, span * 2, i === 3 ? 0.133 : 0.08, 0.12, iron, 'iron');
  }
}

function gable(parent, use, z) {
  const far = z === lido.end;
  const frame = wall(parent, { ...lido, half: 1.86, height: rail }, z, [[0, passage]]);
  placard(frame, use, far ? 'glass-sign' : 'first-aid-sign', 0, 3.14, 0.394, 2.38, 0.45, far ? 'GLASS BATHS' : 'FIRST AID', iron, cream);
  lowerLights(frame);
  fan(frame);
  ventilation(frame, use, far ? 'garden-window' : 'orchard-window');
}

function roof(parent, z, span) {
  const boards = 84;
  for (let i = 0; i < boards; i++) {
    const a = (i / boards - 0.5) * 2 * lido.half;
    const b = a + 2 * lido.half / boards;
    const x = (a + b) / 2, y = (elevation(a) + elevation(b)) / 2;
    const clear = Math.abs(x) < 1.65;
    const dy = elevation(b) - elevation(a);
    const tint = [0xb48e62, 0x9e7851, 0xa8835c, 0xa68055, 0xab8453][(i * 3 + Math.floor(i / 5)) % 5];
    const board = clear ? [0.036, span, 0xb6c5ce, 'glass'] : [0.185, span, tint, 'wood'];
    const plank = box(parent, x, y, z, Math.hypot(dy, b - a) + 0.008, ...board);
    plank.rotation.z = Math.atan2(dy, b - a);
    if (!clear || i % 3 === 0) {
      const web = clear || i % 7 === 0;
      const joint = web ? [0.056, 0.12, span, iron, 'iron'] : [0.014, 0.041, span, 0x584131, 'wood'];
      box(parent, a, elevation(a) - 0.083, z, ...joint);
    }
  }
  for (let i = 0; i <= span; i++) {
    box(parent, 0, elevation(0) - 0.09, z - span / 2 + i, 3.32, 0.1, 0.073, iron, 'iron');
  }
}

function archSection(upper, lower, width) {
  const shape = new T.Shape();
  const top = x => elevation(x) - upper;
  const foot = x => elevation(x) - lower;
  shape.moveTo(-lido.half, top(-lido.half));
  for (let i = -39; i <= 40; i++) shape.lineTo(i * lido.half / 40, top(i * lido.half / 40));
  for (let i = 40; i >= -40; i--) shape.lineTo(i * lido.half / 40, foot(i * lido.half / 40));
  const geometry = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  return geometry.translate(0, 0, -width / 2);
}

function truss(parent, pos, profiles) {
  const beam = group(parent, 0, 0, pos);
  piece(beam, profiles.web, oak, 'wood');
  piece(beam, profiles.flange, 0x4a322d, 'iron');
  for (const x of [-9.9, -6.1, 0, 6.1, 9.9]) {
    const plate = group(beam, x, elevation(x) - 0.36, 0);
    plate.rotation.z = -Math.asin(x / radius);
    box(plate, 0, 0, 0, 0.376, 0.39, 0.255, 0x483a32, 'iron');
    for (const dx of [-0.124, 0.124]) {
      for (const dy of [-0.117, 0.117]) rod(plate, [dx, dy, -0.147], [dx, dy, 0.147], 0.027, 0x9f8f73, 'metal', 6);
    }
  }
}

function duct(parent, side) {
  const x = side * (lido.half - 0.61);
  rod(parent, [x, 7.21, lido.start], [x, 7.21, lido.end], 0.19, 0x88999a, 'metal', 24);
  for (let i = 0; i < 14; i++) {
    const z = lido.end + 2 * i + 0.75;
    rod(parent, [x, 7.21, z], [x, 7.21, z + 0.09], 0.209, 0x455257, 'iron', 24);
    if (i % 2) continue;
    rod(parent, [x, 7.39, z], [x, elevation(x) - 0.08, z], 0.024, iron, 'iron');
    box(parent, x, 7.009, z + 0.91, 0.216, 0.07, 0.74, iron, 'iron');
    for (let j = 0; j < 11; j++) {
      box(parent, x, 6.976, z + 0.58 + j * 0.066, 0.216, 0.028, 0.03, 0x959b94, 'metal');
    }
  }
}

export function vault(parent, use, fixture) {
  const span = lido.start - lido.end;
  roof(parent, (lido.start + lido.end) / 2, span);
  for (const side of [-1, 1]) duct(parent, side);
  for (const z of [lido.end, lido.start]) gable(parent, use, z);
  const profiles = { web: archSection(0.083, 0.56, 0.233), flange: archSection(0.55, 0.602, 0.317) };
  for (let z = lido.end; z <= lido.start; z += 4) {
    truss(parent, z, profiles);
    if (z === lido.end || z === lido.start) continue;
    for (const x of [-6.1, 6.1]) {
      for (const offset of [-0.73, 0.73]) {
        rod(parent, [x + offset, elevation(x + offset) - 0.56, z], [x + offset, 8.45, z], 0.016, iron, 'iron');
      }
      pipe(parent, [[x, elevation(x) - 0.51, z], [x, 8.97, z - 0.2], [x, 8.47, z]], 0.012, 0x181a19, 'rubber', 9);
      fixture(parent, use, x, 8.35, z, 1.83, 2.9);
    }
  }
}
