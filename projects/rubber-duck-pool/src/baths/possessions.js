import * as T from 'three';
import { box, group, orb, patch, piece, pipe, print, rod } from './kit.js';

const IRON = 0x64584d;
const RUST = 0x76523e;
const ENAMEL = 0xb2b4a6;
const CANVAS = 0x746e5b;
const PAPER = 0xc6bda3;

function cylinder(parent, x, y, z, top, bottom, height, color, skin = 'paint', segments = 20) {
  const mesh = piece(parent, new T.CylinderGeometry(top, bottom, height, segments), color, skin);
  mesh.position.set(x, y, z);
  return mesh;
}

function sheet(parent, width, depth, color, phase = 0, fold = 0.018) {
  return patch(parent, 24, 32, color, (a, b) => {
    const u = a - 0.5, v = b - 0.5;
    const edge = Math.max(0, Math.abs(u) - 0.39) * 0.28 + Math.max(0, Math.abs(v) - 0.44) * 0.24;
    const wrinkles = Math.sin(u * 21 + v * 7 + phase) * Math.sin(v * 8 + phase) * fold
      + Math.sin(v * 26 - u * 5 + phase) * fold * 0.37;
    return [u * width, wrinkles - edge, v * depth];
  });
}

function cross(parent, x, y, z, size) {
  box(parent, x, y, z, size, size * 0.28, 0.008, 0x923b36, 'paint');
  box(parent, x, y, z + 0.001, size * 0.28, size, 0.008, 0x923b36, 'paint');
}

function cabinetBody(parent, width, height, depth, color) {
  const w = width / 2;
  const d = depth / 2;
  box(parent, 0, height / 2, -d + 0.014, width, height, 0.028, 0x777d70, 'enamel');
  for (const side of [-1, 1]) {
    box(parent, side * (w - 0.015), height / 2, 0, 0.03, height, depth, color, 'enamel');
  }
  for (const y of [0.03, height - 0.025]) {
    box(parent, 0, y, 0, width, 0.05, depth, color, 'enamel');
  }
  for (const y of [height * 0.36, height * 0.68]) {
    box(parent, 0, y, 0, width - 0.06, 0.025, depth - 0.045, color, 'enamel');
  }
}

function campLocker(parent, use) {
  const root = group(parent, 9.38, 0, 1.82, -Math.PI / 2);
  cabinetBody(root, 0.78, 1.72, 0.48, 0x666e64);
  for (const x of [-0.3, 0.3]) {
    box(root, x, 0.055, 0, 0.1, 0.11, 0.37, IRON, 'iron');
  }
  const door = group(root, -0.38, 0, 0.248);
  box(door, 0.38, 0.88, 0, 0.76, 1.67, 0.035, 0x737a6c, 'enamel');
  for (const y of [1.36, 1.40, 1.44, 1.48]) {
    box(door, 0.39, y, 0.02, 0.34, 0.012, 0.01, 0x424a41, 'iron');
  }
  box(door, 0.67, 0.85, 0.039, 0.025, 0.14, 0.025, IRON, 'iron');
  box(door, 0.42, 1.13, 0.021, 0.29, 0.102, 0.008, IRON, 'iron');
  print(door, 0.42, 1.13, 0.027, 0.25, 0.074, 'LOCKER 14', 0xb5aa90, 0x343b35);
  for (const x of [0.285, 0.555]) box(door, x, 1.13, 0.027, 0.01, 0.01, 0.006, 0xa3977d, 'metal');
  for (const [x, y] of [[0.08, 0.25], [0.61, 0.35], [0.17, 1.56], [0.7, 1.13]]) {
    box(door, x, y, 0.019, 0.07, 0.025, 0.005, RUST, 'iron');
  }
  const animate = (fraction) => { door.rotation.y = -1.12 * fraction; };
  use({ id: 'shelter-locker', root, kind: 'toggle', animate, solid: [0.58, 0.82] });
}

function campBedding(parent, use) {
  const root = group(parent, 8.49, 0, 3.48);
  box(root, 0, 0.035, 0, 1.18, 0.055, 2.13, 0x8c7357, 'paper');
  box(root, -0.22, 0.067, -0.04, 0.018, 0.006, 2.02, 0x715b45, 'paper');
  box(root, 0, 0.12, 0, 1.05, 0.12, 1.96, 0x6f7167, 'cloth');
  const pillow = group(root, 0, 0.03, -0.70, -0.07);
  const pillowPoint = (u, v) => {
    const puff = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), 0.52);
    return [u * 0.415 * (1 - 0.12 * Math.abs(v) ** 8),
      0.151 + 0.075 * puff + 0.005 * Math.sin(11 * u + 7 * v),
      v * 0.22 * (1 - 0.12 * Math.abs(u) ** 8)];
  };
  const rim = (t) => {
    const q = t * 4;
    return q < 1 ? [2 * q - 1, -1] : q < 2 ? [1, 2 * q - 3]
      : q < 3 ? [5 - 2 * q, 1] : [-1, 7 - 2 * q];
  };
  patch(pillow, 32, 20, 0xaaa497, (u, v) => pillowPoint(2 * u - 1, 2 * v - 1));
  patch(pillow, 48, 1, 0x999487, (u, v) => {
    const point = pillowPoint(...rim(u));
    point[1] = 0.13 + (point[1] - 0.13) * v;
    return point;
  });
  pipe(pillow, Array.from({ length: 49 }, (_, i) => pillowPoint(...rim(i / 48))), 0.0035, 0x77766c, 'cloth', 32);
  const cover = group(root, 0, 0.198, 0.275);
  const drape = (a, b) => {
    const u = a - 0.5;
    const first = 0.075 * Math.exp(-(((b - 0.24 - 0.11 * a) / 0.09) ** 2));
    const second = 0.09 * Math.exp(-(((b - 0.67 + 0.18 * a) / 0.08) ** 2));
    const wrinkles = 0.012 * Math.sin(16 * u + 7 * b) + 0.008 * Math.sin(13 * b - 6 * u);
    const slack = Math.max(0, Math.min(1, (0.73 - a) / 0.25));
    const edge = Math.max(0, Math.abs(u) - 0.45) * 0.24 + Math.max(0, b - 0.96) * 0.20;
    return [1.06 * u + 0.012 * Math.sin(4 * b) * Math.sin(Math.PI * a),
      0.012 + (first + second + wrinkles) * slack - edge,
      1.45 * (b - 0.5) + 0.012 * Math.sin(7 * a) * Math.sin(Math.PI * b)];
  };
  patch(cover, 32, 32, 0x5b6863, drape);
  patch(cover, 32, 4, 0x6b776f, (a, b) => {
    const point = drape(a, b * 0.075);
    point[1] += 0.003;
    return point;
  });
  pipe(cover, Array.from({ length: 17 }, (_, i) => {
    const point = drape(i / 16, 0.075);
    point[1] += 0.004;
    return point;
  }), 0.003, 0x899085, 'cloth', 32);
  const animate = (fraction) => { cover.position.z = 0.275 + 0.26 * fraction; };
  use({ id: 'shelter-bedding', root, kind: 'rest', animate, solid: [1.18, 2.13] });
}

function campBackpack(parent, use) {
  const root = group(parent, 9.11, 0, 5.01, -0.15);
  const vertices = [];
  const triangles = [];
  const ringPoints = [];
  const segments = 32;
  const levels = [[0.03, 0.90], [0.08, 0.99], [0.28, 1.02], [0.46, 0.97], [0.55, 0.88]];
  for (let j = 0; j < levels.length; j++) {
    const [y, scale] = levels[j];
    for (let i = 0; i < segments; i++) {
      const angle = 2 * Math.PI * i / segments;
      const c = Math.cos(angle), d = Math.sin(angle);
      const x = Math.sign(c) * Math.sqrt(Math.abs(c)) * 0.32 * scale;
      const z = Math.sign(d) * Math.sqrt(Math.abs(d)) * 0.22 * scale;
      vertices.push(x, y, z);
      if (j === levels.length - 1) ringPoints.push([x, y, z]);
      if (j < levels.length - 1) {
        const a = j * segments + i;
        const b = j * segments + (i + 1) % segments;
        triangles.push(a, b, a + segments, b, b + segments, a + segments);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  piece(root, geometry, CANVAS, 'cloth');
  ringPoints.push(ringPoints[0]);
  pipe(root, ringPoints, 0.009, 0x4f4c3f, 'cloth', 64);
  orb(root, 0, 0.22, 0.21, 0.24, 0.17, 0.075, 0x676553, 'cloth');
  const lining = group(root);
  orb(lining, 0, 0.51, 0, 0.26, 0.012, 0.17, 0x302f29, 'cloth');
  const roll = group(lining, -0.12, 0.545, 0);
  cylinder(roll, 0, 0, 0, 0.055, 0.055, 0.10, 0xa49b7e, 'cloth');
  const flask = group(lining, 0.09, 0.545, 0.02);
  cylinder(flask, 0, 0, 0, 0.042, 0.045, 0.10, 0x64705d, 'metal');
  pipe(root, [[-0.23, 0.42, 0.22], [-0.21, 0.27, 0.29], [-0.19, 0.10, 0.22]], 0.018, 0x4e4c3e, 'cloth');
  pipe(root, [[0.23, 0.42, 0.22], [0.21, 0.27, 0.29], [0.19, 0.10, 0.22]], 0.018, 0x4e4c3e, 'cloth');
  pipe(root, [[-0.18, 0.30, 0.277], [0, 0.32, 0.29], [0.18, 0.30, 0.277]], 0.006, 0xaaa185, 'cloth');
  const lid = group(root, 0, 0.59, -0.18);
  const fabric = sheet(lid, 0.57, 0.40, 0x827b62, 1.1, 0.009);
  fabric.position.z = 0.20;
  box(lid, 0, -0.095, 0.39, 0.42, 0.20, 0.025, 0x827b62, 'cloth');
  box(lid, 0, -0.17, 0.409, 0.075, 0.12, 0.012, 0x514e3f, 'cloth');
  box(lid, 0, -0.22, 0.419, 0.07, 0.025, 0.012, 0x9c8d69, 'metal');
  pipe(lid, [[-0.14, 0.02, 0.12], [-0.11, 0.08, 0.12], [0.11, 0.08, 0.12], [0.14, 0.02, 0.12]], 0.012, 0x4d4a3e, 'cloth');
  const animate = (fraction) => {
    lid.rotation.x = -1.14 * fraction;
    lining.position.y = -0.068 * (1 - fraction);
  };
  use({ id: 'shelter-backpack', root, kind: 'toggle', animate, solid: [0.76, 0.60] });
  use({ id: 'shelter-roll', root: roll, kind: 'inspect', animate: (fraction) => { roll.position.y = 0.545 + 0.12 * fraction; roll.rotation.z = 0.25 * fraction; } });
  use({ id: 'shelter-flask', root: flask, kind: 'inspect', animate: (fraction) => { flask.position.y = 0.545 + 0.12 * fraction; flask.rotation.z = -0.22 * fraction; } });
}

function campLantern(parent, use) {
  const root = group(parent, 8.02, 0, 5.11);
  cylinder(root, 0, 0.055, 0, 0.13, 0.15, 0.11, 0x574c3f, 'iron');
  cylinder(root, 0, 0.13, 0, 0.11, 0.13, 0.06, RUST, 'iron');
  const chimney = new T.LatheGeometry([[0.064, 0.135], [0.094, 0.16], [0.102, 0.185], [0.1, 0.216],
    [0.069, 0.315], [0.068, 0.389], [0.077, 0.424]].map(a => new T.Vector2(...a)), 40);
  piece(root, chimney, 0xd8cdb2, 'glass');
  cylinder(root, 0, 0.168, 0, 0.019, 0.069, 0.036, 0xc18b4d, 'brass');
  cylinder(root, 0, 0.187, 0, 0.011, 0.012, 0.031, 0x39261a, 'cloth');
  for (const y of [0.012, 0.106, 0.145, 0.413, 0.433]) {
    const trim = y < 0.11 ? 0.144 : y === 0.145 ? 0.112 : 0.131;
    cylinder(root, 0, y, 0, trim, trim, 0.009, 0x98734c, 'brass', 36);
  }
  rod(root, [0, 0.085, 0.108], [0, 0.085, 0.155], 0.014, 0x826237, 'brass');
  rod(root, [0, 0.085, 0.15], [0, 0.085, 0.164], 0.027, 0xb98444, 'brass');
  for (let i = 0; i < 12; i++) {
    const rib = group(root, 0, 0, 0, i * Math.PI / 6);
    const hue = i % 3 ? 0x22221a : 0x4d372a;
    box(rib, 0, 0.456, 0.091, 0.022, 0.021, 0.008, hue, 'metal').rotation.x = -0.88;
    if (i % 2 === 0) pipe(rib, [[0, 0.144, 0.1], [0, 0.212, 0.109], [0, 0.41, 0.096]], 0.0026, IRON, 'iron');
  }
  cylinder(root, 0, 0.474, 0, 0.058, 0.075, 0.027, IRON, 'iron');
  cylinder(root, 0, 0.492, 0, 0.071, 0.071, 0.012, 0x453627, 'brass');
  for (const x of [-0.12, 0.12]) {
    rod(root, [x, 0.14, 0], [x * 0.7, 0.43, 0], 0.009, IRON, 'iron');
  }
  cylinder(root, 0, 0.44, 0, 0.07, 0.14, 0.06, 0x5f5547, 'iron');
  pipe(root, [[-0.08, 0.46, 0], [-0.07, 0.59, 0], [0, 0.64, 0], [0.07, 0.59, 0], [0.08, 0.46, 0]], 0.009, IRON, 'iron');
  const flame = piece(root, new T.LatheGeometry([[0, 0.196], [0.017, 0.208], [0.021, 0.231],
    [0.015, 0.257], [0.007, 0.282], [0, 0.30]].map(a => new T.Vector2(...a)), 16), 0xffb23e, 'light');
  const light = new T.PointLight(0xffae68, 0, 2.6, 2);
  light.position.set(0, 0.28, 0);
  root.add(light);
  const animate = (fraction) => {
    flame.visible = fraction > 0.01;
    light.intensity = 1.3 * fraction;
  };
  animate(0);
  use({ id: 'shelter-lantern', root, kind: 'light', grip: 'lantern', mobile: true, radius: 0.16, animate });
}

function campWater(parent, use) {
  const root = group(parent, 8.06, 0, 2.12, 0.20);
  cylinder(root, 0, 0.145, 0, 0.075, 0.085, 0.25, 0x636f67, 'glass');
  cylinder(root, 0, 0.285, 0, 0.032, 0.055, 0.045, 0x646d5d, 'glass');
  const cap = group(root, 0, 0.32, 0);
  cylinder(cap, 0, 0, 0, 0.035, 0.035, 0.03, 0x9a8c6e, 'metal');
  const animate = (fraction) => { cap.position.y = 0.32 + 0.07 * fraction; cap.rotation.y = 1.8 * fraction; };
  use({ id: 'shelter-water', root, kind: 'inspect', animate });
}

function campTin(parent, use) {
  const root = group(parent, 8.42, 0, 5.35);
  const wall = piece(root, new T.CylinderGeometry(0.10, 0.10, 0.18, 24, 1, true), 0x7f7966, 'metal');
  wall.position.y = 0.09;
  cylinder(root, 0, 0.145, 0, 0.094, 0.094, 0.015, 0x785b40, 'paint');
  cylinder(root, 0, 0.06, 0, 0.101, 0.101, 0.015, RUST, 'iron');
  print(root, 0, 0.115, 0.103, 0.13, 0.05, 'BEANS', 0xbcb099, 0x54483d);
  const lid = group(root, 0, 0.182, -0.10);
  cylinder(lid, 0, 0, 0.10, 0.105, 0.105, 0.015, 0x999383, 'metal');
  const animate = (fraction) => { lid.rotation.x = -1.65 * fraction; };
  use({ id: 'shelter-tin', root, kind: 'toggle', animate });
}

function campNotebook(parent, use) {
  const root = group(parent, 8.85, 0.245, 4.12, 0.16);
  box(root, 0, 0, 0, 0.24, 0.035, 0.33, 0xa69d84, 'paper');
  box(root, 0, -0.025, 0, 0.25, 0.012, 0.34, 0x5a4f3f, 'cloth');
  const cover = group(root, -0.12, 0.025, 0);
  box(cover, 0.12, 0, 0, 0.24, 0.012, 0.34, 0x5c5548, 'cloth');
  const animate = (fraction) => { cover.rotation.z = 2.35 * fraction; };
  use({ id: 'shelter-notebook', root, kind: 'inspect', animate });
}

export function shelter(parent, use) {
  campLocker(parent, use);
  campBedding(parent, use);
  campBackpack(parent, use);
  campLantern(parent, use);
  campWater(parent, use);
  campTin(parent, use);
  campNotebook(parent, use);
}

const china = 0xe3dfc9;
const jade = 0x70a69a;
const wool = 0x908472;
const ink = 0x303432;
const tau = 2 * Math.PI;

function medicineJar(parent, x, y, z, color, size = 1) {
  const jar = group(parent, x, y, z);
  jar.scale.setScalar(size);
  cylinder(jar, 0, 0.078, 0, 0.049, 0.05, 0.156, color, 'enamel');
  cylinder(jar, 0, 0.171, 0, 0.024, 0.049, 0.03, color, 'enamel');
  cylinder(jar, 0, 0.2, 0, 0.025, 0.024, 0.038, 0xac8e61, 'wood');
  cylinder(jar, 0, 0.086, 0, 0.0505, 0.051, 0.07, PAPER, 'paper');
  cross(jar, 0, 0.088, 0.05, 0.045);
}

function cabinetLeaf(root, side) {
  const hinge = group(root, side * 0.57, 0, 0.225);
  const c = -side * 0.285;
  box(hinge, c, 1.254, 0, 0.532, 1.266, 0.008, 0x87a2a1, 'glass');
  for (const x of [c - 0.262, c + 0.262]) {
    box(hinge, x, 1.25, 0.01, 0.048, 1.32, 0.04, jade, 'enamel');
  }
  for (const y of [0.602, 1.895]) box(hinge, c, y, 0.012, 0.55, 0.052, 0.04, jade, 'enamel');
  const h = c - side * 0.16;
  pipe(hinge, [[h, 1.03, 0.018], [h, 1.05, 0.08], [h, 1.21, 0.08], [h, 1.23, 0.018]], 0.014, IRON, 'metal', 9);
  for (const [x, y] of [[0.22, 1.89], [-0.1, 1.89], [-0.24, 1.25], [0.24, 1.33], [0.14, 0.62]]) {
    const mid = [c + x * 0.52 - 0.068, 0.61 * y + 0.59, 0.008];
    rod(hinge, [c - 0.046, 1.41, 0.008], mid, 0.0015, ink, 'metal', 4);
    rod(hinge, mid, [c + x, y, 0.008], 0.0011, ink, 'metal', 4);
  }
  return hinge;
}

function medicineCupboard(parent, use) {
  const root = group(parent, 3.15, 0, -21.028, -2.06);
  cabinetBody(root, 1.18, 2.1, 0.43, jade);
  const left = cabinetLeaf(root, -1), right = cabinetLeaf(root, 1);
  box(root, 0, 0.326, 0.219, 1.16, 0.5, 0.039, 0x758d77, 'enamel');
  box(root, 0, 1.995, 0.213, 1.16, 0.15, 0.035, jade, 'enamel');
  print(root, 0, 1.995, 0.236, 0.78, 0.117, 'DISPENSARY', 0xbec4b5, 0x384541);
  cross(root, 0, 0.31, 0.246, 0.198);
  for (const [y, jars] of [[0.7685, 3], [1.4405, 4]]) {
    for (let i = 0; i < jars; i++) {
      medicineJar(root, 0.04 + i * 0.14, y, i % 2 ? 0.02 : -0.04, i % 2 ? 0x254446 : 0x60381c, 1 + 0.16 * (i % 3));
    }
    for (let i = 0; i < 3; i++) {
      const carton = group(root, -0.29, y + 0.06 + i * 0.121, 0, 0.077 * i);
      box(carton, 0, 0, 0, 0.29, 0.12, 0.21, PAPER, 'paper');
      print(carton, 0, 0, 0.109, 0.2, 0.064, i === 0 ? 'GAUZE' : 'COTTON', 0xd7cdb5, 0x364a45);
    }
  }
  use({ id: 'infirmary-cupboard', root, open: true, kind: 'toggle', solid: [1.08, 1.35], animate(t) {
    left.rotation.y = -0.72 * t;
    right.rotation.y = 1.44 * t;
  } });
}

function knitCoat(parent) {
  const root = group(parent, 1.74, 0, -20.45, Math.PI);
  box(root, 0, 2.07, -0.207, 1.08, 0.11, 0.052, 0x704936, 'wood');
  for (const x of [-0.38, 0, 0.38]) {
    pipe(root, [[x, 2.09, -0.212], [x, 2.04, -0.14], [x, 2.05, -0.08], [x, 2.12, -0.078]], 0.013, IRON, 'iron', 7);
  }
  pipe(root, [[-0.053, 2.051, -0.101], [0, 2.118, -0.1], [0.05, 2.06, -0.09], [0, 1.92, -0.028]], 0.005, RUST, 'iron', 10);
  patch(root, 64, 32, wool, (u, v) => {
    const a = u * tau, x = Math.cos(a), z = Math.sin(a);
    const tuck = 0.017 * Math.sin(11 * a + 1.9 * v) + 0.008 * Math.cos(23 * a - v);
    const taper = 1 - 0.55 * v ** 12;
    return [x * (0.302 + 0.038 * (1 - v) + tuck) * taper,
      0.684 + 1.254 * v - 0.072 * x * x * v ** 9 + (0.024 * x + tuck) * (1 - v),
      z * (0.134 + tuck) * taper];
  });
  for (const s of [-1, 1]) {
    patch(root, 28, 22, wool, (u, v) => {
      const a = u * tau;
      const fold = 0.078 + 0.036 * v + 0.007 * Math.sin(5 * a + 13 * v) - 0.02 * Math.sin(17 * v) ** 8;
      return [s * (0.326 + 0.064 * Math.sin(v * Math.PI) - 0.108 * v ** 5) + fold * Math.cos(a),
        0.965 + 0.89 * v - 0.04 * Math.cos(a) * s * v ** 5, 0.042 + fold * Math.sin(a) - 0.061 * v];
    });
    pipe(root, [[s * 0.015, 1.44, 0.134], [s * 0.115, 1.69, 0.139],
      [s * 0.165, 1.856, 0.096], [s * 0.096, 1.926, 0]], 0.049, 0xa29980, 'cloth');
    box(root, s * 0.198, 1.019, 0.106, 0.144, 0.172, 0.024, 0x887e6a, 'cloth').rotation.y = s * 0.27;
    rod(root, [s * 0.131, 1.104, 0.14], [s * 0.27, 1.094, 0.102], 0.008, wool, 'cloth');
  }
  for (let i = 0; i < 5; i++) rod(root, [0, 0.81 + i * 0.143, 0.124], [0, 0.81 + i * 0.143, 0.166], 0.015, 0x48352b, 'wood');
  box(root, -0.173, 1.55, 0.121, 0.1, 0.094, 0.018, PAPER, 'cloth');
  cross(root, -0.173, 1.55, 0.135, 0.076);
}


function caster(parent, x, z, r) {
  const pivot = group(parent, x, r, z);
  rod(pivot, [-0.018, 0, 0], [0.018, 0, 0], r, ink, 'rubber', 18);
  rod(pivot, [-0.021, 0, 0], [0.021, 0, 0], r * 0.61, 0xaca796, 'metal');
  rod(parent, [x, 2 * r, z], [x, 2 * r + 0.066, z], 0.024, RUST, 'iron');
  return pivot;
}

function privacyPanel(part, phase) {
  const w = 0.694;
  pipe(part, [[0, 0.074, 0], [0, 1.52, 0], [0.009, 1.676, 0], [0.075, 1.711, 0],
    [w - 0.075, 1.711, 0], [w - 0.009, 1.676, 0], [w, 1.52, 0], [w, 0.074, 0]],
    0.017, china, 'iron', 38);
  rod(part, [0, 0.182, 0], [w, 0.182, 0], 0.012, 0x9ca997, 'iron');
  for (let i = 0; i < 9; i++) {
    const ring = piece(part, new T.TorusGeometry(0.04, 0.0035, 6, 16), RUST, 'iron');
    ring.position.set(0.048 + i * 0.074, 1.691, 0);
    ring.rotation.y = Math.PI / 2;
  }
  const hem = (u) => 0.209 + 0.035 * Math.sin(9 * u + phase) + 0.022 * Math.sin(53 * u)
    + 0.121 * Math.pow(Math.abs(Math.sin(4 * u + phase)), 46) + 0.008 * Math.sin(u * 383);
  const fold = (u, v) => {
    const f = tau * u * 8 + Math.sin(v * 9 + u * 11 + phase) * (1 - v);
    return [0.033 + u * (w - 0.066) + 0.013 * Math.cos(9 * v) * (1 - v),
      1.665 * v + hem(u) * (1 - v) - 0.025 * v ** 9 * Math.sin(u * 8 * Math.PI) ** 2,
      0.037 * Math.cos(f) + 0.009 * Math.sin(f * 2) + 0.016 * Math.sin(12 * u + 7 * v)];
  };
  patch(part, 88, 22, 0x96a48b, fold);
  for (let i = 0; i < 63; i++) {
    const [x, y, z] = fold((i + 0.5) / 63, 0);
    rod(part, [x, y + 0.011, z], [x - 0.014, y - 0.036 * (1 + Math.sin(47 * i)), z], 0.0024, 0x9eac92, 'cloth', 4);
  }
}

function foldingScreen(parent, use) {
  const root = group(parent, -1.792, 0, -20.661, Math.PI);
  const left = group(root, -0.743);
  const right = group(left, 0.74);
  privacyPanel(left, 0.27);
  privacyPanel(right, 2);
  for (const [part, x] of [[left, 0], [right, 0], [right, 0.694]]) caster(part, x, 0, 0.043);
  for (const y of [0.27, 1.5]) rod(left, [0.68, y, 0], [0.74, y, 0], 0.024, RUST, 'iron');
  use({ id: 'infirmary-screen', root, kind: 'toggle', solid: [1.458, 0.481], animate(t) {
    left.rotation.y = 0.127 + 0.33 * t;
    right.rotation.y = -left.rotation.y * 2.03;
  } });
}

function quilt(parent) {
  const drape = (u, v) => {
    const d = v * 1.466 - 0.483, x = 0.948 - 1.362 * u;
    const bend = Math.min(1, Math.max(0, (d - 0.416) * 7));
    const bulge = 0.042 * Math.sin(17 * u + 4 * v) + 0.016 * Math.sin(42 * u - 2.3 * v);
    const stitch = Math.sin(7 * Math.PI * u) ** 6 * 0.027;
    const sag = 0.023 * Math.sin(24 * v - 2.4 * u) + 0.018 * Math.sin(13 * v);
    return [x + 0.017 * Math.cos(v * 6),
      0.764 + (1 - bend) * (bulge + sag - stitch) - Math.max(0, d - 0.466) + 0.021 * bend * Math.sin(24 * u),
      -Math.min(d, 0.513) - (bulge + 0.018 - stitch) * bend];
  };
  patch(parent, 70, 50, 0x587783, drape);
  patch(parent, 8, 50, 0x8c9893, (u, v) => {
    const [x, y, z] = drape(0.935 + 0.065 * u, v);
    return [x, y + 0.01, z - 0.012];
  });
  for (let i = 0; i < 57; i++) {
    const [x, y, z] = drape(i / 57, 1);
    rod(parent, [x, y + 0.006, z], [x - 0.024, y - 0.046 - 0.022 * Math.sin(i * 57), z], 0.0041, 0x82959a, 'cloth', 4);
  }
}

function cot(parent, use, x, z, id, yaw) {
  const root = group(parent, x, 0, z, yaw);
  for (const s of [-1, 1]) {
    const x = s * 1.043;
    for (const d of [-0.47, 0.47]) caster(root, x, d, 0.065);
    pipe(root, [[x, 0.126, -0.47], [x, 0.905, -0.47], [x, 1.015, -0.426], [x, 1.045, -0.31],
      [x, 1.045, 0.31], [x, 1.015, 0.426], [x, 0.905, 0.47], [x, 0.126, 0.47]],
      0.023, china, 'iron', 36);
    for (let i = -3; i <= 3; i++) {
      rod(root, [x, 0.475, i * 0.112], [x, 1.039, i * 0.112], 0.009, china, 'iron');
    }
    rod(root, [-1.04, 0.446, s * 0.47], [1.04, 0.446, s * 0.47], 0.028, IRON, 'iron');
    rod(root, [x, 0.466, -0.47], [x, 0.466, 0.47], 0.021, china, 'iron');
  }
  box(root, 0.296, 0.558, 0, 1.411, 0.18, 0.94, 0xb8ac91, 'cloth');
  const head = group(root, -0.41, 0.557);
  box(head, -0.295, 0, 0, 0.583, 0.18, 0.94, 0xc5b6a0, 'cloth');
  orb(head, -0.331, 0.169, 0, 0.262, 0.12, 0.416, 0xddd1b4, 'cloth').rotation.y = -0.08;
  quilt(root);
  use({ id, root, kind: 'rest', solid: [2.18, 1.12], animate(t) { head.rotation.z = -0.384 * t; } });
}

function cartSupplies(parent) {
  const top = group(parent, 0, 0.797, 0, Math.PI);
  const bowl = group(top, 0.056, 0, -0.02);
  const profile = [[0, 0], [0.07, 0], [0.113, 0.05], [0.126, 0.091], [0.118, 0.092], [0.106, 0.055], [0.061, 0.009], [0, 0.009]];
  piece(bowl, new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 36), 0xc3c8bb, 'enamel');
  const rim = piece(bowl, new T.TorusGeometry(0.123, 0.0058, 8, 32), 0x273744, 'metal');
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.092;
  const shade = group(top, -0.183, 0, 0.07);
  shade.name = 'paper-lamp';
  cylinder(shade, 0, 0.05, 0, 0.087, 0.088, 0.1, 0x805039, 'iron');
  patch(shade, 60, 7, 0xab8553, (u, v) => {
    const a = -tau * u, r = 0.075 + 0.004 * Math.sin(18 * a + v);
    return [r * Math.cos(a), 0.092 + v * (0.313 + 0.018 * Math.sin(417 * u)), r * Math.sin(a)];
  }, 'light');
  medicineJar(top, 0.239, 0, 0.126, 0x2f473f);
  medicineJar(top, 0.235, 0, -0.123, 0x6d422b, 0.79);
  for (let i = 0; i < 3; i++) {
    cylinder(top, -0.213 + i * 0.142, -0.446, 0.083, 0.058, 0.06, 0.151, i === 2 ? 0x9c743d : jade, 'enamel');
    cylinder(top, -0.213 + i * 0.142, -0.364, 0.083, 0.061, 0.06, 0.017, 0x918d83, 'metal');
  }
}

function rollingCart(parent, use) {
  const start = -22.645, cart = group(parent, -1.532, 0, start);
  const wheels = [];
  for (const x of [-0.322, 0.322]) {
    for (const z of [-0.252, 0.252]) wheels.push(caster(cart, x, z, 0.052));
    pipe(cart, [[x, 0.114, -0.252], [x, 0.889, -0.252], [x, 0.969, -0.198], [x, 0.969, 0.198],
      [x, 0.889, 0.252], [x, 0.114, 0.252]], 0.016, china, 'iron', 28);
  }
  for (const y of [0.28, 0.776]) {
    box(cart, 0, y, 0, 0.654, 0.042, 0.507, jade, 'enamel');
    for (const z of [-0.252, 0.252]) box(cart, 0, y + 0.032, z, 0.638, 0.061, 0.016, 0x7a9380, 'iron');
  }
  use({ id: 'infirmary-cart', root: cart, kind: 'push', solid: [0.71, 0.57], animate(t) {
    cart.position.z = start + 0.177 * t;
    for (const wheel of wheels) wheel.rotation.x = 0.177 / 0.052 * t;
  } });
  cartSupplies(cart);
}

export function infirmary(parent, use) {
  medicineCupboard(parent, use);
  knitCoat(parent);
  cot(parent, use, -2.617, -21.46, 'infirmary-bed', 0);
  cot(parent, use, 2.685, -27.71, 'infirmary-spare', Math.PI);
  foldingScreen(parent, use);
  rollingCart(parent, use);
}
