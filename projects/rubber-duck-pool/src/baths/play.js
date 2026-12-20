import * as T from 'three';
import { box, group, orb, piece, pipe, rod } from './kit.js';
import { main, playPool } from './plan.js';
import { flume } from './slide.js';

const cream = 0xfff6d8, amber = 0xe79e15, navy = 0x19456f, red = 0xcd3423;
const pink = 0xe57286, black = 0x121e26, blue = 0x158bb6, mint = 0x45ac91;
const quarter = Math.PI / 2;
const stripes = [
  [red, cream, navy, cream, amber, cream],
  [mint, amber, cream, mint, red, cream],
  [cream, blue, navy, cream, red, amber],
  [blue, mint, amber, red, cream, navy],
];

function ball(root, radius, pattern, faded = false) {
  const cover = group(root);
  cover.rotation.set(0.61 * pattern, 0.24 * pattern, -1.12 - pattern * 0.44);
  const width = Math.PI / 3;
  for (const [i, color] of stripes[pattern % stripes.length].entries()) {
    const tint = new T.Color(color).lerp(new T.Color(0x695542), faded ? 0.44 : 0);
    const seam = new T.SphereGeometry(radius, 8, 18, width * i, width);
    const points = seam.attributes.position;
    for (let j = 0; j < points.count; j++) {
      const v = new T.Vector3().fromBufferAttribute(points, j);
      const inflate = 1 + Math.sin(Math.PI * (j % 9) / 8) * 0.027 * (1 - (v.y / radius) ** 2);
      points.setXYZ(j, v.x * inflate, v.y, v.z * inflate);
    }
    seam.computeVertexNormals();
    piece(cover, seam, tint.getHex(), 'rubber');
  }
  for (const side of [-1, 1]) {
    orb(cover, 0, radius * 0.988 * side, 0, radius * 0.201, radius * 0.026, radius * 0.201, cream, 'rubber');
  }
  rod(cover, [0, radius, 0], [0, radius + 0.01, 0], radius * 0.056, 0xdbd6c4, 'rubber');
}

function ring(root, color, trim) {
  const tube = piece(root, new T.TorusGeometry(0.493, 0.166, 16, 56), color, 'rubber');
  tube.position.y = 0.074;
  tube.rotation.x = quarter;
  const seam = piece(root, new T.TorusGeometry(0.661, 0.008, 6, 54), trim, 'rubber');
  seam.position.y = 0.072;
  seam.rotation.x = quarter;
  for (let i = 0; i < 12; i++) {
    const stripe = piece(root, new T.TorusGeometry(0.493, 0.168, 14, 4, i % 3 ? 0.064 : 0.236), trim, 'rubber');
    stripe.position.y = 0.074;
    stripe.rotation.set(quarter, 0, i * Math.PI / 6);
  }
  for (const side of [-1, 1]) {
    const x = side * 0.497;
    pipe(root, [[x, 0.213, -0.13], [x, 0.307, -0.08], [x, 0.307, 0.08], [x, 0.213, 0.13]], 0.019, trim, 'rubber', 10);
  }
}

function flamingo(root) {
  ring(root, pink, 0xffbdac);
  pipe(root, [[0, 0.098, 0.45], [0, 0.36, 0.55], [0, 0.71, 0.35],
    [0, 0.95, 0.36], [0, 1.055, 0.54]], 0.111, pink, 'rubber', 33);
  orb(root, 0, 1.041, 0.587, 0.16, 0.161, 0.178, pink, 'rubber');
  for (const side of [-1, 1]) {
    orb(root, side * 0.125, 1.064, 0.67, 0.036, 0.049, 0.047, cream, 'enamel');
    orb(root, side * 0.154, 1.068, 0.672, 0.015, 0.028, 0.027, black, 'rubber');
    orb(root, side * 0.49, 0.207, -0.056, 0.131, 0.166, 0.375, 0xe36880, 'rubber').rotation.x = 0.32;
  }
  orb(root, 0, 0.995, 0.77, 0.11, 0.096, 0.145, 0xf6ddbb, 'rubber').rotation.x = 0.35;
  orb(root, 0, 0.888, 0.856, 0.085, 0.145, 0.091, black, 'rubber').rotation.x = -0.397;
  orb(root, 0, 0.268, -0.555, 0.124, 0.223, 0.114, pink, 'rubber').rotation.x = -0.594;
}

function orca(root) {
  const hull = new T.SphereGeometry(1, 36, 24);
  const vertices = hull.attributes.position;
  const colors = [];
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i), y = vertices.getY(i);
    const girth = 0.8 + 0.44 * z;
    vertices.setXYZ(i, vertices.getX(i) * 0.39 * girth, 0.227 + y * 0.386 * girth + z * 0.11, z * 0.92);
    const belly = y < -0.2 + z * 0.145 || (z > -0.5 && z < -0.12 && y < 0.14);
    colors.push(...new T.Color(belly ? cream : black).toArray());
  }
  hull.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  hull.computeVertexNormals();
  piece(root, hull, 0xffffff, 'rubber');
  const fin = new T.Shape();
  fin.moveTo(-0.19, 0);
  fin.quadraticCurveTo(-0.11, 0.33, 0.286, 0.51);
  fin.quadraticCurveTo(0.178, 0.215, 0.26, 0);
  const dorsal = piece(root, new T.ExtrudeGeometry(fin, { depth: 0.05, bevelThickness: 0.024, bevelSize: 0.021, bevelSegments: 3 }), black, 'rubber');
  dorsal.rotation.y = quarter;
  dorsal.position.set(-0.025, 0.446, -0.053);
  for (const d of [-1, 1]) {
    orb(root, d * 0.329, 0.39, 0.43, 0.045, 0.076, 0.18, cream, 'rubber').rotation.y = -d * 0.078;
    orb(root, d * 0.316, 0.325, 0.613, 0.041, 0.045, 0.039, black, 'enamel');
    orb(root, d * 0.462, 0.123, 0.154, 0.346, 0.072, 0.126, black, 'rubber').rotation.y = d * 0.64;
    orb(root, d * 0.181, 0.118, -0.907, 0.273, 0.077, 0.113, black, 'rubber').rotation.y = d * 0.32;
  }
  pipe(root, [[-0.16, 0.56, 0.32], [-0.125, 0.678, 0.32], [0.125, 0.678, 0.32], [0.16, 0.56, 0.32]], 0.026, 0x404449, 'rubber');
}

export function duck(root, scale) {
  const d = group(root);
  d.scale.setScalar(scale);
  orb(d, 0, 0.084, 0, 0.19, 0.154, 0.245, 0xf2ae18, 'rubber');
  orb(d, 0, 0.273, 0.097, 0.166, 0.162, 0.156, 0xffc826, 'rubber');
  orb(d, 0, 0.226, 0.256, 0.109, 0.044, 0.08, 0xde5a15, 'rubber');
  orb(d, 0, 0.154, -0.197, 0.108, 0.104, 0.092, amber, 'rubber');
  for (const side of [-1, 1]) {
    orb(d, side * 0.165, 0.107, -0.024, 0.044, 0.078, 0.137, amber, 'rubber').rotation.x = 0.25;
    orb(d, side * 0.1, 0.291, 0.213, 0.024, 0.027, 0.025, 0x151517, 'enamel');
    orb(d, side * 0.104, 0.3, 0.234, 0.006, 0.007, 0.006, cream, 'enamel');
  }
}

function toy(root, id, radius, kind, grip = kind) {
  const floating = kind !== 'ball';
  const rise = grip === 'ball' && floating ? (radius - 0.01) * 0.47 : 0;
  return { root, id, kind, grip, radius, floating, rise, mobile: true, velocity: new T.Vector3() };
}

export function lostToys(parent, use) {
  const radius = 0.25;
  const beachBall = group(parent, 7.51, radius, -8.48);
  ball(beachBall, radius, 0, true);
  use(toy(beachBall, 'deck-ball', radius, 'ball'));
  const rubberDuck = group(parent, 2.95, main.level, -8.03, 1.25);
  duck(rubberDuck, 0.79);
  use(toy(rubberDuck, 'lost-duck', 0.235, 'duck'));
}

export function play(parent, use) {
  function add(id, x, z, radius, yaw = 0, grip = null) {
    const root = group(parent, x, playPool.level, z, yaw);
    use(toy(root, id, radius, 'float', grip));
    return root;
  }
  const balls = [[-4.91,-39.8], [1.21,-40.08], [4.65,-41], [-2.1,-42.77], [2.34,-44],
    [-3.87,-45.51], [5.76,-46.7], [0.068,-46.18], [-2.02,-49.4], [4.32,-48.07],
    [-4.98,-51.25], [1.39,-51.6], [-3.61,-53.13], [4.89,-55.53], [0.22,-56.15]];
  for (const [i, [x, z]] of balls.entries()) {
    const radius = [0.314, 0.283, 0.208, 0.271, 0.226][i % 5];
    const root = add('beach-ball-' + (i + 1), x, z, radius + 0.01, i * 1.83, 'ball');
    const body = group(root, 0, radius * 0.47);
    ball(body, radius, i + 1);
  }
  const rings = [[-1.04,-40.22,blue], [-4.43,-43.61,red], [4.31,-43.97,mint], [-1.8,-47.3,pink],
    [2.34,-48.03,amber], [-4.56,-55.55,navy], [0.86,-54.32,red]];
  for (const [i, [x, z, color]] of rings.entries()) ring(add('swim-ring-' + (i + 1), x, z, 0.672, i), color, cream);
  orca(add('orca', -1.13, -44.84, 1.112, 1.21));
  flamingo(add('flamingo', 1.77, -45.96, 0.918, -0.98));
  for (const [i, [x, z]] of [[-3.37,-41.53], [1.06,-42.5], [-4.7,-48], [0.55,-49.3], [-0.8,-53.92], [3.3,-56.68]].entries()) {
    duck(add('duck-' + (i + 1), x, z, 0.312, i * 1.17 - 0.517, 'duck'), 0.89);
  }
  for (const [i, [x, z]] of [[3.11,-39.56],[-5.23,-46.62],[1.29,-56.61]].entries()) {
    const root = add('kickboard-' + (i + 1), x, z, 0.446, 1.62 + i);
    box(root, 0, 0.035, 0, 0.367, 0.085, 0.554, amber, 'rubber');
    orb(root, 0, 0.034, -0.269, 0.185, 0.042, 0.121, amber, 'rubber');
    for (const s of [-1, 1]) box(root, s * 0.133, 0.079, 0, 0.029, 0.005, 0.528, navy, 'rubber');
  }
  flume(parent, use);
}
