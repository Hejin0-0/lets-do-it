import * as T from 'three';
import { floorAt } from './walk.js';

function leg(batch, material) {
  const group = new T.Group();
  function part(shape, color, x, y, z) {
    const m = new T.Mesh(shape, new T.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    group.add(m);
    return m;
  }
  const hide = 0x8b5d43,
    rubber = 0x211e1b;
  function oval(color, y, z, w, h, d) {
    const m = part(new T.SphereGeometry(1, 18, 12), color, 0, y, z);
    m.scale.set(w, h, d);
  }
  oval(rubber, 0.032, -0.067, 0.073, 0.032, 0.158);
  oval(0x816551, 0.049, -0.067, 0.072, 0.022, 0.156);
  oval(hide, 0.073, -0.063, 0.069, 0.055, 0.151);
  oval(0x664531, 0.072, -0.145, 0.068, 0.049, 0.074);
  oval(hide, 0.118, -0.015, 0.066, 0.098, 0.094);
  for (let i = 0; i < 5; i++) {
    const y = 0.128 + i * 0.011,
      z = -0.117 + i * 0.011;
    for (const s of [-1, 1]) {
      part(new T.SphereGeometry(0.007, 8, 6), 0xa2875f, s * 0.039, y, z);
      const lace = part(new T.CylinderGeometry(0.003, 0.003, 0.079, 6), 0xb49769, 0, y + 0.005, z + 0.004);
      lace.rotation.set(0.79, 0, Math.PI / 2 + s * 0.2);
    }
  }
  const profile = [
    [0.061, 0.158],
    [0.071, 0.189],
    [0.088, 0.2],
    [0.085, 0.226],
    [0.069, 0.245],
    [0.08, 0.295],
    [0.073, 0.33],
    [0.082, 0.45],
    [0.089, 0.53],
    [0.096, 0.64],
    [0.115, 0.88],
    [0.132, 1.13],
  ];
  const g = new T.LatheGeometry(
    profile.map((pair) => new T.Vector2(...pair)),
    24,
  );
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const h = a.getY(i);
    a.setZ(i, a.getZ(i) + 0.033 + 0.18 * h + 0.31 * Math.max(0, h - 0.53) + 0.009 * Math.sin(i * 2.31));
  }
  g.computeVertexNormals();
  part(g, 0x626764, 0, 0, 0);
  return new T.Mesh(batch(group), material);
}

export function walker(scene, batch, material) {
  const left = leg(batch, material),
    right = left.clone();
  scene.add(left, right);
  let stride = 0;
  return (camera, phase, speed, dt) => {
    stride += (speed - stride) * (1 - Math.exp(-18 * dt));
    const angle = camera.rotation.y;
    for (const [foot, s] of [
      [left, -1],
      [right, 1],
    ]) {
      const swing = s * Math.sin(phase);
      const x = s * 0.132,
        z = 0.148 + stride * 0.19 * swing;
      const px = camera.position.x + x * Math.cos(angle) + z * Math.sin(angle);
      const pz = camera.position.z + z * Math.cos(angle) - x * Math.sin(angle);
      foot.position.set(px, floorAt({ x: px, z: pz }) + 0.094 * stride * Math.max(0, -s * Math.cos(phase)), pz);
      foot.rotation.set(-0.07 * stride * swing, angle - s * 0.07, 0, 'YXZ');
    }
  };
}
