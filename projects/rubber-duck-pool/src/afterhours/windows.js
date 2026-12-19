import * as T from 'three';

export function windows({ mesh, box, bar }) {
  let seed = 33;
  function rng() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function pane(x, z, y, points, kind, color) {
    const shape = new T.Shape(points.map(([u, v]) => new T.Vector2(u, v)));
    mesh(new T.ShapeGeometry(shape), color, kind, x, y, z).rotation.y = -Math.PI / 2;
  }
  for (let z = -12.5; z < 15; z += 5) {
    for (const side of [-1, 1]) {
      const outline = [
        [0, 6.68],
        [side * 2.32, 6.68],
        [side * 2.32, 4.34],
      ];
      for (let i = 0; i <= 18; i++) {
        const t = (i * Math.PI) / 36;
        outline.push([side * 2.16 * Math.cos(t), 4.34 + 2.16 * Math.sin(t)]);
      }
      pane(-9.96, z, 0, outline, 'wall', 0xad997a);
    }
    for (let j = -4; j < 4; j++)
      for (let i = 0; i < 5; i++) {
        if (rng() < 0.52) continue;
        const broken = rng() < 0.7;
        const edge = broken
          ? [
              [0.54, 0.34 * rng()],
              [0.38, 0.18],
              [0.27, 0.06],
              [0.15, 0.2 + rng() * 0.26],
              [0.09, 0.14],
              [0, 0.3],
            ]
          : [
              [0.54, 0.65],
              [0, 0.65],
            ];
        const base = z + j * 0.54,
          y = 1.15 + i * 0.65;
        pane(-10.03, base, y, [[0, 0], [0.54, 0], ...edge], 'glass', 0xabb4b4);
        if (broken) {
          bar([-10.02, y + 0.18, base + 0.38], [-10.02, y + 0.06, base + 0.27], 0.009, 0xefffff);
          if (rng() < 0.6)
            pane(
              -10.03,
              base,
              y,
              [
                [0.54, 0.65],
                [0.54, 0.38],
                [0.43, 0.5],
                [0.32, 0.47],
                [0.15, 0.65],
              ],
              'glass',
              0xc1cacc,
            );
        }
      }
    if (rng() > 0.39) {
      const mid = z + rng() * 2 - 1;
      for (let i = 0; i < 2; i++)
        box(-9.85, 1.66 + i * 0.47, mid, 0.06, 0.19, 2.29, 0x71523d, 'wood').rotation.x = (rng() - 0.5) * 0.75;
    }
  }
  for (let i = 0; i < 16; i++) {
    const z = i * 3.3 - 24,
      x = -14 - rng() * 6,
      h = 1.6 + 3.9 * rng();
    bar([x, -1, z], [x, h, z + 0.5], 0.14, 0x584732);
    for (let j = 0; j < 10; j++) {
      const y = h + rng() * 1.9,
        dz = (rng() - 0.5) * 4;
      const m = mesh(
        new T.IcosahedronGeometry(0.74 + rng() * 0.93, 1),
        [0x849941, 0x4f7429, 0x9c9c42, 0x4a692b][j % 4],
        'leaves',
        x + rng(),
        y,
        z + dz,
      );
      m.scale.y = 0.55 + rng() * 0.44;
      if (j % 3 === 0) bar([x, h * 0.38, z], [x, y, z + dz], 0.055, 0x4f463a);
    }
  }
  for (let i = -3; i <= 3; i++) {
    const z = i * 9,
      h = 3 + rng() * 5;
    box(-28, h / 2 - 1, z, 5, h, 8, 0xa98a66, 'leaves');
    for (let j = -2; j <= 2; j++) box(-25.4, h - 2.48, z + j * 1.4, 0.04, 1.45, 0.87, 0x6b8891, 'leaves');
  }
  for (let j = -2; j <= 2; j++) {
    bar([j * 0.62, 10.14, -15], [j * 0.62, 10.14, 15], 0.045);
    for (let i = -14; i < 15; i++) {
      if (j < 2 && rng() > 0.34) box(j * 0.62 + 0.31, 10.14, i, 0.58, 0.035, 0.96, 0xa8b9be, 'glass');
      if (j === 0) box(0, 10.08, i, 2.7, 0.06, 0.067, 0x4b4236, 'metal');
    }
  }
}
