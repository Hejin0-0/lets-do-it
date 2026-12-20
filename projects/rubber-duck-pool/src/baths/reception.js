import * as T from 'three';
import { box, group, orb, panel, patch, piece, pipe, print, rng, rod } from './kit.js';
import { clinic } from './plan.js';

const enamel = 0xc3b99c, wood = 0x7e5130, nickel = 0x847c65, ink = 0x2a3639, green = 0x457774;

function ticketDesk(parent, use) {
  const root = group(parent, -1.056, 0, -18.81);
  const desk = group(root, 0, 0, 0, Math.PI / 2);
  box(desk, 0, 0.46, 0, 1.49, 0.92, 0.53, wood, 'wood');
  for (let i = -3; i <= 3; i++) {
    box(desk, 0.203 * i, 0.45, 0.274, 0.197, 0.815, 0.021, i % 3 ? wood : 0x71482d, 'wood');
  }
  for (const x of [-0.69, 0.69]) {
    box(desk, x, 1.738, 0.158, 0.084, 1.626, 0.084, wood, 'wood');
    for (const z of [-0.154, 0.03, 0.162]) rod(desk, [x, 0.96, z], [x, 2.25, z], 0.012, nickel, 'brass');
  }
  for (const y of [1.317, 2.24, 2.51]) box(desk, 0, y, 0.156, 1.46, 0.063, 0.085, wood, 'wood');
  for (let i = -6; i <= 6; i++) {
    rod(desk, [i * 0.099, 1.329, 0.156], [i * 0.099, 2.52, 0.156], 0.009, nickel, 'brass', 6);
  }
  box(desk, 0, 0.943, 0, 1.588, 0.067, 0.638, 0x90613b, 'wood');
  box(desk, 0, 0.908, 0.313, 1.597, 0.011, 0.021, nickel, 'brass');
  print(desk, 0, 1.52, 0.177, 0.52, 0.135, 'TICKETS', 0x753527, 0xe0c9a0);
  const bell = group(desk, 0.38, 0.98, 0.122);
  rod(bell, [0, 0, 0], [0, 0.022, 0], 0.088, ink, 'wood', 24);
  orb(bell, 0, 0.045, 0, 0.073, 0.042, 0.073, 0xd4a664, 'brass');
  rod(bell, [0, 0.084, 0], [0, 0.111, 0], 0.009, ink, 'metal');
  rod(bell, [0, 0.11, 0], [0, 0.124, 0], 0.023, 0xe0b75e, 'brass');
  for (let i = 0; i < 3; i++) {
    const book = group(desk, -0.238, 1.002 + 0.049 * i, -0.008, 0.117 * i);
    box(book, 0, 0, 0, 0.284, 0.041, 0.193, 0xbaab8a, 'paper');
    box(book, 0, 0.022, 0, 0.29, 0.007, 0.21, i === 1 ? ink : 0x85422d, 'cloth');
  }
  use({ root, id: 'ticket-counter', kind: 'scenery', solid: [0.64, 1.58] });
}

function radiator(parent, x, z, yaw) {
  const unit = group(parent, x, 0, z, yaw);
  for (const y of [0.202, 0.821]) {
    rod(unit, [-0.603, y, 0], [0.62, y, 0], 0.048, 0xa48564, 'iron');
  }
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * 0.078;
    box(unit, x, 0.515, 0, 0.059, 0.67, 0.142, enamel, 'iron');
    for (const y of [0.183, 0.849]) rod(unit, [x, y, -0.068], [x, y, 0.067], 0.031, enamel, 'iron', 8);
  }
  pipe(unit, [[0.67, 0, 0], [0.67, 0.746, 0], [0.647, 0.815, 0], [0.5, 0.817, 0]], 0.023, nickel, 'iron');
  rod(unit, [0.667, 0.72, 0], [0.667, 0.792, 0], 0.044, ink, 'metal');
}

function reception(parent, use) {
  ticketDesk(parent, use);
  const side = group(parent, 1.251, 0, -18.081, -Math.PI / 2);
  radiator(side, 0, 0, 0);
  use({ id: 'ward-radiator', root: side, kind: 'scenery', solid: [0.203, 1.47] });
  for (const sign of [-1, 1]) {
    const x = 1.17 * sign;
    box(parent, x, 1.235, -16.02, 0.46, 2.47, 0.175, 0x97957c, 'plaster');
    box(parent, sign * 0.936, 1.211, -16.057, 0.096, 2.422, 0.223, green, 'wood');
    rod(parent, [sign * 1.06, 2.693, -16.14], [sign * 1.06, 2.693, -19.91], 0.032, nickel, 'iron');
  }
  box(parent, 0, 2.392, -16.058, 1.976, 0.089, 0.232, green, 'wood');
  const notice = group(side, 0.092, 1.946, -0.062);
  panel(notice, 0.5, 0, 0, 1.44, 0.79, 'scrawl', 0, 'tag');
}

function surgeryLamp(parent) {
  const joint = (a, b, r) => {
    rod(parent, a, b, r, green, 'iron', 18);
    orb(parent, ...a, r * 1.6, r * 1.6, r * 1.6, nickel, 'metal');
  };
  joint([-2.17, 3.84, -20.928], [-2.17, 3.474, -20.928], 0.046);
  joint([-2.17, 3.474, -20.928], [-1.364, 3.201, -21.018], 0.033);
  joint([-1.364, 3.201, -21.018], [-1.759, 2.707, -21.297], 0.037);
  const dome = group(parent, -1.625, 2.633, -21.23);
  dome.rotation.set(-0.143, -0.614, 1.035, 'YXZ');
  const profile = [[0, 0.18], [0.097, 0.176], [0.253, 0.105], [0.324, 0.056], [0.34, -0.084], [0.33, -0.087], [0.31, -0.063], [0.21, 0], [0, 0.029]];
  piece(dome, new T.LatheGeometry(profile.map(v => new T.Vector2(...v)), 48), green, 'iron');
  const rim = piece(dome, new T.TorusGeometry(0.333, 0.012, 8, 46), nickel, 'iron');
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.083;
  for (let i = 0; i < 5; i++) {
    const bulb = group(dome, 0, -0.059, 0, i * 2 * Math.PI / 5);
    orb(bulb, 0.184, 0, 0, 0.083, 0.062, 0.083, 0xfff2d4, 'enamel');
  }
  rod(dome, [0, -0.232, 0], [0, 0.04, 0], 0.026, ink, 'metal');
  pipe(parent, [[-2.17, 3.6, -20.928], [-2.022, 3.14, -21.03], [-1.601, 3.268, -21.08],
    [-1.455, 2.877, -21.134], [-1.824, 2.795, -21.231]], 0.012, ink, 'rubber', 21);
}

function mobile(parent) {
  const random = rng(119);
  for (let i = 0; i < 26; i++) {
    const x = 6.72 * (random() - 0.5), y = 2.182 + random() * 1.166;
    const z = (i > 15 ? -28.405 : -22.897) + random() * 2.16;
    const wing = group(parent, x, y, z, random() * Math.PI);
    const color = i % 4 ? 0x433428 : 0xe3b447;
    rod(wing, [0, 0, 0], [0, clinic.height - y, 0], 0.0012, 0x403733, 'cloth', 4);
    const pair = group(wing);
    pair.rotation.z = random() - 0.5;
    pair.rotation.x = random() - 0.45;
    for (const s of [-1, 1]) {
      const winglet = group(pair, 0, 0, 0, s * 0.63);
      patch(winglet, 6, 8, color, (u, v) => {
        const w = Math.sqrt(1 - (2 * v - 1) ** 2) * (0.072 + v * 0.03 - 0.031 * Math.sin(v * 6.4));
        return [s * w * u, 0.128 * (v - 0.53) + 0.033 * u * u * v, 0.013 * u * Math.sin(v * 4.07)];
      }, 'paper');
    }
    rod(pair, [0, -0.039, 0], [0, 0.051, 0], 0.005, ink, 'wood', 6);
  }
}

function supplies(parent, use) {
  const sink = group(parent, -2.71, 0, -28.292);
  const porcelain = 0xd0c9b4;
  const basin = [[0, 0.64], [0.176, 0.648], [0.291, 0.748], [0.324, 0.862],
    [0.319, 0.911], [0.29, 0.907], [0.267, 0.823], [0.124, 0.706], [0, 0.702]];
  const profile = basin.map(v => new T.Vector2(...v));
  piece(sink, new T.LatheGeometry(profile, 36), porcelain, 'enamel').scale.x = 1.39;
  rod(sink, [0, 0.654, 0], [0, 0.082, 0], 0.097, enamel, 'enamel');
  rod(sink, [0, 0.094, 0], [0, 0.002, 0], 0.204, enamel, 'enamel', 22);
  pipe(sink, [[0, 0.842, -0.288], [0, 1.104, -0.288], [0, 1.186, -0.258],
    [0, 1.196, -0.144], [0, 1.124, -0.109]], 0.014, nickel, 'metal', 14);
  for (const s of [-1, 1]) {
    rod(sink, [s * 0.171, 0.862, -0.268], [s * 0.171, 0.996, -0.268], 0.024, nickel, 'metal');
    rod(sink, [s * 0.121, 0.991, -0.268], [s * 0.22, 0.991, -0.268], 0.011, porcelain, 'metal');
  }
  box(sink, 0, 1.786, -0.427, 0.91, 1.155, 0.133, green, 'iron');
  box(sink, 0, 1.786, -0.357, 0.825, 1.089, 0.014, 0x708687, 'metal');
  box(sink, 0, 1.162, -0.335, 0.973, 0.033, 0.26, enamel, 'iron');
  use({root: sink, id: 'infirmary-basin', kind: 'scenery', solid: [0.956,0.81]});
  radiator(parent, -4.578, -25.82, Math.PI / 2);
  const stand = group(parent, -3.903, 0, -21.52);
  rod(stand, [0, 0.068, 0], [0, 2.277, 0], 0.013, nickel, 'metal');
  for (let i = 0; i < 4; i++) {
    const base = group(stand, 0, 0, 0, i * Math.PI / 2);
    rod(base, [0, 0.08, 0], [0.166, 0.036, 0], 0.015, ink, 'iron');
  }
  pipe(stand, [[-0.124, 2.253, 0], [-0.158, 2.272, 0], [-0.117, 2.309, 0], [0, 2.257, 0],
    [0.116, 2.313, 0], [0.164, 2.272, 0], [0.125, 2.244, 0]], 0.008, nickel, 'metal');
  use({root: stand, id: 'iv-stand', kind: 'scenery', solid: [0.336,0.336]});
}

export function wardDetails(parent, use) {
  reception(parent, use);
  surgeryLamp(parent);
  supplies(parent, use);
  mobile(parent);
  for (const [x, z] of [[1.171, -20.263], [3.643, -28.743]]) {
    rod(parent, [x, 0, z], [x, clinic.height, z], 0.017, enamel, 'iron');
    box(parent, x, 1.241, z, 0.113, 0.158, 0.095, green, 'iron');
    rod(parent, [x, 1.241, z - 0.059], [x, 1.241, z + 0.059], 0.041, nickel, 'metal');
    for (const y of [0.44, 1.644, 3.257]) rod(parent, [x, y, z], [x, y + 0.049, z], 0.026, ink, 'iron');
  }
}
