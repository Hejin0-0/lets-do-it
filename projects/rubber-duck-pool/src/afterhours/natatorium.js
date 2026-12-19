import * as T from 'three';
import { leisure } from './layout.js';

const blue = 0x265867,
  steel = 0x484648,
  beam = 0x8b4824;
const sides = [-1, 1];

export function natatorium({ box, mesh, bar }) {
  const { near, far, half } = leisure;
  for (const s of sides) {
    const x = s * half;
    box(x, 0.39, -48, 0.25, 0.78, 28, blue, 'tile');
    box(x, 6.87, -48, 0.32, 0.46, 28, 0xaba084, 'prop');
    bar([x * 0.87, 5.86, near], [x * 0.87, 5.86, far], 0.145, steel);
    for (let z = near - 2.8; z > far; z -= 5.6) {
      const point = (t) => [x, 4.07 + 2.53 * Math.sin(t), z + 2.53 * Math.cos(t)];
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 16;
        bar(point(a), point(a + Math.PI / 16), 0.095, steel);
        if (i % 2 === 0) bar([x, 4.07, z], point(a), 0.04, blue);
      }
      for (let i = -3; i <= 3; i++) box(x, 2.4, z + i * 0.633, 0.083, 3.4, 0.053, steel, 'prop');
      for (let y = 1.56; y < 4.2; y += 0.84) box(x, y, z, 0.08, 0.055, 5.32, steel, 'prop');
      for (let i = 0; i < 4; i++) {
        const x0 = x + s * (3 + (i % 2) * 2.3);
        const height = 3 + 1.25 * Math.cos(15 * z + i);
        const z0 = z + (i - 1.5) * 1.9;
        bar([x0, -1, z0], [x0, height, z0], 0.13, 0x635539);
        for (let j = -1; j < 2; j++)
          mesh(
            new T.IcosahedronGeometry(1.7 + 0.34 * Math.cos(i + j), 1),
            [0x4c822e, 0x827e21, 0x447423][j + 1],
            'leaves',
            x0,
            height + 0.45 * j,
            z0 + j,
          );
      }
    }
  }
  for (let i = 0; i <= 5; i++) {
    const z = near - 5.6 * i;
    for (const s of sides) {
      box(s * 10.93, 3.45, z, 0.6, 6.9, 0.47, 0xd8c5aa, 'prop');
      box(s * 10.93, 0.61, z, 0.79, 1.22, 0.66, blue, 'tile');
      const x = s * 6.74;
      for (const off of [-0.88, 0.88]) bar([x + off, 6.34, z], [x + off, 8.98, z], 0.017, steel);
      box(x, 6.29, z, 2.13, 0.14, 0.32, steel, 'prop');
      for (const dz of [-0.09, 0.09]) box(x, 6.207, z + dz, 1.95, 0.036, 0.043, 0xf9fbff, 'lamp');
    }
    for (let j = 0; j < 32; j++) {
      const a = ((j + 0.5) * Math.PI) / 32;
      const x = -11 * Math.cos(a),
        y = 6.8 + 3 * Math.sin(a);
      const dx = (11 * Math.sin(a) * Math.PI) / 32,
        dy = (3 * Math.cos(a) * Math.PI) / 32;
      const w = Math.hypot(dx, dy) + 0.05;
      const slope = Math.atan2(dy, dx);
      box(x, y, z, w, 0.42, 0.28, beam, 'wood').rotation.z = slope;
      if (i === 5) continue;
      if (j !== 15 && j !== 16) box(x, y + 0.24, z - 2.8, w, 0.12, 5.6, 0xb89361, 'roof').rotation.z = slope;
      if (j === 15) for (let k = 1; k < 7; k++) box(0, 9.87, z - 0.8 * k, 2.24, 0.07, 0.083, steel, 'metal');
    }
  }
  box(0, 6.96, far - 3.25, 27, 7.12, 0.1, 0xa2c5d6, 'lamp');
  for (let i = -10; i <= 10; i++) {
    const end = 6.8 + 3 * Math.sqrt(1 - (i / 11) ** 2);
    box(i, (end + 3.18) / 2, far, 0.055, end - 3.18, 0.08, steel, 'metal');
    if (i % 2 === 0) bar([0, 3.2, far], [i, end, far], 0.039, blue);
    for (let j = 0; j < 2; j++)
      mesh(
        new T.IcosahedronGeometry(1.2, 1),
        j ? 0x597e34 : 0x315f32,
        'leaves',
        i,
        3.4 + 0.68 * Math.sin(i) + j * 0.6,
        far - 1.7,
      );
  }
  for (let i = 0; i < 20; i++) {
    const point = (t) => [2.52 * Math.cos(t), 3.18 + 2.52 * Math.sin(t), far];
    bar(point((i * Math.PI) / 20), point(((i + 1) * Math.PI) / 20), 0.08, blue);
  }
  for (const z of [-40, -56]) {
    const h = (x) => 3.72 + 0.009 * x * x;
    for (let i = -15; i <= 15; i++) {
      const x = i * 0.71,
        y = h(x);
      bar([x - 0.36, h(x - 0.36), z], [x + 0.36, h(x + 0.36), z], 0.014, steel);
      mesh(
        new T.ConeGeometry(0.32, 0.51, 3),
        [0xe9c135, 0xdb4837, 0x207296, 0xffefd5][(i + 16) % 4],
        'prop',
        x,
        y - 0.255,
        z,
      ).rotation.x = Math.PI;
    }
  }
  for (const z of leisure.rails) {
    for (const offset of [-0.32, 0.32]) {
      const path = new T.CatmullRomCurve3(
        [
          [-6.92, 0],
          [-6.92, 0.65],
          [-6.69, 0.78],
          [-6.36, 0.65],
          [-6.36, -0.1],
        ].map(([x, y]) => new T.Vector3(x, y, z + offset)),
      );
      mesh(new T.TubeGeometry(path, 18, 0.039, 9), 0xc0cad1, 'metal', 0, 0, 0);
    }
  }
}
