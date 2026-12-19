import * as T from 'three';
import { columns, gallery } from './layout.js';

const brass = 0xdfad53,
  dark = 0x283537,
  ivory = 0xe4d3ac,
  jade = 0x267971;
const sides = [-1, 1];

export function palace({ box, mesh, bar }) {
  const { near, far, height, half } = gallery;
  const mid = (near + far) / 2;
  function drum(x, y, z, top, bottom, h, color, kind = 'metal') {
    mesh(new T.CylinderGeometry(top, bottom, h, 28), color, kind, x, y, z);
  }
  function arch(x, z, r, spring, side = false) {
    for (const [offset, tube, color] of [
      [0, 0.185, ivory],
      [0.22, 0.053, brass],
      [-0.18, 0.04, brass],
    ]) {
      const ring = mesh(new T.TorusGeometry(r + offset, tube, 7, 28, Math.PI), color, 'metal', x, spring, z);
      if (side) ring.rotation.y = Math.PI / 2;
    }
    box(x, spring + r, z, side ? 0.55 : 0.33, 0.68, side ? 0.33 : 0.55, brass, 'metal');
  }
  box(0, height + 0.18, mid, 18, 0.3, 22, dark, 'marble');
  mesh(new T.PlaneGeometry(13.5, 17.5), 0xffffff, 'rose', 0, height, mid).rotation.x = Math.PI / 2;
  box(0, 4.8, far - 0.16, 18, 9.6, 0.32, 0x877557, 'marble');
  arch(0, far + 0.26, 3.64, 4.25);
  for (const s of sides) {
    box(s * (half + 0.16), 4.8, mid, 0.32, 9.6, 22, 0x79694e, 'marble');
    box(s * 7.75, 8.42, mid, 2.58, 1.95, 22, dark, 'marble');
    box(0, 8.42, mid + s * 9.95, 13, 1.95, 2.54, dark, 'marble');
    for (const [y, w, color] of [
      [7.37, 0.21, ivory],
      [7.55, 0.13, brass],
      [8.98, 0.14, brass],
      [9.24, 0.15, ivory],
    ]) {
      box(6.44 * s, y, mid, w, w, 17.9, color, 'metal');
      box(0, y, mid + s * 8.69, 13.05, w, w, color, 'metal');
    }
    for (let i = 0; i < 14; i++) {
      const z = mid + (i - 6.5) * 1.21;
      box(s * 6.44, 8.27, z, 0.14, 0.99, 0.95, brass, 'metal');
      box(s * 6.39, 8.27, z, 0.165, 0.89, 0.85, 0x25474b, 'marble');
      mesh(new T.SphereGeometry(0.09, 10, 8), brass, 'metal', s * 6.28, 8.27, z);
    }
    for (const z of columns) {
      const x = s * 6.55;
      box(x, 0.26, z, 1.04, 0.52, 1.04, dark, 'marble');
      drum(x, 2.57, z, 0.323, 0.383, 3.87, ivory, 'marble');
      for (const [y, r, h] of [
        [0.54, 0.59, 0.15],
        [0.7, 0.47, 0.19],
        [0.84, 0.41, 0.1],
        [4.31, 0.42, 0.12],
        [4.47, 0.51, 0.17],
        [4.62, 0.6, 0.18],
      ])
        drum(x, y, z, r, r, h, brass);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        bar(
          [x + 0.376 * Math.cos(a), 0.86, z + 0.376 * Math.sin(a)],
          [x + 0.327 * Math.cos(a), 4.3, z + 0.327 * Math.sin(a)],
          0.017,
          brass,
        );
      }
      if (z !== columns.at(-1)) {
        arch(x, z - 2.5, 2.5, 4.64, true);
        arch(s * 8.82, z - 2.5, 2.2, 4.18, true);
      }
      box(s * 8.71, 2.64, z, 0.44, 0.62, 0.24, brass, 'metal');
      mesh(new T.SphereGeometry(0.17, 12, 8), 0xffcf77, 'lamp', s * 8.48, 2.93, z).scale.y = 1.74;
    }
    for (const z of [-74.5, -79.5, -84.5]) {
      box(s * 8.91, 2.26, z, 0.16, 4.52, 2.55, dark, 'marble');
      for (const d of sides) box(s * 8.74, 2.26, z + d * 1.19, 0.12, 4.52, 0.075, brass, 'metal');
      for (let j = -3; j <= 3; j++) {
        const leaf = mesh(new T.SphereGeometry(1, 10, 10), j % 2 ? jade : brass, 'metal', s * 8.69, 2.39, z + 0.24 * j);
        leaf.scale.set(0.06, 1.35 - 0.18 * Math.abs(j), 0.115);
        leaf.rotation.x = j * 0.24;
      }
    }
    const doorZ = far + 0.32;
    box(6.24 * s, 1.85, doorZ, 2.62, 3.7, 0.18, dark, 'wood');
    arch(6.24 * s, doorZ, 1.42, 3.62);
    for (const d of sides) box(6.24 * s + d * 1.43, 1.85, doorZ, 0.22, 3.7, 0.2, brass, 'metal');
    for (const z of gallery.rails) {
      for (const d of sides) {
        const rail = new T.CatmullRomCurve3(
          [
            [4.4, 0],
            [4.4, 0.68],
            [4.07, 0.81],
            [3.81, 0.61],
            [3.81, -0.14],
          ].map(([x, y]) => new T.Vector3(x * s, y, z + 0.28 * d)),
        );
        mesh(new T.TubeGeometry(rail, 16, 0.038, 8), brass, 'metal', 0, 0, 0);
      }
    }
  }
  for (let i = -12; i <= 12; i++) {
    const a = (i * Math.PI) / 24;
    bar([0, 3.5, -90.57], [3.46 * Math.sin(a), 4.17 + 3.46 * Math.cos(a), -90.57], 0.045, brass);
  }
  const z = -87.78;
  for (const [y, r, h, color] of [
    [0.17, 1.42, 0.34, dark],
    [0.42, 1.29, 0.18, brass],
    [0.77, 0.91, 0.53, jade],
    [1.14, 1.11, 0.24, ivory],
    [1.36, 1.36, 0.19, brass],
  ])
    drum(0, y, z, r, r, h, color);
  for (const s of sides)
    for (let j = 0; j < 5; j++) {
      const feather = mesh(
        new T.SphereGeometry(1, 14, 12),
        j % 2 ? ivory : brass,
        'metal',
        s * (0.72 + j * 0.21),
        2.87 - j * 0.105,
        z - 0.4,
      );
      feather.scale.set(0.18, 1.75 - j * 0.088, 0.21);
      feather.rotation.z = -s * (0.14 + 0.13 * j);
    }
  function oval(x, y, d, rx, ry, rz, color) {
    mesh(new T.SphereGeometry(1, 28, 16), color, 'metal', x, y, z + d).scale.set(rx, ry, rz);
  }
  oval(0, 2, 0.18, 1.04, 0.67, 0.95, brass);
  oval(0, 2.97, 0.35, 0.717, 0.711, 0.71, brass);
  oval(0, 2.82, 1, 0.46, 0.14, 0.32, 0xe59431);
  for (const s of sides) oval(0.38 * s, 3.08, 0.93, 0.076, 0.087, 0.072, dark);
  mesh(new T.TorusGeometry(1.42, 0.048, 10, 48), 0xffce6d, 'lamp', 0, 3.22, z - 0.68);
  drum(0, 3.72, z + 0.35, 0.36, 0.25, 0.22, brass);
}
