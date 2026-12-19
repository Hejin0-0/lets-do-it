import * as T from 'three';
import { box, group, orb, piece, pipe, rng, rod } from './kit.js';

const iron = 0x685546, porcelain = 0xb7ac8b, dark = 0x31332b;
const right = Math.PI / 2;

function valve(parent, x, y, z) {
  const wheel = group(parent, x, y, z);
  const ring = piece(wheel, new T.TorusGeometry(0.111, 0.018, 8, 24), 0xa62e16, 'iron');
  ring.position.z = 0.041;
  rod(wheel, [0, 0, -0.1], [0, 0, 0.059], 0.033, iron, 'brass');
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    rod(wheel, [0, 0, 0.041], [0.107 * Math.sin(a), 0.107 * Math.cos(a), 0.041], 0.011, 0x992e1a, 'iron');
  }
  orb(wheel, 0, 0.112, 0.05, 0.024, 0.022, 0.025, porcelain, 'enamel');
  return wheel;
}

function radiator(parent, use, id, z) {
  const root = group(parent, -9.486, 0, z, right);
  for (const y of [0.199, 0.68]) {
    rod(root, [-1.14, y, 0], [1.12, y, 0], 0.047, iron, 'iron');
    pipe(root, [[-1.14, y, 0], [-1.19, y, 0], [-1.26, y, -0.055], [-1.26, y, -0.387]], 0.042, iron, 'iron');
    for (const s of [-1, 1]) rod(root, [s * 1.067, y, 0], [s * 1.139, y, 0], 0.083, 0x997642, 'brass', 6);
  }
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.121;
    const color = i % 5 ? porcelain : 0x978d71;
    box(root, x, 0.439, 0, 0.078, 0.555, 0.217, color, 'iron');
    rod(root, [x, 0.163, 0.079], [x, 0.712, 0.079], 0.043, color, 'iron', 8);
    if (Math.abs(i) === 6) box(root, x, 0.08, 0, 0.066, 0.16, 0.134, dark, 'iron');
  }
  pipe(root, [[1.124, 0.68, 0], [1.221, 0.68, 0], [1.265, 0.6, 0], [1.265, 0, 0]], 0.034, iron, 'iron');
  const wheel = valve(root, 1.218, 0.637, 0.103);
  use({ id, root, kind: 'toggle', solid: [0.32, 2.59], animate(t) {
    wheel.rotation.z = t * 4.38;
    wheel.position.z = 0.103 + t * 0.065;
  } });
}

function boards(parent, use, id, z) {
  const root = group(parent, -9.952, 3.11, z, right);
  const hinge = group(root);
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? -0.68 : -0.93, y = -1.289 + i * 0.316;
    const plank = box(hinge, x, y, 0.038, 2.73 + 0.177 * i, 0.215, 0.054, i % 2 ? 0x654830 : 0x80614a, 'wood');
    plank.rotation.z = [-0.046, 0.028, -0.095, 0.24][i];
    for (const offset of [-0.84, 0.64]) {
      const h = y + (offset - x) * Math.tan(plank.rotation.z);
      rod(hinge, [offset, h, 0.059], [offset, h, 0.076], 0.014, 0x302821, 'iron', 6);
    }
  }
  for (const x of [-1.64, 0.29]) {
    box(hinge, x, -0.697, 0.001, 0.123, 1.468, 0.074, 0x433428, 'wood');
    rod(root, [x - 0.154, 0, 0], [x + 0.154, 0, 0], 0.045, dark, 'iron');
  }
  use({ id, root, kind: 'shutter', animate(t) { hinge.rotation.x = -1.455 * t; } });
}

function creeper(parent, z, seed) {
  const random = rng(seed), vine = group(parent, -9.52, 0, z, right);
  const leaf = new T.BufferGeometry();
  leaf.setAttribute('position', new T.Float32BufferAttribute([
    0, 0, 0, -0.081, 0.035, 0.034, -0.098, -0.086, 0.033, -0.042, -0.074, 0.047,
    0, -0.173, 0.061, 0.042, -0.074, 0.047, 0.098, -0.086, 0.033, 0.081, 0.035, 0.034, 0, -0.051, 0.063,
  ], 3));
  leaf.setIndex(Array.from({ length: 8 }, (_, i) => [i, (i + 1) % 8, 8]).flat());
  leaf.computeVertexNormals();
  for (let strand = 0; strand < 13; strand++) {
    const x = (random() - 0.5) * 0.92;
    const top = strand > 8 ? 2.25 + random() * 1.86 : 7.1 - random() * 1.1;
    const length = 0.7 + random() * (strand > 8 ? 1.49 : 4.7);
    const points = [];
    for (let i = 0; i < length * 9; i++) {
      const k = i / 9;
      const xx = x + Math.sin(k * 2.24 + strand) * 0.113;
      const depth = 0.116 + 0.109 * Math.cos(k * 2.6 + strand);
      points.push([xx, top - k, depth]);
      for (const side of [-1, 1]) {
        const color = [0x3e5021, 0x687031, 0x313e16, 0x67622a][Math.floor(random() * 4)];
        const blade = piece(vine, leaf, color, 'leaf');
        blade.position.set(xx, top - k, depth);
        blade.rotation.set(random() - 0.43, random() * 2.48 - 1.24, side * (0.44 + random() * 0.86));
        blade.scale.setScalar((0.51 + 0.62 * random()) * (1 - 0.48 * k / length));
      }
    }
    pipe(vine, points, 0.009, 0x353e1a, 'leaf', 16);
  }
}

function laneDrum(parent, use) {
  const root = group(parent, -8.03, 0, -12.38);
  const spool = group(root, 0, 0.764, 0);
  for (const side of [-1, 1]) {
    const x = side * 0.779;
    box(root, x, 0.122, 0, 0.064, 0.086, 1.17, dark, 'iron');
    for (const z of [-0.47, 0.47]) {
      rod(root, [x, 0.17, z], [x, 0.777, 0], 0.032, iron, 'iron');
      rod(root, [x - 0.032, 0.092, z], [x + 0.032, 0.092, z], 0.091, dark, 'rubber');
    }
    const wheel = piece(spool, new T.TorusGeometry(0.651, 0.033, 9, 36), iron, 'iron');
    wheel.position.x = x;
    wheel.rotation.y = right;
    for (let j = 0; j < 10; j++) {
      const a = j * Math.PI / 5;
      rod(spool, [x, 0, 0], [x, 0.65 * Math.sin(a), 0.65 * Math.cos(a)], 0.021, iron, 'iron', 7);
    }
  }
  rod(spool, [-0.815, 0, 0], [0.815, 0, 0], 0.128, dark, 'iron', 24);
  const colors = [0xcd8a24, 0xb95036, porcelain, 0x3f746a];
  for (let n = 0; n < 13; n++) {
    const x = 0.11 * (n - 6);
    const reel = piece(spool, new T.TorusGeometry(0.501, 0.063, 8, 32), colors[n % 4], 'rubber');
    reel.position.x = x;
    reel.rotation.y = right;
  }
  const path = new T.CatmullRomCurve3([[-0.52, 0.756, 0.534], [-0.54, 0.12, 0.66], [-0.12, 0.063, 1.35],
    [0.234, 0.063, 1.86], [0.146, 0.063, 2.44], [0.292, 0.063, 3.02]].map((p) => new T.Vector3(...p)));
  const floats = [];
  for (let i = 0; i < 23; i++) {
    const beads = group(root);
    rod(beads, [0, -0.065, 0], [0, 0.065, 0], 0.066, colors[i % 4], 'rubber');
    rod(beads, [0, -0.048, 0], [0, -0.029, 0], 0.072, colors[i % 4], 'rubber');
    floats.push(beads);
  }
  const axis = new T.Vector3(0, 1, 0);
  use({ root, kind: 'reel', id: 'lane-drum', solid: [1.71, 1.17], animate(t) {
    spool.rotation.x = 4.4 * t;
    for (const [i, bead] of floats.entries()) {
      const u = i / 22 - t * 0.794;
      bead.position.copy(path.getPointAt(Math.max(0, u)));
      bead.quaternion.setFromUnitVectors(axis, path.getTangentAt(Math.max(0, u)));
      bead.scale.setScalar(u < 0 ? 0.001 : 1);
    }
  } });
}

export function fittings(parent, use) {
  for (let i = 0; i < 6; i++) radiator(parent, use, 'radiator-' + (i + 1), -12.5 + i * 5);
  for (const [i, z] of [-7.5, 2.5, 12.5].entries()) boards(parent, use, 'boards-' + (i + 1), z);
  for (const z of [-10, -5, 5, 10]) creeper(parent, z, 184 + z);
  laneDrum(parent, use);
}
