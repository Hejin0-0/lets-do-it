import * as T from 'three';
import { group, piece, pipe, rng, rod } from './kit.js';
import { lido, spa } from './plan.js';

function tree(parent, random, x, h, z, lean) {
  const root = group(parent, x, 0, z);
  const bark = 0x62533a;
  const at = (t) => [t * lean + 0.12 * Math.sin(t * 10), t * h, 0.18 * Math.sin(t * 7)];
  pipe(root, [at(0), at(0.21), at(0.44), at(0.54), at(0.68)], 0.185, bark, 'wood');
  const vertices = [],
    colors = [];
  const tint = new T.Color();
  function leaf(point, scale, angle, light) {
    const [x, y, z] = point;
    const dx = Math.cos(angle) * scale,
      dz = Math.sin(angle) * scale;
    vertices.push(
      x - dx,
      y - 0.63 * scale,
      z - dz,
      x + dx,
      y - 0.42 * scale,
      z + dz,
      x + 0.33 * scale,
      y + scale,
      z - 0.36 * scale,
    );
    tint.setRGB(light * (0.53 + 0.53 * random()), light, light * (0.072 + 0.21 * random()));
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  for (let limb = 0; limb < 15; limb++) {
    const angle = limb * 2.4;
    const bottom = at(0.39 + 0.014 * limb);
    const r = 1.35 + random() * 1.48;
    const head = [lean + r * Math.cos(angle), h * (0.63 + limb * 0.022), r * 0.54 * Math.sin(angle)];
    const fork = [bottom[0] + 0.32 * (head[0] - bottom[0]), head[1] - 1.12, head[2] * 0.46];
    rod(root, bottom, fork, 0.092, bark, 'wood', 7);
    rod(root, fork, head, 0.053, bark, 'wood', 6);
    for (let crown = 0; crown < 4; crown++) {
      const u = (random() - 0.5) * 2;
      const tip = [head[0] + u, head[1] + (random() - 0.53) * 1.96, head[2] + random() - 0.5];
      rod(root, fork, tip, 0.029, bark, 'wood', 5);
      const depth = 0.67 + random() * 0.69;
      const core = piece(root, crownShape, 0x696b27, 'canopy');
      core.position.set(...tip);
      core.scale.set(1.36 * depth, 0.9 * depth, 0.8 * depth);
      core.rotation.z = u * 0.43;
      for (let i = 0; i < 130; i++) {
        const t = random() * 2 * Math.PI;
        const v = 2 * random() - 1;
        const wide = Math.sqrt(1 - v * v) * depth;
        const offset = [1.54 * wide * Math.cos(t), depth * v, wide * Math.sin(t)];
        const sun = Math.max(0, 0.52 - Math.cos(t) * 0.37 + 0.34 * v);
        const light = 0.076 + (0.064 + random() * 0.51) * sun;
        leaf(
          tip.map((a, j) => a + offset[j]),
          0.061 + 0.129 * random(),
          6.28 * random(),
          light,
        );
      }
    }
  }
  const cover = new T.BufferGeometry();
  cover.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  cover.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  cover.computeVertexNormals();
  piece(root, cover, 0xffffff, 'canopy');
}

const crownShape = new T.IcosahedronGeometry(1, 1);

export function garden(parent) {
  const random = rng(754);
  const gap = (lido.end + spa.start) / 2;
  for (const side of [-1, 1]) {
    tree(parent, random, 2.53 * side, side < 0 ? 9.08 : 8.64, gap, -0.38 * side);
    tree(parent, random, 7.69 * side, side < 0 ? 9.47 : 7.98, gap - 0.36, 0.22 * side);
  }
}

export function verge(parent, room, side) {
  const random = rng(7927 + room.start * side);
  const length = room.start - room.end;
  const root = group(parent, side * room.half, -0.32, (room.end + room.start) / 2);
  const earth = piece(root, new T.PlaneGeometry(12, length + 14), 0x918459, 'grass');
  earth.rotation.x = -Math.PI / 2;
  earth.position.x = side * 6;
  const points = [], colors = [];
  for (let i = 0; i < length * 35; i++) {
    const x = side * (0.4 + 5.2 * random());
    const z = length * (random() - 0.5);
    const height = 0.12 + random() ** 2 * 0.48;
    const tint = new T.Color(random() < 0.26 ? 0xc6a465 : 0x859747);
    for (let j = 0; j < 7; j++) {
      const u = random() * 6.28, r = height * (0.05 + 0.43 * random());
      const dx = Math.cos(u) * r, dz = Math.sin(u) * r;
      points.push(x + dx, 0, z + dz, x + dx + 0.014, 0, z + dz + 0.022,
        x + dx * 2.6 + 0.065, height * (0.52 + 0.56 * random()), z + dz * 2.6);
      for (const k of [0.19, 0.28, 1.15]) colors.push(tint.r * k, tint.g * k, tint.b * k);
    }
  }
  const blades = new T.BufferGeometry();
  blades.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  blades.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  blades.computeVertexNormals();
  piece(root, blades, 0xffffff, 'grass');
}
