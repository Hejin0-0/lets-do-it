import * as T from 'three';
import { box, group, piece, pipe, rng, rod } from './kit.js';
import { clinic, lido, spa } from './plan.js';

function foliage(root, random) {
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
  function finish() {
    const cover = new T.BufferGeometry();
    cover.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    cover.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    cover.computeVertexNormals();
    piece(root, cover, 0xffffff, 'canopy');
  }
  return { leaf, finish };
}

function tree(parent, random, x, h, z, lean) {
  const root = group(parent, x, -0.36, z);
  const bark = 0x62533a;
  const at = (t) => [t * lean + 0.12 * Math.sin(t * 10), t * h, 0.18 * Math.sin(t * 7)];
  pipe(root, [at(0), at(0.042), at(0.21), at(0.44), at(0.54), at(0.68)], 0.185, bark, 'wood');
  const { leaf, finish } = foliage(root, random);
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
  finish();
}

const crownShape = new T.IcosahedronGeometry(1, 1);

function arbor(parent, side, near, back) {
  const random = rng(105 + back * side);
  const gap = Math.sign(near - back);
  const front = group(parent, 5.42 * side, 0, back + gap * .35, gap < 0 ? Math.PI : 0);
  const { leaf, finish } = foliage(front, random);
  box(front, 0, 0.114, 0, 7.42, 1.016, 0.302, 0x8e6d52, 'stone');
  box(front, 0, 0.634, 0, 7.52, 0.094, 0.389, 0xb6a57f, 'stone');
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.51;
    const post = i % 7 === 0;
    const top = post ? 3.9 : 3.58;
    const width = post ? 0.142 : 0.029;
    box(front, x, (0.68 + top) / 2, .08, width, top - 0.68, width, 0x5f543e, 'wood');
    const h = 2.65 + .38 * Math.sin(x * 2.66) + 1.13 * random();
    const lean = random() * .72 - .36;
    const at = t => [x + t * lean + .12 * Math.sin(17 * t), .61 + (h - .61) * t, .29 + .085 * Math.sin(11 * t + i)];
    pipe(front, Array.from({length: 12}, (_, j) => at(j / 11)), .026, 0x655032, 'wood', 14);
    for (let j = 0; j < 285; j++) {
      const t = random();
      const [u,v,z] = at(t);
      const a = random() * Math.PI * 2, r = .41 * Math.sqrt(random());
      const color = .028 + (.48 + .52*t) * (.05 + .44*random()**2);
      leaf([u + Math.cos(a)*r, v + .28*(random()-.5), z + .18 + Math.sin(a)*r], .044 + .136*random(), a, color);
    }
    for (let j = 0; j < 5; j++) {
      const shrub = piece(front, crownShape, 0x4a651e, 'canopy');
      const radius = .477 + .366 * random();
      shrub.position.set(x + .45 * (random()-.5), radius - .41, .54 + .49 * random());
      shrub.scale.set(.392, radius, .371);
    }
  }
  for (let i = 0; i < 8; i++) {
    const width = i === 7 ? 0.102 : 0.034;
    box(front, 0, 0.8 + i * .4, .112, 7.42, width, width, 0x736046, 'wood');
  }
  finish();
}

export function garden(parent) {
  const random = rng(754);
  for (const [wall, back] of [[lido.end, spa.start], [lido.start, clinic.end]]) {
    const gap = (wall + back) / 2;
    const grass = piece(parent, new T.PlaneGeometry(lido.half * 2, Math.abs(wall - back)), 0x777b3d, 'grass');
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.32, gap);
    for (const side of [-1, 1]) {
      arbor(parent, side, wall, back);
      tree(parent, random, 2.53 * side, side < 0 ? 9.08 : 8.64, gap, -0.38 * side);
      tree(parent, random, 7.69 * side, side < 0 ? 9.47 : 7.98, gap - 0.36, 0.22 * side);
    }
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
