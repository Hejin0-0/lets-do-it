import * as T from 'three';
import { box, group, orb, pipe, rod } from './kit.js';

function leg(parent, side) {
  const color = 0x45504c;
  const shin = group(parent), thigh = group(parent);
  rod(shin, [0, 0, 0], [0, 1, 0], 0.091, color, 'cloth', 18);
  rod(thigh, [0, 0, 0], [0, 1, 0], 0.11, color, 'cloth', 18);
  orb(thigh, 0, 0.012, 0, 0.112, 0.218, 0.112, color, 'cloth');
  for (const [limb, t] of [[shin, 0.16], [shin, 0.76], [thigh, 0.25], [thigh, 0.87]]) {
    const r = limb === shin ? 0.098 : 0.115;
    orb(limb, 0, t, 0, r, 0.085, r, 0x3f4946, 'cloth').rotation.x = side * 0.15;
  }
  box(thigh, side * 0.078, 0.50, -0.051, 0.076, 0.33, 0.055, 0x343f3c, 'cloth');
  const hip = new T.Vector3(side * 0.128, 0.93, 0.295);
  const knee = new T.Vector3(), ankle = new T.Vector3(), axis = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function pose(limb, start, end) {
    limb.position.copy(start);
    limb.scale.y = axis.subVectors(end, start).length();
    limb.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  return (boot) => {
    ankle.set(0, 0.198, 0.01).applyQuaternion(boot.quaternion).add(boot.position);
    const length = hip.distanceTo(ankle);
    const bend = Math.sqrt(Math.max(0, 0.396 ** 2 - length ** 2 * 0.25));
    knee.lerpVectors(ankle, hip, 0.5);
    axis.set(0, hip.z - ankle.z, ankle.y - hip.y).normalize();
    knee.addScaledVector(axis, bend);
    pose(shin, ankle, knee);
    pose(thigh, knee, hip);
  };
}

function glove(parent, use) {
  const arm = group(parent);
  const leather = 0x513a2d, dark = 0x261f1a, sleeve = 0x344548;
  const wrist = group(arm);
  rod(wrist, [0.042, -0.046, 0.041], [0.32, -0.45, 0.42], 0.074, sleeve, 'cloth', 24);
  for (let i = 0; i < 8; i++) {
    const t = i * 0.007;
    const cuff = orb(wrist, 0.054 + t * 0.67, -0.072 - t, 0.058 + t * 0.88, 0.079, 0.016, 0.074, i % 2 ? dark : 0x40382a, 'cloth');
    cuff.rotation.set(-0.75, 0, 0.5);
  }
  orb(wrist, 0.028, -0.02, 0.031, 0.062, 0.07, 0.049, leather, 'cloth').rotation.z = 0.52;
  const hand = group(wrist);
  for (let i = 0; i < 4; i++) {
    const x = -0.047 + i * 0.025;
    const h = 0.043 - 0.005 * Math.abs(i - 1);
    pipe(hand, [[x + 0.024, -0.014, 0.051], [x, h - 0.01, 0.043], [x - 0.009, h, 0.007],
      [x - 0.008, h - 0.024, -0.019], [x - 0.004, -0.009, -0.009]], 0.014, leather, 'cloth', 12);
    orb(hand, x, h - 0.011, 0.041, 0.013, 0.018, 0.014, 0x70503a, 'cloth');
    pipe(hand, [[x + 0.008, h - 0.029, 0.061], [x - 0.01, h - 0.007, 0.055],
      [x - 0.016, h + 0.012, 0.022]], 0.0015, 0x89745a, 'cloth', 4);
  }
  pipe(hand, [[-0.004, -0.042, 0.041], [-0.043, -0.019, 0.058], [-0.065, 0.014, 0.047],
    [-0.05, 0.018, 0.024]], 0.017, leather, 'cloth', 12);
  use({ root: arm, id: 'glove', kind: 'body', mobile: true });
  const parts = [];
  arm.traverse(node => { if (node.isMesh) parts.push(node); });
  const offset = new T.Vector3();
  return (held, camera) => {
    for (const part of parts) part.visible = !!held;
    if (!held) return;
    const lamp = held.grip === 'lantern';
    arm.quaternion.copy(camera.quaternion);
    const r = held.radius;
    if (lamp) {
      arm.position.copy(held.root.position).add(offset.set(0, 0.629, 0));
    } else {
      if (held.grip === 'duck') offset.set(0.13, 0.064, 0.113);
      else offset.set(0.72 * r, -0.084 * r, 0.737 * r);
      arm.position.copy(held.root.position).add(offset.applyQuaternion(camera.quaternion));
      arm.position.y += held.rise;
    }
    wrist.rotation.set(lamp ? 0.02 : -0.47, lamp ? 0.12 : 0.28, lamp ? 0.18 : -0.22);
  };
}

export function body(parent, use) {
  const grip = glove(parent, use);
  const root = group(parent);
  orb(root, 0, 0.963, 0.295, 0.251, 0.198, 0.163, 0x323d3a, 'cloth');
  orb(root, 0, 1.118, 0.316, 0.268, 0.236, 0.174, 0x614e38, 'cloth');
  pipe(root, [[-0.24, 1, 0.22], [0, 1, 0.152], [0.24, 1, 0.22]], 0.016, 0x302923, 'cloth');
  const boots = [-1, 1].map((side) => {
    const boot = group(root, side * 0.137, 0, 0.08);
    const leather = 0x49372b, sole = 0x1b1a16;
    orb(boot, 0, 0.075, -0.082, 0.077, 0.062, 0.167, leather, 'cloth');
    orb(boot, 0, 0.042, -0.094, 0.084, 0.036, 0.174, sole, 'rubber');
    box(boot, 0, 0.031, 0.003, 0.119, 0.049, 0.124, sole, 'rubber');
    rod(boot, [0, 0.07, 0], [0, 0.239, 0.01], 0.083, leather, 'cloth');
    orb(boot, 0, 0.246, 0.012, 0.098, 0.044, 0.096, 0x293333, 'cloth');
    for (let i = 0; i < 5; i++) {
      const y = 0.127 + i * 0.017, z = -0.137 + i * 0.014;
      pipe(boot, [[-0.04, y - 0.013, z], [0, y + 0.006, z - 0.009], [0.04, y, z]], 0.004, 0xae9463, 'cloth', 6);
    }
    return { boot, bend: leg(root, side) };
  });
  use({ root, id: 'boots', kind: 'body', mobile: true });
  return (p, yaw, stride, pace, held, camera) => {
    grip(held, camera);
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = yaw;
    boots.forEach(({ boot, bend }, i) => {
      const swing = stride + i * Math.PI;
      boot.position.z = 0.028 + Math.sin(swing) * 0.184 * pace;
      boot.position.y = Math.max(0, Math.cos(swing)) * pace * 0.093;
      boot.rotation.set(Math.cos(swing) * pace * 0.19, i ? -0.09 : 0.09, 0);
      bend(boot);
    });
  };
}
