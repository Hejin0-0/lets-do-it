import * as T from 'three';
import { group, panel, piece, pipe, rng, rod } from './kit.js';
import { basin, bottom, shallow, slope } from './plan.js';

const fragments = [
  [
    [-1, -1],
    [1, -1],
    [1, 0.52],
    [0.22, 1],
    [-0.49, 0.45],
    [-1, 0.52],
  ],
  [
    [-0.92, -1],
    [0.67, -1],
    [1, -0.58],
    [-0.46, 1],
    [-1, 0.28],
  ],
  [
    [-0.58, -0.92],
    [1, -1],
    [0.52, 0.37],
    [-0.84, 1],
    [-0.56, 0.44],
    [-1, 0.1],
  ],
  [
    [-0.91, -0.15],
    [-0.57, -1],
    [0.62, -0.83],
    [1, 0.31],
    [0.4, 0.51],
    [0.02, 1],
    [-0.75, 0.54],
  ],
].map((outline) => {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  return new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
});

function settleChips(root, parent) {
  const bed = parent.children.filter(({ material }) => material?.name === 'pool' || material?.name === 'mortar');
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, .15);
  root.updateMatrixWorld(true);
  for (const chip of root.children) {
    chip.getWorldPosition(ray.ray.origin);
    ray.ray.origin.y += .1;
    const [hit] = ray.intersectObjects(bed, false);
    chip.position.copy(root.worldToLocal(hit.point));
  }
}

const chipColors = [0x967857, 0x483d2e, 0x9b957b, 0x614635, 0x28685e, 0x928471, 0xd1be94, 0x947e63];

function scatterChip(root, random, i, spread, onSlope, placed) {
  const a = random() * 6.283;
  const r = i ? 0.12 + random() ** 2 * spread : 0;
  const w = i ? 0.008 + 0.088 * random() ** 2 : 0.092;
  const h = i ? 0.006 + w * random() * 0.55 : 0.039;
  const color = chipColors[Math.floor(random() * chipColors.length)];
  const dx = Math.sin(a) * r, dz = Math.cos(a) * r;
  const size = onSlope ? w * .68 : w;
  if (placed.some(p => (dx - p.x) ** 2 + (dz - p.z) ** 2 < (size + p.size) ** 2)) return;
  placed.push({ x: dx, z: dz, size });
  const chip = piece(root, fragments[i % fragments.length], color, i % 4 ? 'stone' : 'enamel');
  chip.scale.set(size, onSlope ? .006 + size * .213 : h, size * (0.31 + random() * 0.74));
  chip.rotation.x = (random() - 0.5) * (onSlope ? 0.045 : 0.11);
  chip.rotation.y = random() * Math.PI;
  chip.position.set(dx, 0.001, dz);
}

function rubble(parent, use, id, random, x, y, z, spread, count) {
  const root = group(parent, x, y, z);
  const onSlope = y < 0 && z > slope.low && z < slope.high;
  if (onSlope) root.rotation.x = -Math.atan2(shallow - bottom, slope.high - slope.low);
  const placed = [];
  for (let i = 0; i < count; i++) {
    scatterChip(root, random, i, spread, onSlope, placed);
  }
  if (y < 0) settleChips(root, parent);
  use({ id, root, kind: 'scenery' });
}

function sack(parent, use, id, x, z, scale, yaw) {
  const root = group(parent, x, 0, z, yaw);
  const body = group(root);
  body.scale.setScalar(scale);
  const rings = [
    [0.045, 0.002],
    [0.218, 0.008],
    [0.308, 0.074],
    [0.326, 0.234],
    [0.272, 0.412],
    [0.188, 0.51],
    [0.058, 0.589],
    [0.039, 0.632],
    [0.097, 0.734],
    [0.042, 0.762],
    [0.012, 0.69],
  ];
  const skin = new T.LatheGeometry(
    rings.map(([r, h]) => new T.Vector2(r, h)),
    56,
  );
  const pos = skin.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i),
      x = pos.getX(i),
      z = pos.getZ(i);
    const a = Math.atan2(x, z) + h * 0.64;
    const crease = Math.sin(13 * a) * 0.049 + Math.cos(19 * a) * 0.042 - Math.abs(Math.sin(8 * a)) * 0.138;
    const bulge = 1.054 + (0.25 + 1.68 * h) * crease + Math.sin(3 * a + h * 9) * 0.087;
    pos.setXYZ(i, x * bulge + h * h * 0.34, h + Math.max(0, h - 0.6) * 0.165 * Math.cos(a * 7), z * bulge * 0.92);
  }
  skin.computeVertexNormals();
  piece(body, skin, 0x252828, 'rubber');
  for (const y of [0.59, 0.61]) {
    rod(body, [0.12, y, 0], [0.129, y + 0.021, 0], 0.063, 0xb37138, 'cloth');
  }
  pipe(
    body,
    [
      [0.15, 0.608, 0.04],
      [0.235, 0.584, 0.035],
      [0.211, 0.553, 0.06],
      [0.152, 0.49, 0.16],
    ],
    0.009,
    0xb37138,
    'cloth',
  );
  use({ id, root, kind: 'scenery', solid: [0.76 * scale, 0.69 * scale] });
}

export function litter(parent, use) {
  const random = rng(887);
  const piles = [
    [7.34, 0, -5, 0.91, 45],
    [8.78, 0, -3.42, 0.8, 31],
    [8.91, 0, 7.36, 0.87, 47],
    [5.12, 0, 13.91, 0.61, 28],
    [6.97, 0, -11.31, 0.74, 32],
    [4.04, 0, -13.9, 0.76, 44],
    [-3.55, 0, -12.89, 0.94, 48],
    [-8.62, 0, -6.12, 0.87, 43],
    [-7.54, 0, -0.32, 1, 49],
    [-8.13, 0, 6.06, 0.83, 55],
    [-6.87, 0, 11.71, 0.71, 35],
    [-4.53, bottom, -8.73, 0.96, 26],
    [3.98, bottom, -9.57, 0.78, 29],
    [4.95, shallow, 6.38, 0.66, 43],
    [-2.83, shallow, 7.86, 0.97, 42],
    [-.38, basin(-1.04), -1.04, .43, 38],
    [1.74, basin(1.61), 1.61, .54, 28],
    [-2.83, basin(-.63), -.63, .81, 34],
    [-4.64, basin(.7), .7, .75, 48],
    [4.49, basin(-2.32), -2.32, .58, 46],
    [-1.09, basin(-3.88), -3.88, .8, 45],
    [3.12, basin(-4.61), -4.61, .71, 29],
  ];
  piles.forEach((data, i) => rubble(parent, use, 'tile-fall-' + (i + 1), random, ...data));
  sack(parent, use, 'refuse-near', 8.83, -9.95, 1.17, 0.04);
  sack(parent, use, 'refuse-far', 9.07, -10.65, 0.87, 2.12);
}

function page(parent, use, id, x, z, yaw, text) {
  const root = panel(parent, x, 0.012, z, 0.224, 0.317, text, yaw);
  root.rotation.order = 'YXZ';
  root.rotation.x = -Math.PI / 2;
  use({ id, root, kind: 'read' });
}

export function wardFloor(parent, use) {
  const random = rng(8636);
  const piles = [
    [1.39, 0, -21.49, 0.92, 69],
    [-0.86, 0, -21.97, 0.48, 31],
    [0.864, 0, -22.934, 0.618, 60],
    [-1.106, 0, -22.782, 0.91, 65],
    [0.29, 0, -19.311, 0.69, 44],
    [0.088, 0, -17.289, 0.72, 46],
    [-0.61, 0, -27.95, 0.96, 58],
    [-2.22, 0, -22.34, 0.81, 39],
    [-1.66, 0, -25.48, 0.97, 56],
    [3.37, 0, -25.77, 0.68, 47],
    [1.33, 0, -27.48, 0.89, 33],
    [2.57, 0, -21.7, 0.76, 35],
    [0.13, 0, -24.6, 0.64, 19],
  ];
  piles.forEach((data, i) => rubble(parent, use, 'ward-debris-' + (i + 1), random, ...data));
  page(parent, use, 'closure', 0.36, -23.4, -0.22, 'notice');
  page(parent, use, 'night-log', -1.29, -24.16, 0.39, 'log');
  page(parent, use, 'locker-copy', 2.47, -23.17, 2.43, 'notice');
  page(parent, use, 'duty-copy', -1.98, -26.2, -1.71, 'log');
}
