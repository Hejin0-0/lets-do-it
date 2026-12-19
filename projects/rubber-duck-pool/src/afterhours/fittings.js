import * as T from 'three';
import { gates, passage } from './layout.js';
import { stairs, blocks, ladders } from './walk.js';

const cream = 0xd1c5a5,
  iron = 0x533b31,
  dark = 0x1e2828,
  rail = 0xbba17e;
export function fittings({ box, mesh, bar, print }) {
  function curve(points, r, color = rail) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    mesh(new T.TubeGeometry(line, 32, r, 9, false), color, 'metal', 0, 0, 0);
  }
  print('mural', 0, 5.94, -14.94, 13.9, 5.21, 0, 'mural');
  print('clinic', 0, 3.04, -14.75, 2.92, 0.54);
  print('clock', 0, 5.35, 14.76, 2.2, 2.2, Math.PI);
  mesh(new T.CylinderGeometry(1.16, 1.16, 0.19, 48), iron, 'metal', 0, 5.35, 14.88).rotation.x = Math.PI / 2;
  for (const h of [2.3, 2.47, 6.17]) bar([9.41, h, -15], [9.41, h, 15], h > 5 ? 0.13 : 0.048);
  for (let z = -12.5; z < 15; z += 5) {
    for (const y of [0.21, 0.81]) bar([-9.66, y, z - 1.3], [-9.66, y, z + 1.3], 0.055);
    for (let i = -10; i <= 10; i++) box(-9.66, 0.51, z + i * 0.115, 0.17, 0.77, 0.07, iron, 'metal');
    box(-9.88, 1.16, z, 0.51, 0.12, 4.44, cream);
    box(9.85, 1.2, z, 0.32, 2.4, 1.33, 0x283635, 'wood');
    for (let i = -1; i <= 1; i++) {
      box(9.65, 1.12, z + i * 0.43, 0.13, 2.2, 0.4, 0x45676a, 'metal');
      for (let j = 0; j < 5; j++) box(9.575, 1.84 + j * 0.042, z + i * 0.43, 0.02, 0.02, 0.26, dark, 'metal');
      box(9.56, 1.16, z + i * 0.43 + 0.12, 0.05, 0.12, 0.036, rail, 'metal');
    }
  }
  for (const s of [-1, 1]) {
    if (s === 1) box(0, 2.11, 14.89, 20, 0.14, 0.19, iron, 'wood');
    else
      for (const side of [-1, 1]) box((side * (10 + passage)) / 2, 2.11, -14.89, 10 - passage, 0.14, 0.19, iron, 'wood');
    const doors = s === 1 ? gates.map((g) => g.x) : [-7.24, 7.24];
    for (const [index, x] of doors.entries()) {
      const z = 14.81 * s;
      box(x, 1.36, z, 2.2, 2.72, 0.25, iron, 'wood');
      box(x, 1.32, z - s * 0.14, 1.91, 2.64, 0.05, dark, 'wood');
      for (const d of [-1, 1]) {
        box(x + d * 0.46, 1.27, z - s * 0.18, 0.88, 2.54, 0.07, 0x3c534d, 'wood');
        box(x + d * 0.46, 1.82, z - s * 0.23, 0.69, 1.1, 0.035, 0x152223, 'metal');
        box(x + d * 0.46, 1.86, z - s * 0.26, 0.7, 0.045, 0.03, iron);
        bar([x + d * 0.13, 1.02, z - s * 0.27], [x + d * 0.13, 1.36, z - s * 0.27], 0.025, rail);
      }
      if (s === 1) {
        print('gate' + index, x, 2.99, 14.64, 2.16, 0.54, Math.PI);
        box(x, 2.76, 14.71, 2.18, 0.065, 0.15, rail, 'metal');
        for (const side of [-1, 1])
          box(x + side * 0.97, 1.33, 14.55, 0.042, 2.64, 0.04, index ? 0x80ddf6 : 0xffce65, 'lamp');
      } else {
        for (let j = 0; j < 3; j++)
          box(x, 1 + j * 0.48, z - s * (0.3 + j * 0.04), 2.18, 0.18, 0.054, 0x976644, 'wood').rotation.z =
            0.27 * Math.sin(x + j * 16);
      }
    }
    box(0, 5.94 + 2.64 * s, -14.88, 14.2, 0.11, 0.16, cream);
    box(s * 7, 5.94, -14.88, 0.12, 5.32, 0.16, cream);
    box(s * 6.18, 0.018, 0, 0.29, 0.055, 22, cream, 'tile');
    box(s * 6.42, 0.008, 0, 0.17, 0.015, 22, dark, 'metal');
    for (let j = -154; j <= 154; j++) box(s * 6.42, 0.021, j / 14, 0.18, 0.02, 0.028, rail, 'metal');
    for (let j = -2; j <= 2; j++) {
      const z = j * 5;
      box(9.55 * s, 0.45, z, 0.52, 0.9, 0.86, 0x666251);
      for (const [y, w] of [
        [0.86, 0.93],
        [1, 0.79],
        [4.18, 0.84],
        [4.34, 0.99],
        [6.64, 1.03],
        [6.88, 1.24],
      ])
        box(s * 9.79, y, z, w, 0.14, w, cream);
      for (let i = -1; i <= 1; i++) bar([s * 9.56, 1, z + i * 0.17], [s * 9.56, 4.18, z + i * 0.17], 0.07, cream);
    }
    const x = stairs.halfWidth * s;
    curve(
      [
        [x, 0, 11.45],
        [x, 0.76, 11.45],
        [x, 0.88, 11.24],
        [x, 0.82, 11],
        [x, -0.17, 8.95],
        [x, -0.32, 8.8],
        [x, -1.08, 8.8],
      ],
      0.038,
    );
    for (const z of ladders) {
      for (const off of [-0.29, 0.29])
        curve(
          [
            [6.35 * s, 0, z + off],
            [6.35 * s, 0.57, z + off],
            [6.24 * s, 0.75, z + off],
            [5.94 * s, 0.75, z + off],
            [5.81 * s, 0.58, z + off],
            [5.81 * s, -0.98, z + off],
          ],
          0.037,
        );
      for (let j = 0; j < 4; j++)
        bar([5.81 * s, -0.16 - j * 0.26, z - 0.29], [5.81 * s, -0.16 - j * 0.26, z + 0.29], 0.033, rail);
    }
    for (const z of [-9, 9]) {
      const side = z < 0 ? 'depth' : 'shallow';
      print(side, 5.993 * s, -0.52, z, 1.14, 0.285, (-s * Math.PI) / 2);
    }
  }
  for (const [i, key] of ['one', 'two', 'three', 'four'].entries()) {
    const x = blocks[i];
    box(x, 0.29, -11.42, 0.46, 0.58, 0.52, cream, 'tile');
    box(x, 0.635, -11.4, 0.75, 0.13, 0.77, 0xb39c79, 'stone');
    print(key, x, 0.32, -11.15, 0.42, 0.42);
  }
  for (const [key, x, y, z, w, r] of [
    ['deep', -4.1, 1.64, -14.9, 3.66, 0],
    ['tide', 4, 1.49, -14.9, 3.8, 0],
    ['tag', -7.1, 1.36, 14.9, 3.5, Math.PI],
    ['deep', 7.1, 1.75, 14.9, 3.5, Math.PI],
    ['tag', -5.99, -1.04, -2.2, 3.35, Math.PI / 2],
    ['tide', 5.99, -1.1, -6, 3.46, -Math.PI / 2],
    ['deep', 2.43, -1, -10.98, 3.57, 0],
    ['tag', 9.9, 3.7, 1.9, 4, -Math.PI / 2],
    ['tide', 9.9, 3.67, -8.44, 4.4, -Math.PI / 2],
  ])
    print(key, x, y, z, w, w * 0.46, r, 'graffiti');
  for (const z of [-8, 6]) {
    const height = (x) => 3.65 + 0.012 * x * x;
    curve(
      [-10, -5, 0, 5, 10].map((x) => [x, height(x), z]),
      0.011,
      dark,
    );
    for (let i = -13; i <= 13; i++) {
      if ((i * 7 + z) % 9 === 0) continue;
      const x = i * 0.68,
        y = height(x);
      const g = new T.BufferGeometry();
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            x - 0.28,
            height(x - 0.28),
            z,
            x + 0.28,
            height(x + 0.28),
            z,
            x + 0.08 * Math.sin(i),
            y - 0.63,
            z + 0.12 * Math.cos(i * 7),
          ],
          3,
        ),
      );
      g.computeVertexNormals();
      mesh(g, [0x934632, 0xd9b772, 0x216266, 0xbd9955, 0x422e2a][(i + 15) % 5], 'prop', 0, 0, 0);
    }
  }
  for (const x of [-5.7, 5.7]) {
    for (const z of [-10, -5, 0, 5, 10]) {
      for (const d of [-0.72, 0.72]) bar([x + d, 6.56, z], [x + d, 9.44, z], 0.014);
      box(x, 6.56, z, 1.8, 0.12, 0.32, iron, 'metal');
      for (const d of [-0.088, 0.088]) bar([x - 0.82, 6.48, z + d], [x + 0.82, 6.48, z + d], 0.04, cream);
    }
  }
}
