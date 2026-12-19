import * as T from 'three';
import { leisure, level as water } from './layout.js';

export function toys({ mesh, box, bar }) {
  const yellow = 0xffd724;
  const steel = 0xc7d1c7;

  function ellipsoid(color, x, y, z, sx, sy, sz) {
    const m = mesh(new T.SphereGeometry(1, 16, 12), color, 'float', x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  }

  function ball(x, z, radius, colors, turn) {
    const y = water + radius * 0.68;
    for (let i = 0; i < colors.length; i++) {
      const panel = new T.SphereGeometry(radius, 6, 14, (i * 2 * Math.PI) / colors.length, (2 * Math.PI) / colors.length);
      const m = mesh(panel, colors[i], 'float', x, y, z);
      m.rotation.set(0.27, turn, 0.3);
    }
  }

  function ring(x, z, radius, tube, colors, turn) {
    const arc = (2 * Math.PI) / colors.length;
    for (let i = 0; i < colors.length; i++) {
      const g = new T.TorusGeometry(radius, tube, 10, 14, arc);
      g.rotateZ(i * arc + turn);
      const m = mesh(g, colors[i], 'float', x, water + tube * 0.45, z);
      m.rotation.x = Math.PI / 2;
    }
  }

  function noodle(x, z, color, turn) {
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const a = -0.82 + (i * 1.64) / 8;
      const px = 0.72 * Math.sin(a);
      const pz = 0.72 * (1 - Math.cos(a));
      points.push(new T.Vector3(px * Math.cos(turn) - pz * Math.sin(turn), 0, px * Math.sin(turn) + pz * Math.cos(turn)));
    }
    const y = water + 0.06;
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 28, 0.075, 8, false), color, 'float', x, y, z);
    for (const p of [points[0], points[points.length - 1]]) ellipsoid(color, x + p.x, y, z + p.z, 0.075, 0.075, 0.075);
  }

  function mattress(x, z, colors) {
    const y = water + 0.075;
    for (let i = 0; i < 5; i++) {
      const m = mesh(
        new T.CapsuleGeometry(0.105, 0.83, 4, 10),
        colors[i % colors.length],
        'float',
        x + (i - 2) * 0.205,
        y,
        z,
      );
      m.rotation.x = Math.PI / 2;
    }
    for (const dz of [-0.46, 0.46]) {
      const m = mesh(new T.CapsuleGeometry(0.085, 0.81, 4, 10), colors[0], 'float', x, y + 0.055, z + dz);
      m.rotation.z = Math.PI / 2;
    }
  }

  function duck(x, z, size, turn) {
    const c = Math.cos(turn),
      s = Math.sin(turn);
    function part(color, dx, dy, dz, sx, sy, sz) {
      const m = ellipsoid(
        color,
        x + size * (dx * c + dz * s),
        water + size * dy,
        z + size * (dz * c - dx * s),
        size * sx,
        size * sy,
        size * sz,
      );
      m.rotation.y = turn;
      return m;
    }
    part(0xffd62a, 0, 0.17, -0.025, 0.29, 0.22, 0.36);
    part(0xffdf40, 0, 0.4, 0.17, 0.18, 0.19, 0.18);
    part(0xffcc20, 0, 0.26, -0.3, 0.18, 0.12, 0.13);
    for (const side of [-1, 1]) {
      part(0xf7c51b, side * 0.245, 0.2, -0.07, 0.075, 0.12, 0.19);
      part(0x22201b, side * 0.085, 0.46, 0.308, 0.023, 0.027, 0.016);
      part(0xffffff, side * 0.078, 0.47, 0.32, 0.007, 0.008, 0.006);
    }
    part(0xf58a1b, 0, 0.365, 0.35, 0.13, 0.045, 0.105);
  }

  ball(0.7, -39.2, 0.47, [0xffeed0, 0xec553a, 0xffd43f, 0x57b7d7, 0xffeed0, 0xf38836], 0.2);
  ball(-4.8, -41.3, 0.37, [0x1daec5, 0xffdc38, 0xea6452, 0xffffff, 0x368cc4, 0xffdb3c], 1.1);
  ball(3.65, -45.6, 0.34, [0xffdc37, 0x15b8ab, 0xe95641, 0xfff5dc, 0x3aa6d9, 0xffd43a], 0.7);
  ball(-1.7, -49.4, 0.3, [0xfff4d9, 0xff6963, 0x29b6bd, 0xffcf2c, 0xfff4d9, 0x398dce], 1.6);
  ball(4.5, -55.1, 0.3, [0xffe23e, 0x25bbaa, 0xf26b51, 0xfff5df, 0x409dd0, 0xffd33d], 0.4);

  ring(-2.2, -39.5, 0.52, 0.16, [0x33b7d0, 0x88d9e2, 0xf38f81, 0x88d9e2], 0.3);
  ring(-4.6, -44.1, 0.5, 0.15, [0xf08655, 0xf2c6a3, 0xe55c4c, 0xf2c6a3], 0.6);
  ring(1.4, -46.8, 0.47, 0.15, [0x3ac9b7, 0xffd34c, 0xf26d64, 0xffe8b1], 0.1);
  ring(3.0, -52.8, 0.48, 0.14, [0xf17f83, 0xffdda3, 0xf17f83, 0xffdda3], 0.7);
  ring(-3.7, -55.1, 0.43, 0.13, [0x45b9ca, 0xe7f4ea, 0x45b9ca, 0xe7f4ea], 0.4);

  noodle(-3.55, -41.4, 0xf67750, 0.4);
  noodle(1.7, -42.4, 0xffd52c, -0.5);
  noodle(-0.2, -46.2, 0x61cbd2, 1.3);
  noodle(-2.5, -52.4, 0xff9a63, -0.7);
  mattress(3.75, -41.5, [0xf59378, 0xf9d891]);
  mattress(-4.2, -50.6, [0x68c8ce, 0xf4e6bf]);

  duck(-0.95, -41.0, 1.0, -0.25);
  duck(-4.05, -47.2, 0.86, 0.45);
  duck(4.8, -48.7, 0.82, -0.5);
  duck(0.2, -53.0, 0.82, 0.2);
  duck(-1.6, -56.5, 0.7, -0.3);

  const points = [];
  const cx = leisure.slideX;
  const turns = 1.125;
  for (let i = 0; i <= 126; i++) {
    const t = i / 126;
    const a = Math.PI / 2 + t * turns * 2 * Math.PI;
    points.push(new T.Vector3(cx + 1.55 * Math.cos(a), 4.5 - 3.58 * t, -52 + 1.55 * Math.sin(a)));
  }
  const end = points[points.length - 1];
  const tail = new T.CatmullRomCurve3([
    points[points.length - 3],
    end,
    new T.Vector3(cx - 1.55, 0.64, -51.08),
    new T.Vector3(cx - 2.25, 0.32, -50.8),
    new T.Vector3(cx - 2.7, 0.17, -50.38),
    new T.Vector3(cx - 2.85, 0.12, -50.08),
  ]);
  for (let i = 1; i <= 28; i++) points.push(tail.getPoint(0.2 + (0.8 * i) / 28));

  const sections = 12;
  const positions = [],
    indices = [],
    left = [],
    right = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const tangent = points[Math.min(i + 1, points.length - 1)]
      .clone()
      .sub(points[Math.max(i - 1, 0)])
      .setY(0)
      .normalize();
    const across = new T.Vector3(-tangent.z, 0, tangent.x);
    for (let j = 0; j <= sections; j++) {
      const u = (2 * j) / sections - 1;
      const q = p.clone().addScaledVector(across, u * 0.49);
      q.y += 0.39 * Math.pow(Math.abs(u), 2.6);
      positions.push(q.x, q.y, q.z);
      if (j === 0) left.push(q);
      if (j === sections) right.push(q);
      if (i && j) {
        const a = (i - 1) * (sections + 1) + j - 1;
        const b = i * (sections + 1) + j - 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const chute = new T.BufferGeometry();
  chute.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  chute.setIndex(indices);
  chute.computeVertexNormals();
  mesh(chute, yellow, 'prop', 0, 0, 0);
  for (const edge of [left, right]) {
    const path = new T.CatmullRomCurve3(edge);
    mesh(new T.TubeGeometry(path, 180, 0.055, 8, false), 0xffdb32, 'prop', 0, 0, 0);
  }

  for (const i of [10, 30, 50, 70, 90, 110]) {
    const p = points[i];
    const radial = new T.Vector3(p.x - cx, 0, p.z + 52).normalize();
    const foot = p.clone().addScaledVector(radial, 0.65);
    if (foot.x < leisure.pool.half + 0.1) continue;
    bar([foot.x, 0.04, foot.z], [foot.x, p.y - 0.08, foot.z], 0.075, steel);
    bar([foot.x, p.y - 0.08, foot.z], [p.x, p.y - 0.08, p.z], 0.055, steel);
    const base = mesh(new T.CylinderGeometry(0.18, 0.18, 0.06, 12), steel, 'metal', foot.x, 0.03, foot.z);
    base.rotation.y = 0.12;
  }

  box(cx + 0.73, 4.39, -50.45, 1.48, 0.16, 1.02, 0xf2c82a, 'prop');
  for (const z of [-50.9, -50.0]) {
    bar([cx + 1.37, 0.05, z], [cx + 1.37, 4.43, z], 0.075, steel);
    bar([cx + 1.37, 4.43, z], [cx + 1.37, 5.3, z], 0.04, steel);
    bar([cx + 0.23, 5.3, z], [cx + 1.37, 5.3, z], 0.04, steel);
    bar([cx + 0.23, 4.45, z], [cx + 0.23, 5.3, z], 0.04, steel);
  }
  for (let i = 0; i < 14; i++) {
    const y = 0.28 + i * 0.3;
    bar([cx + 1.4, y, -50.9], [cx + 1.4, y, -50.0], 0.045, steel);
  }
}
