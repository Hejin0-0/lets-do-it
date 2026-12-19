import { box, group, orb, pipe, rod } from './kit.js';

export function body(parent, use) {
  const root = group(parent);
  const boots = [-1, 1].map((side) => {
    const boot = group(root, side * 0.137, 0, 0.08);
    const leather = 0x49372b, sole = 0x1b1a16;
    orb(boot, 0, 0.075, -0.082, 0.077, 0.062, 0.167, leather, 'cloth');
    orb(boot, 0, 0.042, -0.094, 0.084, 0.036, 0.174, sole, 'rubber');
    box(boot, 0, 0.031, 0.003, 0.119, 0.049, 0.124, sole, 'rubber');
    rod(boot, [0, 0.07, 0], [0, 0.239, 0.01], 0.083, leather, 'cloth');
    rod(boot, [0, 0.214, 0.01], [0, 0.635, 0.08], 0.092, 0x35403f, 'cloth');
    orb(boot, 0, 0.246, 0.012, 0.098, 0.044, 0.096, 0x293333, 'cloth');
    for (let i = 0; i < 5; i++) {
      const y = 0.127 + i * 0.017, z = -0.137 + i * 0.014;
      pipe(boot, [[-0.04, y - 0.013, z], [0, y + 0.006, z - 0.009], [0.04, y, z]], 0.004, 0xae9463, 'cloth', 6);
    }
    return boot;
  });
  use({ root, id: 'boots', kind: 'body', mobile: true });
  return (p, yaw, stride, pace) => {
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = yaw;
    boots.forEach((boot, i) => {
      const swing = stride + i * Math.PI;
      boot.position.z = 0.075 + Math.sin(swing) * 0.238 * pace;
      boot.position.y = Math.max(0, Math.cos(swing)) * pace * 0.093;
      boot.rotation.set(Math.cos(swing) * pace * 0.19, i ? -0.09 : 0.09, 0);
    });
  };
}
