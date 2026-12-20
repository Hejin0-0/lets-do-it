import * as T from 'three';
import { box, group, orb, panel, piece, pipe, rod } from './kit.js';
import { spa, bath } from './plan.js';
import { arch, rim, vessel } from './masonry.js';
import { wall } from './building.js';

const ivory = 0xe5d6b3, onyx = 0x28403d, gold = 0xc39243, alabaster = 0xe9deca;
const quarter = Math.PI / 2;
const posts = [-72, -77, -82, -87];

function turned(root, profile, color, skin) {
  const shape = profile.map(([r, y]) => new T.Vector2(r, y));
  return piece(root, new T.LatheGeometry(shape, 36), color, skin);
}

function column(parent, use, id) {
  use({ id, root: parent, kind: 'inspect', solid: [1.32, 1.32] });
  const base = [[0, 0], [0.66, 0], [0.66, 0.19], [0.58, 0.26], [0.51, 0.29], [0.51, 0.36],
    [0.45, 0.47], [0.4, 0.56], [0.4, 0.65], [0.353, 0.83], [0.308, 3.35], [0.32, 3.41],
    [0.37, 3.5], [0.41, 3.54], [0.43, 3.81], [0.59, 4.01], [0.62, 4.14], [0, 4.14]];
  turned(parent, base, ivory, 'marble');
  for (const [y, w] of [[0.14, 0.671], [0.36, 0.52], [0.66, 0.408], [3.45, 0.374], [4.08, 0.62]]) {
    rod(parent, [0, y, 0], [0, y + 0.064, 0], w, gold, 'brass', 32);
  }
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * i / 8;
    const x = Math.cos(a), z = Math.sin(a);
    rod(parent, [x * 0.354, 0.77, z * 0.354], [x * 0.31, 3.38, z * 0.31], 0.027, 0xb7a47f, 'marble', 6);
    if (i % 2 === 0) {
      const bud = orb(parent, x * 0.445, 3.8, z * 0.445, 0.076, 0.204, 0.123, gold, 'brass');
      bud.rotation.y = -a;
      bud.rotation.z = -0.39;
    }
  }
  box(parent, 0, 4.19, 0, 1.26, 0.14, 1.26, onyx, 'marble');
  box(parent, 0, 4.303, 0, 1.39, 0.082, 1.39, gold, 'brass');
}

function medallion(parent, use, id, y, radius) {
  const plaque = group(parent, 0, y, 0);
  use({ id, root: plaque, kind: 'inspect', range: y + 0.8 });
  rod(plaque, [0, 0, 0.03], [0, 0, 0.085], radius, onyx, 'marble', 32);
  const ring = piece(plaque, new T.TorusGeometry(radius, 0.031, 7, 32), gold, 'brass');
  ring.position.z = 0.103;
  rod(plaque, [0, 0, 0.09], [0, 0, 0.164], radius * 0.15, gold, 'brass', 16);
  for (let n = 0; n < 8; n++) {
    const a = Math.PI * n / 4;
    const bloom = orb(plaque, Math.sin(a) * radius * 0.45, Math.cos(a) * radius * 0.45, 0.115, 0.051, radius * 0.39, 0.038, gold, 'brass');
    bloom.rotation.z = -a;
  }
}

function lamp(parent, use, x, id) {
  const root = group(parent, x, 2.7, 0.16);
  rod(root, [0, 0, -0.18], [0, 0, 0.02], 0.15, onyx, 'metal');
  pipe(root, [[0, 0, 0], [0, -0.26, 0.21], [0, -0.16, 0.36], [0, 0.018, 0.36]], 0.03, gold, 'brass');
  const shade = group(root, 0, 0, 0.36);
  turned(shade, [[0.07, 0], [0.16, 0.3], [0.184, 0.34]], ivory, 'enamel');
  for (let j = 0; j < 6; j++) {
    const a = j * Math.PI / 3;
    const x = Math.cos(a), z = Math.sin(a);
    rod(shade, [x * 0.073, 0, z * 0.073], [x * 0.2, 0.39, z * 0.2], 0.014, gold, 'brass', 6);
  }
  const glow = turned(shade, [[0.072, 0], [0.163, 0.3], [0.19, 0.343], [0, 0.343]], 0xffcc80, 'light');
  use({ id, root, kind: 'light', open: true, animate(t) { glow.visible = t > 0.12; } });
}

function giltFrame(parent, x, y, z, width, height, edge) {
  for (const side of [-1, 1]) {
    box(parent, x + side * width / 2, y, z, edge, height + edge, edge, gold, 'brass');
    box(parent, x, y + side * height / 2, z, width, edge, edge, gold, 'brass');
  }
}

function friezePanel(parent, x, z, width) {
  box(parent, x, 7.915, z, width - 0.02, 0.76, 0.14, 0x856342, 'marble');
  box(parent, x, 7.916, z + 0.076, width - 0.17, 0.604, 0.041, onyx, 'marble');
  giltFrame(parent, x, 7.916, z + 0.115, width - 0.19, 0.58, 0.039);
  const relief = box(parent, x, 7.916, z + 0.119, 0.286, 0.286, 0.065, gold, 'brass');
  relief.rotation.z = Math.PI / 4;
  for (const d of [-1, 1]) {
    box(parent, x + d * 0.426, 7.916, z + 0.126, 0.286, 0.052, 0.055, ivory, 'marble');
  }
}

function frieze(parent, width, z, count) {
  const step = width / count;
  for (let i = 0; i < count; i++) friezePanel(parent, (i + 0.5) * step - width / 2, z, step);
  for (const y of [7.44, 8.41]) {
    box(parent, 0, y, z + 0.05, width, 0.16, 0.19, onyx, 'marble');
    box(parent, 0, y, z + 0.16, width, 0.054, 0.06, gold, 'brass');
  }
}

function entablature(face, side, span) {
  for (const [x, width] of [[-9, 4], [9.5, 3]]) {
    box(face, x * side, 6.55, 2.45, width, 4.43, 0.3, onyx, 'marble');
  }
  for (const [y, thick, skin] of [[7.31, 0.17, 'marble'], [7.49, 0.063, 'brass'], [8.33, 0.24, 'brass'], [8.62, 0.37, 'marble']]) {
    box(face, 0, y, 2.45, span, thick, 0.72, skin === 'brass' ? gold : ivory, skin);
  }
  frieze(face, span, 2.833, 14);
  for (let i = -24; i <= 24; i++) box(face, i * 0.44, 8.535, 2.87, 0.16, 0.115, 0.19, gold, 'brass');
}

function galleryWall(face, span) {
  box(face, 0, spa.height / 2, -0.14, span, spa.height, 0.28, 0xbda87f, 'marble');
  box(face, 0, 0.54, 0.036, span, 1.08, 0.084, onyx, 'marble');
  for (const y of [0.21, 0.42, 1.08, 4.22, 4.45]) {
    box(face, 0, y, 0.089, span, 0.115, 0.098, 0x3f463e, 'marble');
    box(face, 0, y, 0.142, span, 0.026, 0.031, gold, 'brass');
  }
}

function arcade(parent, use, side) {
  const mid = (spa.start + spa.end) / 2;
  const span = spa.start - spa.end;
  const face = group(parent, side * spa.half, 0, mid, -side * quarter);
  galleryWall(face, span);
  for (const [i, z] of posts.entries()) {
    const x = side * (z - mid);
    column(group(face, x, 0, 2.45), use, 'column-' + side + '-' + i);
    medallion(group(face, x, 0, 2.61), use, 'capital-' + side + '-' + i, 6.89, 0.3);
    lamp(face, use, x, 'sconce-' + (side < 0 ? 'west-' : 'east-') + i);
    if (!i) continue;
    const bay = group(face, x + side * 2.5, 0, 2.45);
    arch(bay, 4.34, 2.5, spa.height, 0.3, onyx, 'marble');
    for (const r of [2.5, 2.65]) rim(bay, 4.34, r, 0.16, 0.049, gold, 'brass');
    const inset = group(face, x + side * 2.5, 0, 0.145);
    rim(inset, 4.32, 2.29, -0.023, 0.068, onyx, 'marble');
    rim(inset, 4.32, 2.11, -0.024, 0.031, gold, 'brass');
    giltFrame(inset, 0, 2.33, 0.096, 1.635, 3.11, 0.038);
    box(inset, 0, 2.33, 0, 1.81, 3.31, 0.081, 0x60513c, 'marble');
    box(inset, 0, 2.33, 0.056, 1.69, 3.2, 0.042, 0xbeb18c, 'marble');
    medallion(group(inset, 0, 0, 0.099), use, 'rosette-' + side + '-' + i, 2.84, 0.54);
    for (const sign of [-1, 1]) {
      pipe(inset, [[0, 1.11, 0.15], [sign * 0.36, 1.58, 0.15], [sign * 0.25, 1.92, 0.15], [0, 2.28, 0.15]], 0.03, gold, 'brass');
    }
  }
  entablature(face, side, span);
}

function swan(parent, side) {
  const bird = group(parent, side * 0.58, 1.28, 0, -side * 0.115);
  orb(bird, 0, 0.42, 0, 0.414, 0.38, 0.735, alabaster, 'marble');
  const neck = [[0, 0.36, 0.37], [-side * 0.19, 0.75, 0.51], [-side * 0.315, 1.06, 0.49],
    [-side * 0.12, 1.46, 0.31], [side * 0.17, 1.6, 0.39], [side * 0.24, 1.44, 0.58]];
  pipe(bird, neck, 0.113, alabaster, 'marble', 35);
  orb(bird, side * 0.24, 1.44, 0.58, 0.156, 0.14, 0.198, ivory, 'marble');
  for (const sign of [-1, 1]) {
    orb(bird, side * 0.24 + sign * 0.136, 1.47, 0.65, 0.035, 0.034, 0.034, onyx, 'enamel');
    for (let i = 0; i < 8; i++) {
      const r = i / 7, x = sign * (0.26 + r * 0.123);
      const plume = orb(bird, x, 0.49 + r * 0.252, 0.18 - r * 0.624, 0.102, 0.152, 0.39 + r * 0.18, alabaster, 'marble');
      plume.rotation.x = 0.33 + r * 0.72;
      plume.rotation.y = -0.22 * sign;
      const tip = plume.localToWorld(new T.Vector3(0, 0, -1));
      bird.worldToLocal(tip);
      rod(bird, [x + 0.053 * sign, 0.39, 0.23 - r * 0.44], tip.toArray(), 0.017, gold, 'brass', 6);
    }
  }
  const bill = orb(bird, side * 0.245, 1.368, 0.788, 0.089, 0.057, 0.149, gold, 'brass');
  bill.rotation.x = 0.45;
  const stream = Array.from({ length: 17 }, (_, i) => {
    const t = 0.5 * i / 16;
    return [side * (0.245 - 0.15 * t), 1.322 - 0.56 * t - 4.905 * t * t, 0.89 + 0.52 * t];
  });
  return pipe(bird, stream, 0.022, 0xf6fff9, 'glass');
}

function fountain(parent, use) {
  const base = group(parent, 0, 0, -87.65);
  turned(base, [[0, 0], [1.49, 0], [1.49, 0.14], [1.42, 0.22], [1.31, 0.24], [1.25, 0.35],
    [1.17, 0.55], [1.19, 0.72], [1.43, 0.87], [1.51, 1.02], [1.51, 1.145], [1.39, 1.15],
    [1.19, 0.95], [0.77, 0.97], [0.71, 1.33], [0, 1.33]], ivory, 'marble');
  for (const [y, radius] of [[0.22, 1.433], [0.83, 1.395], [1.09, 1.534], [1.28, 0.763]]) {
    rod(base, [0, y - 0.03, 0], [0, y + 0.03, 0], radius, gold, 'brass', 48);
  }
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    orb(base, 1.196 * Math.cos(a), 0.55, 1.196 * Math.sin(a), 0.082, 0.193, 0.082, onyx, 'marble');
  }
  rod(base, [0, 1.096, 0], [0, 1.13, 0], 1.38, 0x388575, 'enamel', 48);
  turned(base, [[0.52, 1.29], [0.45, 1.59], [0.2, 2.1], [0.13, 2.49], [0.32, 2.87],
    [0.452, 3.05], [0.452, 3.13], [0.39, 3.13], [0.14, 3.02], [0, 3.02]], gold, 'brass');
  const jets = [-1, 1].map((side) => swan(base, side));
  use({ id: 'swan-fountain', kind: 'fountain', root: base, open: true, animate(t) {
    for (const jet of jets) jet.visible = t > 0.15;
  } });
}

function apseTrim(gable) {
  frieze(gable, 12.52, 0.725, 8);
  for (const y of [0.24, 0.36, 1.03, 4.14, 4.37]) {
    box(gable, 0, y, 0.272, 17.81, 0.076, 0.13, onyx, 'marble');
    box(gable, 0, y, 0.348, 17.83, 0.031, 0.05, gold, 'brass');
  }
  for (const side of [-1, 1]) {
    const x = side * 5.05;
    const niche = group(gable, x, 4.58, 0.421);
    for (const size of [1.12, 1.24]) rim(niche, 0, size, 0.3, 0.044, gold, 'brass');
    for (const edge of [-1, 1]) {
      box(niche, edge * 1.18, -2.24, 0.185, 0.175, 4.48, 0.18, onyx, 'marble');
      box(niche, edge * 1.18, -2.24, 0.292, 0.053, 4.48, 0.045, gold, 'brass');
    }
    giltFrame(niche, 0.03 * side, -1.79, 0.236, 1.52, 4.8, 0.052);
  }
}

function apse(parent, use) {
  const gable = wall(parent, spa, spa.end, []);
  apseTrim(gable);
  const surround = group(gable, 0, 0, 0.4);
  const backing = box(surround, 0, 2, 0, 6.53, 4, 0.32, onyx, 'marble');
  use({ id: 'marble-screen', root: backing, kind: 'inspect', solid: [backing.scale.x, backing.scale.z] });
  const window = piece(surround, new T.CircleGeometry(3.26, 40, 0, Math.PI), 0x1f3934, 'marble');
  window.position.set(0, 4, 0.16);
  for (const radius of [1.07, 1.34, 3.24, 3.38, 3.51]) rim(surround, 4, radius, 0.23, 0.045, gold, 'brass');
  for (let i = 0; i <= 28; i++) {
    const a = Math.PI * i / 28;
    rod(surround, [Math.cos(a) * 1.08, 4 + Math.sin(a) * 1.08, 0.177],
      [Math.cos(a) * 3.24, 4 + Math.sin(a) * 3.24, 0.177], 0.026, gold, 'brass', 6);
  }
  for (const side of [-1, 1]) {
    column(group(surround, side * 3.67, 0, 0.25), use, 'apse-' + side);
    lamp(surround, use, side * 2.66, side === 1 ? 'sconce-right' : 'sconce-left');
    box(surround, side * 5.08, 2.79, 0.08, 1.64, 4.98, 0.261, 0x96754b, 'marble');
    medallion(group(surround, side * 5.08, 0, 0.21), use, 'roundel-' + side, 3.63, 0.69);
  }
}

export function glassBaths(parent, use) {
  vessel(parent, use, spa, bath);
  apse(parent, use);
  const mid = (spa.end + spa.start) / 2;
  const span = spa.start - spa.end;
  for (const side of [-1, 1]) {
    arcade(parent, use, side);
    box(parent, side * 7.67, spa.height, mid, 3.1, 0.24, span, 0x9f845a, 'marble');
    box(parent, 0, spa.height - 0.19, mid + side * 10.6, 12.76, 0.41, 0.8, onyx, 'marble');
    for (const y of [8.17, 8.45]) box(parent, 0, y, mid + side * 10.75, 18, 0.09, 0.5, gold, 'brass');
  }
  const rose = panel(parent, 0, spa.height, mid, 12.32, span, null, 0, 'rose');
  rose.rotation.x = Math.PI / 2;
  use({ id: 'rose-window', root: rose, range: 15, kind: 'inspect' });
  fountain(parent, use);
}
