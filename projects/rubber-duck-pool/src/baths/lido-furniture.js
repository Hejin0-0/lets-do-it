import * as T from 'three';
import { box, group, orb, patch, piece, pipe, rod } from './kit.js';

const frame = 0xc8cfd1, trim = 0x505957, cotton = 0xf7efdc;
const marine = 0x257597, life = 0xd44d22, sunflower = 0xeab04e;
const towel = 0x619c99;
const strap = new T.TorusGeometry(0.326, 0.081, 13, 56);
const tape = new T.TorusGeometry(0.326, 0.083, 11, 8, 0.38);
const tyre = new T.TorusGeometry(0.065, 0.026, 8, 16);

function buoy(parent, x, y, z) {
  const ring = group(parent, x, y, z);
  piece(ring, strap, life, 'rubber');
  const cord = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    piece(ring, tape, cotton, 'cloth').rotation.z = angle - 0.19;
    for (let j = 0; j < 6; j++) {
      const a = angle + j * Math.PI / 12;
      const r = 0.403 + 0.056 * Math.abs(Math.sin(2 * a));
      cord.push([r * Math.cos(a), r * Math.sin(a), -0.018]);
    }
  }
  pipe(ring, [...cord, cord[0]], 0.01, 0xe5d3a9, 'cloth', 44);
}

function wireBasket(root) {
  for (const y of [0.22, 0.45, 0.635, 0.816, 1.05]) {
    for (const z of [-0.317, 0.317]) box(root, 0, y, z, 1.32, 0.02, 0.02, frame, 'metal');
    for (const x of [-0.66, 0.66]) box(root, x, y, 0, 0.02, 0.02, 0.63, frame, 'metal');
  }
  box(root, 0, 0.211, 0, 1.36, 0.049, 0.672, marine, 'enamel');
  for (let i = -7; i <= 7; i++) {
    for (const z of [-0.317, 0.317]) box(root, i * 0.084, 0.64, z, 0.009, 0.84, 0.009, frame, 'metal');
    if (Math.abs(i) <= 3) {
      for (const x of [-0.66, 0.66]) box(root, x, 0.64, i * 0.084, 0.009, 0.84, 0.009, frame, 'metal');
    }
  }
}

function bin(root) {
  for (const x of [-0.66, 0.66]) {
    for (const z of [-0.317, 0.317]) {
      const wheel = group(root, x, 0.095, z, Math.PI / 2);
      piece(wheel, tyre, 0x33393b, 'rubber');
      rod(wheel, [0, 0, -0.036], [0, 0, 0.036], 0.052, trim, 'metal');
      box(wheel, 0, 0.088, 0, 0.061, 0.152, 0.08, trim, 'iron');
      rod(root, [x, 0.181, z], [x, 1.08, z], 0.024, frame, 'metal');
    }
    pipe(root, [[x, 1.01, -0.317], [x, 1.2, -0.308], [x, 1.24, 0], [x, 1.2, 0.308], [x, 1.01, 0.317]], 0.022, frame, 'metal');
  }
  wireBasket(root);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 4; i++) {
      const x = -0.535 + i * 0.173, z = -0.177 + j * 0.174;
      const color = [marine, towel, sunflower, life][(i + j * 2) % 4];
      const end = [x + 0.059 * (i - 2), 1.45 + 0.116 * Math.sin(i + j * 1.7), z + 0.059 * (j - 1)];
      rod(root, [x, 0.244, z], end, 0.071, color, 'rubber', 16);
      rod(root, [end[0], end[1] - 0.003, end[2]], [end[0], end[1] + 0.002, end[2]], 0.025, trim, 'rubber');
    }
  }
  for (let i = 0; i < 9; i++) {
    box(root, 0.333 + 0.022 * Math.cos(i), 0.282 + 0.08 * i, 0, 0.419, 0.071, 0.513,
      [life, sunflower, marine][i % 3], 'rubber').rotation.y = 0.078 * Math.sin(i);
  }
  buoy(root, 0.19, 0.817, 0.422);
}

function chair(root, fabric, draped) {
  for (const x of [-0.332, 0.332]) {
    pipe(root, [[x, 1.087, -0.778], [x, 0.493, -0.37], [x, 0.403, -0.283], [x, 0.448, 0.68],
      [x, 0.433, 0.801], [x, 0.327, 0.849]], 0.024, frame, 'metal');
    for (const z of [-0.5, 0.598]) {
      const turn = Math.sign(z);
      pipe(root, [[x, 0.407, z - turn * 0.22], [x, 0.08, z + turn * 0.064],
        [x, 0.029, z + turn * 0.046], [x * 0.75, 0.029, z]], 0.021, frame, 'metal');
      orb(root, x, 0.397, z - turn * 0.22, 0.033, 0.036, 0.036, trim, 'rubber');
    }
    pipe(root, [[x, 0.534, -0.39], [x, 0.662, -0.32], [x, 0.65, 0.216], [x, 0.427, 0.305]],
      0.016, frame, 'metal');
    box(root, x, 0.672, -0.059, 0.074, 0.036, 0.538, 0xb58047, 'wood');
  }
  for (const [y, z] of [[1.084,-0.778],[0.365,0.83],[0.029,-0.5],[0.029,0.598]]) {
    rod(root, [-0.332, y, z], [0.332, y, z], 0.022, frame, 'metal');
  }
  const sling = new T.CatmullRomCurve3([[1.08,-0.778],[0.54,-0.424],[0.379,-0.28],[0.385,0.14],
    [0.438,0.67],[0.416,0.80],[0.351,0.843]].map(([y,z]) => new T.Vector3(0,y,z)));
  for (let i = 0; i < 11; i++) {
    patch(root, 2, 32, i % 2 ? cotton : fabric, (u,v) => {
      const s = (i+u)/11, at = sling.getPoint(v);
      return [(s-.5)*.66, at.y - Math.sin(s*Math.PI)*.028 + .005*Math.sin(s*11*Math.PI), at.z];
    });
  }
  if (!draped) return;
  const drape = new T.CatmullRomCurve3([[-.219,.465], [.107,.443], [.329,.495], [.379,.421],
    [.399,.239], [.389,.097]].map(([x,y]) => new T.Vector3(x,y,0)));
  patch(root, 22, 20, towel, (u,v) => {
    const at = drape.getPoint(v);
    const fold = Math.sin(29*u + 3*v)*.013 + Math.sin(67*u)*.005;
    return [at.x + fold*v, at.y + fold, .282 + .365*u + .023*v];
  });
}

export function furnish(parent, use) {
  function place(x, z, width, depth, model, ...args) {
    const root = group(parent, x, 0, z, -Math.sign(x) * Math.PI / 2);
    model(root, ...args);
    use({ id: 'deck-' + x + '-' + z, root, kind: 'scenery', solid: [width, depth] });
  }
  place(-9.73, -39.8, 0.99, 1.47, bin);
  for (const [x,z,tint,drape] of [[-9.38,-49.3,marine,true],[-9.38,-50.43,marine,false],
    [-9.38,-56.2,sunflower,false],[9.38,-40.32,towel,false],[9.38,-41.54,towel,true]]) {
    place(x,z,1.68,.75,chair,tint,drape);
  }
}
