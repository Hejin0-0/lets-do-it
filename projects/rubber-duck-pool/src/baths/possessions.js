import * as T from 'three';
import { box, group, orb, piece, pipe, print, rod } from './kit.js';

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
  const columns = 24;
  const rows = 32;
  const vertices = [];
  const triangles = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns - 0.5;
      const v = j / rows - 0.5;
      const edge = Math.max(0, Math.abs(u) - 0.39) * 0.28 + Math.max(0, Math.abs(v) - 0.44) * 0.24;
      const wrinkles = Math.sin(u * 21 + v * 7 + phase) * Math.sin(v * 8 + phase) * fold
        + Math.sin(v * 26 - u * 5 + phase) * fold * 0.37;
      vertices.push(u * width, wrinkles - edge, v * depth);
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i;
        triangles.push(a, a + columns + 1, a + 1, a + 1, a + columns + 1, a + columns + 2);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return piece(parent, geometry, color, 'cloth');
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
  box(root, 0, 0.094, 0, 1.05, 0.07, 1.96, 0x6f7167, 'cloth');
  orb(root, 0, 0.17, -0.70, 0.43, 0.11, 0.24, 0x999487, 'cloth');
  const cover = group(root, 0, 0.19, 0.18);
  sheet(cover, 1.07, 1.62, 0x5b6863, 1.2, 0.020);
  pipe(cover, [[-0.49, 0.008, -0.70], [-0.18, 0.02, -0.70], [0.15, 0.01, -0.70], [0.49, 0.005, -0.70]], 0.006, 0x87887a, 'cloth');
  const animate = (fraction) => { cover.position.z = 0.18 + 0.26 * fraction; };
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

function cupboardDoor(root, side) {
  const hinge = group(root, side * 0.57, 0, 0.225);
  const center = -side * 0.285;
  box(hinge, center, 1.06, 0, 0.54, 1.18, 0.012, 0xa5c4c1, 'glass');
  for (const dx of [-0.27, 0.27]) {
    box(hinge, center + dx, 1.06, 0.012, 0.032, 1.22, 0.035, ENAMEL, 'enamel');
  }
  for (const y of [0.46, 1.06, 1.66]) {
    box(hinge, center, y, 0.012, 0.55, 0.035, 0.035, ENAMEL, 'enamel');
  }
  box(hinge, center - side * 0.19, 0.96, 0.042, 0.025, 0.10, 0.025, IRON, 'metal');
  return hinge;
}

function medicineCupboard(parent, use) {
  const root = group(parent, 4.52, 0, -24.20, -Math.PI / 2);
  cabinetBody(root, 1.18, 1.79, 0.43, ENAMEL);
  const left = cupboardDoor(root, -1);
  const right = cupboardDoor(root, 1);
  box(root, 0, 1.72, 0.218, 1.16, 0.14, 0.025, ENAMEL, 'enamel');
  print(root, 0, 1.72, 0.236, 0.58, 0.09, 'FIRST AID', 0xbec4b5, 0x6c3833);
  cross(root, -0.43, 1.72, 0.237, 0.08);
  const animate = (fraction) => {
    left.rotation.y = -1.10 * fraction;
    right.rotation.y = 1.10 * fraction;
  };
  use({ id: 'infirmary-cupboard', root, kind: 'toggle', animate, solid: [0.53, 1.20] });
  medicine(root, use);
  bandages(root, use);
  gauze(root, use);
  powder(root, use);
}

function medicine(parent, use) {
  const root = group(parent, -0.25, 1.23, 0);
  const bottle = group(root);
  cylinder(bottle, 0, 0.11, 0, 0.065, 0.068, 0.22, 0x675443, 'glass');
  cylinder(bottle, 0, 0.235, 0, 0.034, 0.048, 0.04, 0x675443, 'glass');
  cylinder(bottle, 0, 0.264, 0, 0.037, 0.037, 0.022, 0x9c9888, 'metal');
  box(bottle, 0, 0.11, 0.067, 0.092, 0.075, 0.005, PAPER, 'paper');
  cross(bottle, 0, 0.11, 0.071, 0.028);
  const animate = (fraction) => { bottle.position.y = 0.10 * fraction; bottle.rotation.z = 0.28 * fraction; };
  use({ id: 'infirmary-medicine', root, kind: 'inspect', animate });
}

function bandages(parent, use) {
  const root = group(parent, 0.22, 0.66, 0.01);
  box(root, 0, 0.075, 0, 0.30, 0.15, 0.20, 0xc5bfa9, 'paper');
  box(root, 0, 0.079, 0.103, 0.20, 0.08, 0.004, 0xdfd6c0, 'paper');
  cross(root, 0, 0.08, 0.107, 0.05);
  const animate = (fraction) => { root.position.y = 0.66 + 0.11 * fraction; root.rotation.z = -0.12 * fraction; };
  use({ id: 'infirmary-bandages', root, kind: 'inspect', animate });
}

function gauze(parent, use) {
  const root = group(parent, -0.23, 0.73, 0);
  const roll = cylinder(root, 0, 0, 0, 0.075, 0.075, 0.18, 0xc7c3af, 'cloth');
  roll.rotation.z = Math.PI / 2;
  const core = cylinder(root, -0.092, 0, 0, 0.026, 0.026, 0.006, 0x918b7b, 'paper');
  core.rotation.z = Math.PI / 2;
  const animate = (fraction) => { root.position.y = 0.73 + 0.10 * fraction; root.rotation.z = 0.30 * fraction; };
  use({ id: 'infirmary-gauze', root, kind: 'inspect', animate });
}

function powder(parent, use) {
  const root = group(parent, 0.23, 1.23, 0);
  cylinder(root, 0, 0.10, 0, 0.065, 0.065, 0.20, 0xaaa99a, 'enamel');
  box(root, 0, 0.11, 0.067, 0.10, 0.075, 0.004, PAPER, 'paper');
  cross(root, 0, 0.11, 0.071, 0.03);
  const lid = group(root, 0, 0.21, 0);
  cylinder(lid, 0, 0, 0, 0.067, 0.067, 0.025, 0x777c71, 'metal');
  const animate = (fraction) => { lid.position.y = 0.21 + 0.08 * fraction; };
  use({ id: 'infirmary-powder', root, kind: 'toggle', animate });
}

function coat(parent, use) {
  const root = group(parent, 4.64, 1.94, -26.48, -Math.PI / 2);
  const hanging = group(root);
  const shape = new T.Shape();
  const outline = [[-0.20, 0], [-0.37, -0.09], [-0.49, -0.64], [-0.39, -0.69], [-0.27, -0.43], [-0.29, -1.12], [0, -1.15], [0.29, -1.12], [0.27, -0.43], [0.39, -0.69], [0.49, -0.64], [0.37, -0.09], [0.20, 0]];
  shape.moveTo(...outline[0]);
  for (const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  piece(hanging, new T.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: false }), 0xa29b86, 'cloth');
  for (const side of [-1, 1]) {
    const lapel = new T.Shape();
    lapel.moveTo(side * 0.19, 0);
    lapel.lineTo(side * 0.045, -0.08);
    lapel.lineTo(side * 0.04, -0.36);
    lapel.lineTo(side * 0.20, -0.19);
    lapel.lineTo(side * 0.14, -0.14);
    lapel.closePath();
    const fabric = piece(hanging, new T.ShapeGeometry(lapel), 0xb1aa95, 'cloth');
    fabric.position.z = 0.034;
    pipe(hanging, [[side * 0.32, -0.19, 0.033], [side * 0.35, -0.36, 0.04], [side * 0.40, -0.58, 0.033]], 0.006, 0x8d8879, 'cloth');
    rod(hanging, [side * 0.21, -0.62, 0.044], [side * 0.06, -0.62, 0.044], 0.005, 0xb5ae9a, 'cloth');
  }
  box(hanging, -0.13, -0.70, 0.032, 0.18, 0.19, 0.008, 0x918b7a, 'cloth');
  box(hanging, 0.13, -0.70, 0.032, 0.18, 0.19, 0.008, 0x918b7a, 'cloth');
  box(hanging, 0, -0.55, 0.035, 0.012, 0.94, 0.008, 0x7b776a, 'cloth');
  for (const y of [-0.23, -0.42, -0.61, -0.80]) orb(hanging, 0.035, y, 0.046, 0.012, 0.012, 0.006, 0x6c6a5e, 'metal');
  box(hanging, -0.15, -0.30, 0.034, 0.12, 0.12, 0.008, PAPER, 'cloth');
  cross(hanging, -0.15, -0.30, 0.043, 0.07);
  pipe(hanging, [[-0.24, 0.01, -0.01], [0, 0.13, -0.01], [0.24, 0.01, -0.01]], 0.009, 0x695f4f, 'wood');
  pipe(hanging, [[0, 0.10, -0.01], [0, 0.19, -0.01], [0.05, 0.23, -0.01]], 0.007, IRON, 'iron');
  const animate = (fraction) => { hanging.rotation.z = 0.13 * fraction; };
  use({ id: 'infirmary-coat', root, kind: 'inspect', animate });
}

function medicalBed(parent, use) {
  const root = group(parent, -3.84, 0, -24.32);
  const metal = 0x80796b;
  for (const x of [-0.50, 0.50]) {
    for (const z of [-1.01, 1.01]) {
      rod(root, [x, 0.08, z], [x, 0.94, z], 0.024, metal, 'iron');
      cylinder(root, x, 0.055, z, 0.055, 0.055, 0.06, 0x3f403b, 'rubber');
    }
    rod(root, [x, 0.50, -1.01], [x, 0.50, 1.01], 0.023, metal, 'iron');
    rod(root, [x, 0.22, -0.95], [x, 0.22, 0.95], 0.017, metal, 'iron');
  }
  for (const z of [-1.01, 1.01]) {
    pipe(root, [[-0.5, 0.75, z], [-0.49, 0.95, z], [-0.40, 1.01, z], [0.40, 1.01, z], [0.49, 0.95, z], [0.5, 0.75, z]], 0.024, metal, 'iron');
    for (const x of [-0.33, -0.11, 0.11, 0.33]) rod(root, [x, 0.53, z], [x, 0.94, z], 0.011, metal, 'iron');
  }
  box(root, 0, 0.54, -0.27, 0.96, 0.20, 1.42, 0xb1ae9c, 'cloth');
  const head = group(root, 0, 0.54, 0.43);
  box(head, 0, 0, 0.28, 0.96, 0.20, 0.56, 0xb1ae9c, 'cloth');
  orb(head, 0, 0.15, 0.35, 0.39, 0.09, 0.20, 0xc1bbac, 'cloth');
  const animate = (fraction) => { head.rotation.x = -0.32 * fraction; };
  use({ id: 'infirmary-bed', root, kind: 'rest', animate, solid: [1.12, 2.17] });
}

function bedBlanket(parent, use) {
  const root = group(parent, -3.84, 0.70, -24.61);
  const blanket = group(root);
  sheet(blanket, 1.00, 1.43, 0x526a6a, 0.3, 0.022);
  const fold = group(blanket, 0, 0.026, 0.48);
  sheet(fold, 0.97, 0.24, 0x738582, 1.4, 0.014);
  const animate = (fraction) => { blanket.position.z = -0.22 * fraction; fold.rotation.x = -0.58 * fraction; };
  use({ id: 'infirmary-blanket', root, kind: 'toggle', animate });
}

function screenCloth(parent, width) {
  const columns = 20;
  const rows = 16;
  const vertices = [];
  const triangles = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const v = j / rows;
      const x = 0.02 + u * (width - 0.04);
      const y = 0.29 + v * 1.32 + 0.018 * Math.sin(u * 15) * (1 - v);
      const z = 0.018 * Math.sin(u * 18 + v * 0.8) + 0.004 * Math.sin(v * 13 + u * 5);
      vertices.push(x, y, z);
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i;
        triangles.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  piece(parent, geometry, 0x9d9f91, 'cloth');
}

function screenPanel(parent, width) {
  for (const x of [0, width]) rod(parent, [x, 0.09, 0], [x, 1.72, 0], 0.015, IRON, 'iron');
  rod(parent, [0, 1.68, 0], [width, 1.68, 0], 0.014, IRON, 'iron');
  rod(parent, [0, 0.25, 0], [width, 0.25, 0], 0.012, IRON, 'iron');
  screenCloth(parent, width);
  for (let i = 1; i < 6; i++) {
    const ring = piece(parent, new T.TorusGeometry(0.017, 0.004, 6, 12), 0x777368, 'iron');
    ring.position.set(width * i / 6, 1.64, 0);
  }
  for (const x of [0, width]) {
    rod(parent, [x, 0.07, -0.13], [x, 0.07, 0.13], 0.012, IRON, 'iron');
  }
}

function foldingScreen(parent, use) {
  const root = group(parent, -3.15, 0, -27.15, Math.PI / 2);
  const a = group(root, -0.70, 0, 0);
  screenPanel(a, 0.47);
  const b = group(a, 0.47, 0, 0);
  screenPanel(b, 0.47);
  const c = group(b, 0.47, 0, 0);
  screenPanel(c, 0.47);
  const animate = (fraction) => {
    a.rotation.y = -0.12 - 0.30 * fraction;
    b.rotation.y = 0.24 + 0.64 * fraction;
    c.rotation.y = -0.30 - 0.58 * fraction;
  };
  animate(0);
  use({ id: 'infirmary-screen', root, kind: 'toggle', animate, solid: [0.90, 1.65] });
}

function rollingCart(parent, use) {
  const start = -25;
  const cart = group(parent, 2.03, 0, start);
  const wheels = [];
  for (const x of [-0.29, 0.29]) {
    for (const z of [-0.36, 0.36]) {
      rod(cart, [x, 0.12, z], [x, 0.92, z], 0.018, IRON, 'iron');
      const wheel = group(cart, x, 0.09, z);
      const tire = cylinder(wheel, 0, 0, 0, 0.075, 0.075, 0.038, 0x424641, 'rubber', 16);
      tire.rotation.z = Math.PI / 2;
      wheels.push(wheel);
    }
    pipe(cart, [[x, 0.76, -0.38], [x, 1.04, -0.38], [x, 1.10, -0.32], [x, 1.10, 0.32], [x, 1.04, 0.38], [x, 0.76, 0.38]], 0.016, IRON, 'iron');
  }
  for (const y of [0.30, 0.76]) {
    box(cart, 0, y, 0, 0.60, 0.04, 0.76, 0x7b8d80, 'enamel');
    for (const x of [-0.30, 0.30]) box(cart, x, y + 0.04, 0, 0.025, 0.08, 0.77, 0x788679, 'enamel');
    for (const z of [-0.38, 0.38]) box(cart, 0, y + 0.04, z, 0.60, 0.08, 0.025, 0x788679, 'enamel');
  }
  const animate = (fraction) => {
    cart.position.z = start + 0.16 * fraction;
    for (const wheel of wheels) wheel.rotation.x = 2.13 * fraction;
  };
  use({ id: 'infirmary-cart', root: cart, kind: 'push', animate, solid: [0.70, 1.18] });
  basin(cart, use);
  dressing(cart, use);
}

function basin(parent, use) {
  const root = group(parent, 0.10, 0.80, 0.17);
  const dish = group(root);
  const profile = [new T.Vector2(0, 0), new T.Vector2(0.09, 0), new T.Vector2(0.16, 0.05), new T.Vector2(0.18, 0.10), new T.Vector2(0.17, 0.105), new T.Vector2(0.15, 0.06), new T.Vector2(0.08, 0.015), new T.Vector2(0, 0.015)];
  piece(dish, new T.LatheGeometry(profile, 24), 0xc3c8bb, 'enamel');
  const rim = new T.TorusGeometry(0.175, 0.006, 8, 32);
  const ring = piece(dish, rim, 0x5d665e, 'metal');
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.10;
  const animate = (fraction) => { dish.position.y = 0.07 * fraction; dish.rotation.z = 0.30 * fraction; };
  use({ id: 'infirmary-basin', root, kind: 'inspect', animate });
}

function dressing(parent, use) {
  const root = group(parent, -0.14, 0.81, -0.20, -0.13);
  const packet = group(root);
  box(packet, 0, 0.115, 0, 0.20, 0.23, 0.10, 0xc2b18a, 'paper');
  box(packet, 0, 0.22, 0, 0.20, 0.025, 0.10, 0xa59576, 'paper');
  box(packet, 0, 0.12, 0.052, 0.14, 0.09, 0.005, 0xd6ccb0, 'paper');
  cross(packet, 0, 0.12, 0.058, 0.05);
  const animate = (fraction) => { packet.position.y = 0.10 * fraction; packet.rotation.z = -0.17 * fraction; };
  use({ id: 'infirmary-dressing', root, kind: 'inspect', animate });
}

export function infirmary(parent, use) {
  medicineCupboard(parent, use);
  coat(parent, use);
  medicalBed(parent, use);
  bedBlanket(parent, use);
  foldingScreen(parent, use);
  rollingCart(parent, use);
}
