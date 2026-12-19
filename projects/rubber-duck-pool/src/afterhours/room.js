import { decal } from './paint.js';
import { passage } from './layout.js';
import { wing } from './wing.js';
import { windows } from './windows.js';
import { fittings } from './fittings.js';
import { remnants } from './remnants.js';
import * as T from 'three';
import { stairs, shallow, deep, waterline } from './walk.js';

const ivory = 0xc9bb9e,
  enamel = 0x71aea6,
  steel = 0x61483b,
  plaster = 0xb5a487;
export function hall() {
  const room = new T.Group();
  function mesh(g, color, kind, x, y, z) {
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color }));
    m.name = kind;
    m.position.set(x, y, z);
    room.add(m);
    return m;
  }
  function box(x, y, z, w, h, d, color = ivory, kind = 'stone') {
    return mesh(new T.BoxGeometry(w, h, d), color, kind, x, y, z);
  }
  function bar(a, b, r, color = steel) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b);
    const m = mesh(new T.CylinderGeometry(r, r, from.distanceTo(to), 10), color, 'metal', ...from.clone().lerp(to, 0.5));
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.sub(from).normalize());
  }
  function print(key, x, y, z, w, h, rotation = 0, kind = 'sign') {
    mesh(decal(key, w, h), 0xffffff, kind, x, y, z).rotation.y = rotation;
  }
  const kit = { box, mesh, bar, print };
  box(0, 5.35, 15.18, 20, 10.7, 0.36, plaster, 'wall');
  box(0, 1, 14.97, 20, 2, 0.1, enamel, 'tile');
  box(0, 6.7, -15.18, 20, 8, 0.36, plaster, 'wall');
  for (const s of [-1, 1]) {
    box(8 * s, -0.16, 0, 4, 0.32, 30, ivory, 'deck');
    box(0, -0.16, 13 * s, 12, 0.32, 4, ivory, 'deck');
    box(6.12 * s, -1.42, 0, 0.24, 2.2, 22, enamel, 'pool');
    box(0, -1.42, 11.12 * s, 12, 2.2, 0.24, enamel, 'pool');
    const jamb = (s * (10 + passage)) / 2;
    box(jamb, 1.35, -15.18, 10 - passage, 2.7, 0.36, plaster, 'wall');
    box(jamb, 1, -14.97, 10 - passage, 2, 0.1, enamel, 'tile');
    box(s * 10.16, 0.57, 0, 0.32, 1.14, 30, enamel, 'tile');
  }
  box(0, deep - 0.1, -8.5, 12, 0.2, 5, enamel, 'pool');
  box(0, shallow - 0.1, 7.5, 12, 0.2, 7, enamel, 'pool');
  const slope = mesh(
    new T.PlaneGeometry(12, Math.hypot(10, shallow - deep)),
    enamel,
    'pool',
    0,
    (shallow + deep) / 2,
    -1,
  );
  slope.rotation.x = -Math.PI / 2 - Math.atan((shallow - deep) / 10);
  for (let i = 1; i < stairs.count; i++) {
    const height = -shallow - i * stairs.rise;
    box(
      0,
      shallow + height / 2,
      11 - (i - 0.5) * stairs.tread,
      stairs.halfWidth * 2,
      height,
      stairs.tread,
      ivory,
      'tile',
    );
  }
  box(0, waterline, -7.45, 12, 0.01, 7.1, 0x315858, 'water');
  box(10.2, 4, 0, 0.4, 8, 30, plaster, 'wall');
  box(9.97, 1, 0, 0.1, 2, 30, enamel, 'tile');
  for (let z = -12.5; z < 15; z += 5) {
    box(-10, 7.15, z, 0.48, 1.3, 5, plaster);
    for (let j = -3; j <= 3; j++) {
      const dz = j * 0.54;
      const h = 3.2 + Math.sqrt(2.16 ** 2 - dz ** 2);
      box(-9.98, 1.14 + h / 2, z + dz, 0.065, h, 0.045, steel, 'metal');
    }
    for (let y = 1.8; y < 4.4; y += 0.65) box(-9.98, y, z, 0.06, 0.045, 4.4, steel, 'metal');
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 20,
        b = ((i + 1) * Math.PI) / 20;
      const point = (t) => [-10, 4.34 + 2.16 * Math.sin(t), z + 2.16 * Math.cos(t)];
      bar(point(a), point(b), 0.13, ivory);
      if (i % 2 === 0) bar([-10, 4.34, z], point(a), 0.032);
    }
  }
  for (let z = -15; z <= 15; z += 5) {
    for (const s of [-1, 1]) box(s * 9.95, 3.85, z, 0.7, 7.7, 0.68, ivory);
    for (let j = 0; j < 24; j++) {
      const a = ((j + 0.5) * Math.PI) / 24,
        dx = (10 * Math.sin(a) * Math.PI) / 24,
        dy = (3 * Math.cos(a) * Math.PI) / 24;
      const x = -10 * Math.cos(a),
        y = 7 + 3 * Math.sin(a),
        angle = Math.atan2(dy, dx);
      box(x, y, z, Math.hypot(dx, dy) + 0.08, 0.37, 0.23, steel, 'metal').rotation.z = angle;
      if (z === 15 || (j >= 11 && j <= 12) || (z === 0 && (j === 7 || j === 8)) || (z === -10 && j === 10)) continue;
      box(x, y + 0.26, z + 2.5, Math.hypot(dx, dy) + 0.09, 0.14, 5, 0x93795d, 'roof').rotation.z = angle;
    }
  }
  windows({ box, mesh, bar });
  fittings(kit);
  wing(kit);
  room.add(remnants());
  return room;
}
