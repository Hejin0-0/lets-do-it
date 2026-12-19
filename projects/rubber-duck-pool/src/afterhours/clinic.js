import * as T from 'three';

const rust = 0x665247,
  wornMetal = 0x87918a,
  darkMetal = 0x343d3c,
  cream = 0xc1baaa,
  fadedBlue = 0x597c79,
  darkBlue = 0x405e5d,
  paper = 0xb6ad96;

export function clinic({ mesh, box, bar, print }) {
  function cylinder(x, y, z, top, bottom, height, color, kind = 'prop', segments = 12) {
    return mesh(new T.CylinderGeometry(top, bottom, height, segments), color, kind, x, y, z);
  }
  function ring(x, y, z, radius, tube, color, rotationY = 0) {
    const m = mesh(new T.TorusGeometry(radius, tube, 6, 28), color, 'metal', x, y, z);
    m.rotation.y = rotationY;
    return m;
  }
  function cushion(x, y, z, w, h, d, color) {
    const g = new T.SphereGeometry(1, 20, 12);
    const p = g.attributes.position;
    const soften = (v) => Math.sign(v) * Math.abs(v) ** 0.58;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i),
        pz = p.getZ(i);
      const wrinkle = 1 + 0.025 * Math.sin(pz * 10 + px * 4) * Math.cos(px * 9);
      p.setXYZ(i, soften(px) * w * 0.5 * wrinkle, soften(py) * h * 0.5, soften(pz) * d * 0.5 * wrinkle);
    }
    g.computeVertexNormals();
    return mesh(g, color, 'prop', x, y, z);
  }
  function bottle(x, y, z, color, size = 1) {
    cylinder(x, y + 0.09 * size, z, 0.055 * size, 0.065 * size, 0.18 * size, color);
    cylinder(x, y + 0.197 * size, z, 0.025 * size, 0.041 * size, 0.038 * size, color);
    cylinder(x, y + 0.222 * size, z, 0.028 * size, 0.028 * size, 0.018 * size, cream);
    cylinder(x, y + 0.09 * size, z, 0.066 * size, 0.066 * size, 0.065 * size, paper);
  }
  function caster(x, z, y = 0.075) {
    const wheel = cylinder(x, y, z, 0.075, 0.075, 0.052, darkMetal, 'prop', 12);
    wheel.rotation.z = Math.PI / 2;
    bar([x, y + 0.03, z], [x, y + 0.13, z], 0.015, rust);
  }

  function cabinets() {
    box(-4.32, 0.55, -23.85, 0.9, 1.04, 3.65, 0x677e77, 'prop');
    box(-4.29, 1.1, -23.85, 1.0, 0.09, 3.78, cream, 'prop');
    box(-4.72, 1.22, -23.85, 0.12, 0.2, 3.78, cream, 'prop');
    for (let i = 0; i < 4; i++) {
      const z = -25.22 + i * 0.91;
      box(-3.851, 0.55, z, 0.042, 0.88, 0.82, 0x7a8e83, 'prop');
      box(-3.823, 0.55, z, 0.012, 0.74, 0.68, 0x6c8078, 'prop');
      bar([-3.8, 0.57, z - 0.28], [-3.8, 0.77, z - 0.28], 0.016, wornMetal);
      for (const h of [0.24, 0.85])
        cylinder(-3.792, h, z + 0.35, 0.018, 0.018, 0.04, rust, 'metal', 8).rotation.z = Math.PI / 2;
    }
    box(-3.79, 0.6, -22.54, 0.025, 0.36, 0.36, paper, 'prop');
    box(-3.773, 0.6, -22.54, 0.012, 0.25, 0.08, 0x86463c, 'prop');
    box(-3.772, 0.6, -22.54, 0.012, 0.08, 0.25, 0x86463c, 'prop');

    box(-4.69, 2.19, -24.05, 0.13, 1.45, 2.5, 0x364842, 'wood');
    for (const z of [-25.31, -22.79]) box(-4.45, 2.19, z, 0.52, 1.48, 0.075, 0x6f7970, 'wood');
    for (const y of [1.47, 1.93, 2.38, 2.91]) box(-4.44, y, -24.05, 0.52, 0.065, 2.57, 0x788179, 'wood');
    for (const z of [-25.31, -24.05, -22.79]) bar([-4.16, 1.46, z], [-4.16, 2.93, z], 0.022, rust);
    for (const y of [1.48, 2.91]) bar([-4.16, y, -25.32], [-4.16, y, -22.78], 0.022, rust);
    for (const [x, y, z, color, size] of [
      [-4.4, 1.98, -24.99, 0x5e7466, 1],
      [-4.38, 1.98, -24.75, 0x786a4e, 0.8],
      [-4.4, 1.98, -24.38, 0x8a9184, 1.1],
      [-4.38, 2.42, -23.66, 0x627768, 1.15],
      [-4.38, 2.42, -23.4, 0x7c725b, 0.75],
      [-4.4, 1.51, -23.04, 0x6e7e70, 1],
    ])
      bottle(x, y, z, color, size);
    for (const [y, z, w] of [
      [2.02, -23.52, 0.26],
      [2.45, -24.6, 0.24],
      [1.52, -24.05, 0.37],
    ]) {
      box(-4.38, y + 0.08, z, 0.25, 0.16, w, paper, 'prop');
      box(-4.245, y + 0.08, z, 0.015, 0.08, w * 0.5, 0x806e59, 'prop');
    }
    box(-4.15, 1.17, -25.15, 0.47, 0.08, 0.64, 0x495f5d, 'prop');
    box(-4.15, 1.22, -25.15, 0.32, 0.025, 0.48, 0x7f928b, 'prop');
    bar([-4.65, 1.16, -25.48], [-4.65, 1.48, -25.48], 0.025, wornMetal);
    bar([-4.65, 1.48, -25.48], [-4.36, 1.48, -25.48], 0.025, wornMetal);
    for (const [x, z, c] of [
      [-4.16, -23.1, 0x667c71],
      [-4.4, -23.25, 0x796b55],
      [-4.02, -23.35, 0x89938a],
    ])
      bottle(x, 1.15, z, c, 0.85);
  }

  function screens() {
    for (let panel = 0; panel < 3; panel++) {
      const x0 = 1.85 + panel * 0.9;
      const z0 = -27.72 - (panel % 2) * 0.13;
      const z1 = -27.72 - ((panel + 1) % 2) * 0.13;
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        const z = z0 + (z1 - z0) * t + 0.015 * Math.sin((i + 0.5) * Math.PI);
        const cloth = box(x0 + t * 0.9, 1.36, z, 0.076, 1.72, 0.035, i % 4 < 2 ? 0x9aa69a : 0x748d83, 'prop');
        cloth.rotation.y = -Math.atan2(z1 - z0, 0.9);
      }
      for (const [x, z] of [
        [x0, z0],
        [x0 + 0.9, z1],
      ]) {
        bar([x, 0.12, z], [x, 2.36, z], 0.024, rust);
        bar([x, 0.12, z - 0.12], [x, 0.12, z + 0.12], 0.022, rust);
        caster(x, z - 0.12);
      }
      for (const y of [0.48, 2.27]) bar([x0, y, z0], [x0 + 0.9, y, z1], 0.022, rust);
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        ring(x0 + 0.9 * t, 2.24, z0 + (z1 - z0) * t, 0.036, 0.007, wornMetal);
      }
    }
  }

  function bed() {
    const bx = 3.45,
      near = -24.18,
      far = -26.9;
    for (const x of [2.72, 4.18]) {
      for (const z of [near, far]) {
        bar([x, 0.1, z], [x, 1.25, z], 0.038, rust);
        caster(x, z);
        cylinder(x, 1.27, z, 0.055, 0.055, 0.055, wornMetal, 'metal');
      }
      for (const y of [0.42, 0.71]) bar([x, y, near], [x, y, far], 0.032, rust);
    }
    for (const z of [near, far]) {
      for (const y of [0.49, 1.18]) bar([2.72, y, z], [4.18, y, z], 0.037, rust);
      for (let i = 1; i < 6; i++) bar([2.72 + (i * 1.46) / 6, 0.5, z], [2.72 + (i * 1.46) / 6, 1.18, z], 0.022, rust);
    }
    box(bx, 0.62, -25.54, 1.43, 0.16, 2.61, 0x505c56, 'prop');
    cushion(bx, 0.77, -25.54, 1.36, 0.27, 2.5, cream);
    cushion(bx, 0.98, -26.56, 0.96, 0.16, 0.48, 0xb0aea1);
    const blanket = new T.BoxGeometry(1.53, 0.085, 1.95, 24, 1, 32);
    const bp = blanket.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i),
        z = bp.getZ(i);
      const u = x / 0.765,
        v = z / 0.975;
      const edge = Math.max(0, (Math.abs(u) - 0.76) / 0.24);
      const drape = 0.22 * edge * edge;
      const folds = 0.038 * Math.sin(8 * u + 3 * v) + 0.026 * Math.sin(14 * v - 4 * u);
      bp.setY(i, bp.getY(i) + folds - drape + 0.06 * Math.exp(-(((v + 0.43 - 0.08 * Math.sin(u * 4)) / 0.16) ** 2)));
    }
    blanket.computeVertexNormals();
    mesh(blanket, fadedBlue, 'prop', bx, 0.96, -25.25);
    box(bx, 0.975, -26.2, 1.34, 0.055, 0.18, darkBlue, 'prop');
    for (const z of [-24.75, -25.22, -25.69]) bar([2.75, 0.83, z], [4.14, 0.83, z - 0.04], 0.008, 0x6b8984);
  }

  function trolley() {
    const tx = 2.38,
      tz = -22.65;
    for (const x of [tx - 0.46, tx + 0.46]) {
      for (const z of [tz - 0.3, tz + 0.3]) {
        bar([x, 0.1, z], [x, 1.14, z], 0.025, rust);
        caster(x, z);
      }
      for (const y of [0.34, 0.96, 1.14]) bar([x, y, tz - 0.3], [x, y, tz + 0.3], 0.021, rust);
    }
    for (const z of [tz - 0.3, tz + 0.3])
      for (const y of [0.34, 0.96, 1.14]) bar([tx - 0.46, y, z], [tx + 0.46, y, z], 0.021, rust);
    for (const y of [0.35, 0.97]) {
      box(tx, y, tz, 0.91, 0.055, 0.58, 0x65837a, 'prop');
      box(tx, y + 0.04, tz - 0.28, 0.91, 0.08, 0.025, wornMetal, 'metal');
      box(tx, y + 0.04, tz + 0.28, 0.91, 0.08, 0.025, wornMetal, 'metal');
    }
    for (let i = 0; i < 3; i++) {
      cylinder(2.68, 1.015 + i * 0.045, -22.68, 0.16 - i * 0.01, 0.14 - i * 0.01, 0.035, 0x8d9d91, 'prop', 18);
      cylinder(2.68, 1.035 + i * 0.045, -22.68, 0.14 - i * 0.01, 0.14 - i * 0.01, 0.008, darkMetal, 'prop', 18);
    }
    bottle(2.61, 0.39, -22.66, 0x687b69, 0.8);
    box(2.29, 0.47, -22.63, 0.27, 0.16, 0.3, 0x887d6a, 'prop');
    cylinder(2.03, 1.08, -22.65, 0.15, 0.16, 0.12, rust, 'metal', 18);
    cylinder(2.03, 1.39, -22.65, 0.11, 0.13, 0.51, 0xffd57b, 'lamp', 18);
    cylinder(2.03, 1.67, -22.65, 0.15, 0.13, 0.06, rust, 'metal', 18);
    cylinder(2.03, 1.71, -22.65, 0.09, 0.14, 0.045, wornMetal, 'metal', 18);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      bar(
        [2.03 + 0.125 * Math.cos(a), 1.12, -22.65 + 0.125 * Math.sin(a)],
        [2.03 + 0.11 * Math.cos(a), 1.65, -22.65 + 0.11 * Math.sin(a)],
        0.009,
        rust,
      );
    }
    ring(2.03, 1.74, -22.65, 0.11, 0.012, rust);
  }

  function wallFan() {
    print('eyes', 4.76, 2.25, -27.65, 0.68, 0.98, -Math.PI / 2);
    const fx = 4.59,
      fy = 3.1,
      fz = -26.45;
    cylinder(4.7, fy, fz, 0.13, 0.13, 0.22, darkMetal, 'prop').rotation.z = Math.PI / 2;
    for (const radius of [0.14, 0.27, 0.39]) ring(fx, fy, fz, radius, 0.012, rust, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      bar([fx, fy, fz], [fx, fy + 0.39 * Math.cos(a), fz + 0.39 * Math.sin(a)], 0.008, wornMetal);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const blade = mesh(
        new T.SphereGeometry(1, 12, 8),
        0x607f7c,
        'prop',
        fx + 0.025,
        fy + 0.18 * Math.cos(a),
        fz + 0.18 * Math.sin(a),
      );
      blade.scale.set(0.022, 0.2, 0.09);
      blade.rotation.x = a - 0.42;
    }
    cylinder(fx - 0.015, fy, fz, 0.075, 0.075, 0.08, cream, 'prop').rotation.z = Math.PI / 2;
  }

  function debris() {
    let state = 73821;
    function random() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    for (let i = 0; i < 78; i++) {
      const x = -3.6 + random() * 7.4,
        z = -28.4 + random() * 7.8;
      const size = 0.025 + random() * 0.085;
      const thickness = 0.009 + random() * 0.02;
      const chip = mesh(new T.IcosahedronGeometry(1, 0), i % 3 ? 0x696a5b : 0x888375, 'prop', x, thickness, z);
      chip.scale.set(size, thickness, size * (0.45 + random()));
      chip.rotation.y = random() * Math.PI;
    }
    for (const [x, z, angle] of [
      [-1.5, -23.4, 0.3],
      [-2.4, -26.4, -0.35],
      [0.8, -27.7, 0.9],
      [-3.4, -21.5, 0.25],
      [1.8, -24.3, -0.8],
    ]) {
      const sheet = box(x, 0.015, z, 0.27, 0.008, 0.37, paper, 'prop');
      sheet.rotation.y = angle;
    }
  }

  cabinets();
  screens();
  bed();
  trolley();
  wallFan();
  debris();
}
