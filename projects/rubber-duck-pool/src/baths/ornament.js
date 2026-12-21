import * as T from 'three';
import { clerestory } from './plan.js';
import { box, group, piece, rod } from './kit.js';

export const PALETTE = {
  cream: 0xd9ccb0,
  creamMid: 0xcabaa0,
  creamDeep: 0xb19f83,
  shaft: 0xe3d6bc,
  blackPlinth: 0x1e2524,
  roseMarble: 0x8e4c49,
  verdigris: 0x284742,
  verdigrisLight: 0x396158,
  bronze: 0x4a4031,
  doorDark: 0x1b2b28,
  gold: 0xc89a47,
  goldBright: 0xdcb360,
  alabaster: 0xefe5d2,
};

const cache = new Map();
function cached(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

function turned(root, profile, color, skin, segs = 20) {
  const shape = profile.map(([r, y]) => new T.Vector2(r, y));
  return piece(root, new T.LatheGeometry(shape, segs), color, skin);
}

function flutedShaftGeo(rBot, rTop, height, flutes, rings, arc = Math.PI * 2, startAngle = 0) {
  const key = `flute:${rBot}:${rTop}:${height}:${flutes}:${rings}:${arc}:${startAngle}`;
  return cached(key, () => {
    const segs = flutes * 4;
    const stride = segs + 1;
    const verts = [], uvs = [], idx = [];
    const profile = [0, 0.42, 1.0, 0.42];
    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const y = v * height;
      const rBase = rBot + (rTop - rBot) * v + 0.011 * Math.sin(Math.PI * v);
      const endFade = Math.sin(Math.min(1, v * 10) * Math.PI * 0.5)
        * Math.sin(Math.min(1, (1 - v) * 10) * Math.PI * 0.5);
      const depth = 0.024 * endFade;
      for (let i = 0; i <= segs; i++) {
        const groove = profile[i % 4];
        const r = rBase - depth * groove;
        const a = startAngle + (arc * i) / segs;
        verts.push(Math.cos(a) * r, y, Math.sin(a) * r);
        uvs.push(i / segs, v);
        if (i < segs && j < rings) {
          const a0 = j * stride + i;
          idx.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

function acanthusLeafGeo(w, h, curl) {
  return cached(`leaf:${w}:${h}:${curl}`, () => {
    const cols = 2, rows = 3, stride = cols + 1;
    const verts = [], uvs = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const hw = (w * 0.5) * Math.sin(Math.pow(v, 0.7) * Math.PI * 0.88 + 0.12);
      const y = h * (v - 0.1 * Math.max(0, v - 0.6) ** 2);
      for (let i = 0; i <= cols; i++) {
        const u = i - 1;
        const x = curl * (0.24 * v + 0.76 * v * v) - 0.014 * Math.abs(u);
        verts.push(x, y, u * hw);
        uvs.push(i / cols, v);
        if (i < cols && j < rows) {
          const a = j * stride + i;
          idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

function voluteScrollGeo() {
  return cached('volute', () => {
    const pts = [];
    pts.push(new T.Vector3(0.35, -0.05, 0));
    pts.push(new T.Vector3(0.49, 0.05, 0));
    pts.push(new T.Vector3(0.59, 0.05, 0));
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const a = 0.25 - t * Math.PI * 2.15;
      const r = 0.088 * (1 - 0.68 * t);
      pts.push(new T.Vector3(0.555 + Math.cos(a) * r, -0.01 + Math.sin(a) * r, 0));
    }
    return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 9, 0.032, 4, false);
  });
}

function concaveAbacusGeo(size, height) {
  return cached(`abacus:${size}:${height}`, () => {
    const h = size * 0.5, dip = size * 0.065;
    const s = new T.Shape();
    s.moveTo(-h, -h);
    s.quadraticCurveTo(0, -h + dip, h, -h);
    s.quadraticCurveTo(h - dip, 0, h, h);
    s.quadraticCurveTo(0, h - dip, -h, h);
    s.quadraticCurveTo(-h + dip, 0, -h, -h);
    const g = new T.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 4 });
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

export function sweptArchGeo(rx, ry, width, thick, steps = 12, zCenter = 0) {
  const key = `swept:${rx.toFixed(3)}:${ry.toFixed(3)}:${width.toFixed(3)}:${thick.toFixed(3)}:${steps}:${zCenter.toFixed(3)}`;
  return cached(key, () => {
    const verts = [], uvs = [], idx = [];
    const half = width * 0.5;
    const ring = [];
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps;
      const c = Math.cos(a), s = Math.sin(a);
      const [nx, ny] = archNormal(c, s, rx, ry);
      const ix = rx * c, iy = ry * s;
      const ox = ix + nx * thick, oy = iy + ny * thick;
      ring.push([
        [ix, iy, zCenter - half],
        [ix, iy, zCenter + half],
        [ox, oy, zCenter + half],
        [ox, oy, zCenter - half],
      ]);
    }
    const faces = [[0, 1], [1, 2], [2, 3], [3, 0]];
    for (const [p0, p1] of faces) {
      const base = verts.length / 3;
      for (let i = 0; i <= steps; i++) {
        verts.push(...ring[i][p0], ...ring[i][p1]);
        uvs.push(i / steps, 0, i / steps, 1);
        if (i < steps) {
          const k = base + i * 2;
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

export function curvedShellGeo(rx, ry, depth, aSegs = 20, rSegs = 4, innerFrac = 0) {
  const key = `shell:${rx.toFixed(3)}:${ry.toFixed(3)}:${depth.toFixed(3)}:${aSegs}:${rSegs}:${innerFrac.toFixed(3)}`;
  return cached(key, () => {
    const verts = [], uvs = [], idx = [];
    const stride = aSegs + 1;
    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const t = innerFrac + (1 - innerFrac) * u;
      const z = -depth * (1 - u * u);
      for (let i = 0; i <= aSegs; i++) {
        const a = (Math.PI * i) / aSegs;
        verts.push(Math.cos(a) * rx * t, Math.sin(a) * ry * t, z);
        uvs.push(i / aSegs, u);
        if (i < aSegs && j < rSegs) {
          const k = j * stride + i;
          idx.push(k, k + 1, k + stride, k + 1, k + stride + 1, k + stride);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

function ogeeShape(w, h) {
  const hw = w * 0.5, hh = h * 0.5;
  const s = new T.Shape();
  s.moveTo(0, -hh);
  s.bezierCurveTo(hw * 0.35, -hh * 0.72, hw, -hh * 0.38, hw, 0);
  s.bezierCurveTo(hw, hh * 0.42, hw * 0.32, hh * 0.72, 0, hh);
  s.bezierCurveTo(-hw * 0.32, hh * 0.72, -hw, hh * 0.42, -hw, 0);
  s.bezierCurveTo(-hw, -hh * 0.38, -hw * 0.35, -hh * 0.72, 0, -hh);
  return s;
}

function ogeeGeo(w, h, depth) {
  return cached(`ogee:${w.toFixed(3)}:${h.toFixed(3)}:${depth.toFixed(3)}`, () => {
    const s = ogeeShape(w, h);
    return depth > 0
      ? new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 })
      : new T.ShapeGeometry(s, 5);
  });
}

function leanPipe(parent, points, radius, color, skin, steps = 8, radial = 5) {
  const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return piece(parent, new T.TubeGeometry(line, steps, radius, radial), color, skin);
}

function spandrelGeo(bayWidth, spring, rx, ry, yTop, depth) {
  const key = `spandrel:${bayWidth.toFixed(3)}:${spring.toFixed(3)}:${rx.toFixed(3)}:${ry.toFixed(3)}:${yTop.toFixed(3)}:${depth.toFixed(3)}`;
  return cached(key, () => {
    const half = bayWidth * 0.5;
    const s = new T.Shape();
    s.moveTo(-half, spring);
    s.lineTo(-rx, spring);
    s.absellipse(0, spring, rx, ry, Math.PI, 0, true, 0);
    s.lineTo(half, spring);
    s.lineTo(half, yTop);
    s.lineTo(-half, yTop);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 });
    g.translate(0, 0, -depth * 0.5);
    return g;
  });
}

export function sculptedColumn(parent, use, id) {
  use({ id, root: parent, kind: 'inspect', solid: [1.32, 1.32] });

  box(parent, 0, 0.08, 0, 1.3, 0.16, 1.3, PALETTE.blackPlinth, 'marble');
  box(parent, 0, 0.195, 0, 1.18, 0.075, 1.18, 0x252e2c, 'marble');
  box(parent, 0, 0.25, 0, 1.15, 0.036, 1.15, PALETTE.gold, 'brass');
  box(parent, 0, 0.34, 0, 1.1, 0.145, 1.1, PALETTE.roseMarble, 'marble');
  for (const s of [-1, 1]) {
    const d1 = box(parent, s * 0.556, 0.34, 0, 0.022, 0.068, 0.068, PALETTE.goldBright, 'brass');
    d1.rotation.x = Math.PI / 4;
    const d2 = box(parent, 0, 0.34, s * 0.556, 0.068, 0.068, 0.022, PALETTE.goldBright, 'brass');
    d2.rotation.z = Math.PI / 4;
  }
  box(parent, 0, 0.425, 0, 1.07, 0.034, 1.07, PALETTE.gold, 'brass');

  turned(parent, [[0.51, 0.44], [0.51, 0.47], [0.46, 0.525]], PALETTE.blackPlinth, 'marble', 14);
  turned(parent, [[0.46, 0.525], [0.415, 0.565], [0.44, 0.605]], PALETTE.roseMarble, 'marble', 14);
  turned(parent, [[0.44, 0.605], [0.45, 0.645], [0.39, 0.695]], PALETTE.shaft, 'marble', 14);
  rod(parent, [0, 0.69, 0], [0, 0.735, 0], 0.388, PALETTE.gold, 'brass', 14);

  const shaft = piece(parent, flutedShaftGeo(0.365, 0.312, 2.66, 24, 3), PALETTE.shaft, 'marble');
  shaft.position.y = 0.725;
  rod(parent, [0, 3.375, 0], [0, 3.43, 0], 0.338, PALETTE.gold, 'brass', 14);

  turned(parent, [[0.31, 3.43], [0.34, 3.66], [0.43, 3.92], [0.465, 4.04]], PALETTE.shaft, 'marble', 14);
  const lowLeaf = acanthusLeafGeo(0.18, 0.34, 0.11);
  const hiLeaf = acanthusLeafGeo(0.19, 0.46, 0.14);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4;
    const l1 = piece(parent, lowLeaf, PALETTE.cream, 'stone');
    l1.position.set(Math.cos(a) * 0.31, 3.44, Math.sin(a) * 0.31);
    l1.rotation.y = -a;
    const a2 = a + Math.PI / 8;
    const l2 = piece(parent, hiLeaf, i % 2 === 0 ? PALETTE.gold : PALETTE.shaft, i % 2 === 0 ? 'brass' : 'stone');
    l2.position.set(Math.cos(a2) * 0.33, 3.53, Math.sin(a2) * 0.33);
    l2.rotation.y = -a2;
  }

  const volute = voluteScrollGeo();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (Math.PI * i) / 2;
    const v = piece(parent, volute, PALETTE.gold, 'brass');
    v.position.y = 3.96;
    v.rotation.y = -a;
    const c = Math.cos(a), s = Math.sin(a);
    const eye = box(parent, c * 0.565, 3.95, s * 0.565, 0.055, 0.055, 0.085, PALETTE.goldBright, 'brass');
    eye.rotation.y = -a;
  }

  const abacus = piece(parent, concaveAbacusGeo(1.24, 0.11), PALETTE.cream, 'stone');
  abacus.position.y = 4.04;
  for (const s of [-1, 1]) {
    box(parent, s * 0.57, 4.095, 0, 0.05, 0.075, 0.12, PALETTE.gold, 'brass');
    box(parent, 0, 4.095, s * 0.57, 0.12, 0.075, 0.05, PALETTE.gold, 'brass');
  }
  box(parent, 0, 4.195, 0, 1.24, 0.095, 1.24, PALETTE.verdigris, 'marble');
  box(parent, 0, 4.255, 0, 1.37, 0.036, 1.37, PALETTE.gold, 'brass');
  box(parent, 0, 4.305, 0, 1.34, 0.072, 1.34, PALETTE.creamMid, 'stone');
}

export function engagedPilaster(parent, x, z, width = 0.78, proj = 0.16, yTop = 4.34) {
  const p = group(parent, x, 0, z);
  const baseProj = Math.min(proj + 0.05, 0.21);
  box(p, 0, 0.1, baseProj * 0.5, width + 0.16, 0.2, baseProj, PALETTE.blackPlinth, 'marble');
  box(p, 0, 0.23, baseProj * 0.48, width + 0.11, 0.036, baseProj * 0.96, PALETTE.gold, 'brass');
  box(p, 0, 0.33, baseProj * 0.46, width + 0.08, 0.15, baseProj * 0.92, PALETTE.roseMarble, 'marble');
  box(p, 0, 0.42, baseProj * 0.48, width + 0.1, 0.032, baseProj * 0.96, PALETTE.gold, 'brass');
  box(p, 0, 0.54, proj * 0.48, width + 0.04, 0.2, proj * 0.96, PALETTE.creamMid, 'stone');
  box(p, 0, 0.66, proj * 0.52, width + 0.07, 0.036, proj * 1.04, PALETTE.gold, 'brass');

  const shaftH = yTop - 1.56;
  const shaft = piece(p, flutedShaftGeo(width * 0.44, width * 0.41, shaftH, 7, 1, Math.PI, 0), PALETTE.shaft, 'marble');
  shaft.position.set(0, 0.68, 0);
  shaft.scale.set(1, 1, proj / (width * 0.44));

  const capY = 0.68 + shaftH;
  box(p, 0, capY + 0.02, proj * 0.55, width + 0.06, 0.045, proj * 1.1, PALETTE.gold, 'brass');
  box(p, 0, capY + 0.28, proj * 0.58, width + 0.08, 0.46, proj * 1.16, PALETTE.cream, 'stone');
  const leaf = acanthusLeafGeo(0.15, 0.34, 0.08);
  for (const offset of [-0.24, 0, 0.24]) {
    const l = piece(p, leaf, offset === 0 ? PALETTE.gold : PALETTE.shaft, offset === 0 ? 'brass' : 'stone');
    l.position.set(offset, capY + 0.06, proj * 0.85);
    l.rotation.y = -Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    box(p, s * (width * 0.52), capY + 0.46, proj * 0.8, 0.14, 0.12, 0.12, PALETTE.gold, 'brass');
  }
  box(p, 0, capY + 0.58, proj * 0.62, width + 0.18, 0.12, proj * 1.24, PALETTE.creamMid, 'stone');
  box(p, 0, capY + 0.7, proj * 0.65, width + 0.22, 0.1, proj * 1.3, PALETTE.verdigris, 'marble');
  box(p, 0, capY + 0.8, proj * 0.72, width + 0.28, 0.09, proj * 1.44, PALETTE.gold, 'brass');
  return [x - width / 2, x + width / 2];
}

function archNormal(c, s, rx, ry) {
  const x = c / rx, y = s / ry;
  const len = Math.hypot(x, y);
  return [x / len, y / len];
}

export function cofferedArch(parent, {
  bayWidth, spring, rx, ry, yTop, depth = 0.74, coffers = 7, backTrim = true,
}) {
  const cofferDepth = 0.095;
  piece(parent, spandrelGeo(bayWidth, spring, rx + cofferDepth, ry + cofferDepth, yTop, depth), PALETTE.cream, 'stone');

  const borderW = 0.13;
  for (const s of [-1, 1]) {
    const rimMesh = piece(parent, sweptArchGeo(rx, ry, borderW, cofferDepth, 12, s * (depth * 0.5 - borderW * 0.5)), PALETTE.creamMid, 'stone');
    rimMesh.position.y = spring;
  }
  const backShell = piece(
    parent,
    sweptArchGeo(rx + cofferDepth - 0.012, ry + cofferDepth - 0.012, depth - borderW * 1.8, 0.022, 12, 0),
    PALETTE.verdigris,
    'marble'
  );
  backShell.position.y = spring;

  const innerZ = depth - borderW * 2 - 0.02;
  for (let i = 0; i <= coffers; i++) {
    const a = (Math.PI * i) / coffers;
    const c = Math.cos(a), s = Math.sin(a);
    const rMid = cofferDepth * 0.5;
    const [nx, ny] = archNormal(c, s, rx, ry);
    const rib = box(
      parent,
      rx * c + nx * rMid,
      spring + ry * s + ny * rMid,
      0,
      cofferDepth + 0.01,
      0.11,
      depth - 0.03,
      PALETTE.creamMid,
      'stone'
    );
    rib.rotation.z = Math.atan2(ny, nx);
  }

  const da = Math.PI / coffers;
  for (let i = 0; i < coffers; i++) {
    const aMid = (i + 0.5) * da;
    const c = Math.cos(aMid), s = Math.sin(aMid);
    const [nx, ny] = archNormal(c, s, rx, ry);
    const rot = Math.atan2(ny, nx);
    const arcLen = Math.hypot(rx * Math.sin(aMid), ry * Math.cos(aMid)) * da * 0.68;
    const bx = rx * c + nx * (cofferDepth - 0.024);
    const by = spring + ry * s + ny * (cofferDepth - 0.024);
    for (const side of [-1, 1]) {
      const rail = box(parent, bx, by, side * (innerZ * 0.44), 0.032, arcLen, 0.036, PALETTE.gold, 'brass');
      rail.rotation.z = rot;
      const aEdge = aMid + side * da * 0.34;
      const ec = Math.cos(aEdge), es = Math.sin(aEdge);
      const [enx, eny] = archNormal(ec, es, rx, ry);
      const bar = box(
        parent,
        rx * ec + enx * (cofferDepth - 0.024),
        spring + ry * es + eny * (cofferDepth - 0.024),
        0,
        0.032,
        0.038,
        innerZ * 0.88,
        PALETTE.gold,
        'brass'
      );
      bar.rotation.z = Math.atan2(eny, enx);
    }
    const boss = box(
      parent,
      rx * c + nx * (cofferDepth - 0.035),
      spring + ry * s + ny * (cofferDepth - 0.035),
      0,
      0.04,
      0.14,
      0.14,
      PALETTE.goldBright,
      'brass'
    );
    boss.rotation.z = rot;
    boss.rotation.x = Math.PI / 4;
  }

  const frontZ = depth * 0.5 + 0.02;
  const frontLayers = [
    [rx - 0.015, ry - 0.015, 0.055, 0.044, PALETTE.gold, 'brass'],
    [rx + 0.035, ry + 0.035, 0.07, 0.115, PALETTE.cream, 'stone'],
    [rx + 0.15, ry + 0.15, 0.055, 0.072, PALETTE.verdigris, 'marble'],
    [rx + 0.222, ry + 0.222, 0.068, 0.048, PALETTE.gold, 'brass'],
  ];
  for (const [ax, ay, w, th, col, skin] of frontLayers) {
    const m = piece(parent, sweptArchGeo(ax, ay, w, th, 12, frontZ), col, skin);
    m.position.y = spring;
  }

  if (backTrim) {
    const backZ = -depth * 0.5 - 0.018;
    const backLayers = [
      [rx - 0.015, ry - 0.015, 0.05, 0.04, PALETTE.gold, 'brass'],
      [rx + 0.03, ry + 0.03, 0.055, 0.12, PALETTE.creamMid, 'stone'],
      [rx + 0.15, ry + 0.15, 0.052, 0.042, PALETTE.gold, 'brass'],
    ];
    for (const [ax, ay, w, th, col, skin] of backLayers) {
      const m = piece(parent, sweptArchGeo(ax, ay, w, th, 10, backZ), col, skin);
      m.position.y = spring;
    }
  }
}

export function sculptedMedallion(parent, use, id, y, radius) {
  const plaque = group(parent, 0, y, 0);
  if (use && id) use({ id, root: plaque, kind: 'inspect', range: y + 0.8 });

  const dish = turned(
    plaque,
    [[0, 0.03], [radius * 0.98, 0.03], [radius * 1.03, 0.075], [radius * 0.84, 0.092], [0, 0.072]],
    PALETTE.verdigris,
    'marble',
    12
  );
  dish.rotation.x = Math.PI / 2;

  const ring = piece(plaque, cached(`torus:${radius.toFixed(3)}`, () => new T.TorusGeometry(radius, 0.032, 5, 14)), PALETTE.gold, 'brass');
  ring.position.z = 0.098;

  const petal = acanthusLeafGeo(radius * 0.34, radius * 0.62, radius * 0.09);
  for (let n = 0; n < 8; n++) {
    const a = (Math.PI * n) / 4;
    const pivot = group(plaque, 0, 0, 0.092);
    pivot.rotation.z = -a;
    const p = piece(pivot, petal, n % 2 === 0 ? PALETTE.goldBright : PALETTE.gold, 'brass');
    p.position.set(0, radius * 0.15, 0);
    p.rotation.y = -Math.PI / 2;
  }

  const boss = turned(
    plaque,
    [[0, 0.145], [radius * 0.14, 0.14], [radius * 0.22, 0.1], [radius * 0.22, 0.07]],
    PALETTE.goldBright,
    'brass',
    8
  );
  boss.rotation.x = Math.PI / 2;
  return plaque;
}

export function artNouveauPlaque(parent, x, y, z, width = 1.15, height = 2.05) {
  const root = group(parent, x, y, z);
  piece(root, ogeeGeo(width + 0.1, height + 0.1, 0.036), PALETTE.verdigris, 'marble');
  const goldRim = piece(root, ogeeGeo(width * 0.94, height * 0.94, 0), PALETTE.gold, 'brass');
  goldRim.position.z = 0.044;
  const inner = piece(root, ogeeGeo(width * 0.84, height * 0.86, 0), PALETTE.cream, 'stone');
  inner.position.z = 0.052;

  const s = Math.min(width, height * 0.55);
  rod(root, [0, -height * 0.34, 0.074], [0, height * 0.24, 0.074], 0.018, PALETTE.bronze, 'metal', 5);
  for (const sign of [-1, 1]) {
    leanPipe(
      root,
      [
        [0, -height * 0.3, 0.072],
        [sign * s * 0.28, -height * 0.1, 0.084],
        [sign * s * 0.22, height * 0.1, 0.084],
        [sign * s * 0.07, height * 0.24, 0.078],
      ],
      0.017,
      PALETTE.gold,
      'brass',
      6,
      4
    );
    const leaf = piece(root, acanthusLeafGeo(s * 0.18, s * 0.42, s * 0.06), PALETTE.verdigrisLight, 'metal');
    leaf.position.set(sign * s * 0.05, -height * 0.12, 0.072);
    leaf.rotation.set(0, -Math.PI / 2, -sign * 0.52);
  }
  const crown = piece(root, acanthusLeafGeo(s * 0.24, s * 0.36, s * 0.08), PALETTE.goldBright, 'brass');
  crown.position.set(0, height * 0.14, 0.078);
  crown.rotation.y = -Math.PI / 2;
  return root;
}

export function insetSunburstDoor(parent, x, z, width, height, use, rosetteId) {
  const root = group(parent, x, 0, z);
  const transom = height - width * 0.5;
  const r = width * 0.5;

  for (const side of [-1, 1]) {
    box(root, side * (r + 0.11), transom * 0.5, 0.07, 0.22, transom, 0.14, PALETTE.creamMid, 'stone');
    box(root, side * (r + 0.01), transom * 0.5, 0.115, 0.045, transom, 0.055, PALETTE.gold, 'brass');
  }
  const outerArch = piece(root, sweptArchGeo(r + 0.01, r + 0.01, 0.14, 0.19, 12, 0.07), PALETTE.creamMid, 'stone');
  outerArch.position.y = transom;
  for (const [rad, col] of [[r - 0.015, PALETTE.gold], [r + 0.2, PALETTE.gold]]) {
    const m = piece(root, sweptArchGeo(rad, rad, 0.055, 0.036, 12, 0.125), col, 'brass');
    m.position.y = transom;
  }

  box(root, 0, transom * 0.5, 0.04, width - 0.04, transom, 0.06, PALETTE.doorDark, 'wood');
  box(root, 0, transom * 0.5, 0.078, 0.065, transom, 0.04, PALETTE.bronze, 'metal');
  box(root, 0, 0.14, 0.08, width - 0.08, 0.26, 0.032, PALETTE.bronze, 'metal');
  box(root, 0, transom, 0.095, width + 0.16, 0.11, 0.11, PALETTE.creamMid, 'stone');
  box(root, 0, transom, 0.152, width + 0.18, 0.034, 0.03, PALETTE.gold, 'brass');

  const leafW = width * 0.44;
  for (const side of [-1, 1]) {
    const lx = side * (width * 0.25);
    for (const [py, ph] of [[0.78, 0.82], [1.86, 0.94]]) {
      box(root, lx, py, 0.078, leafW - 0.14, ph, 0.024, PALETTE.verdigris, 'wood');
      for (const s of [-1, 1]) {
        box(root, lx + s * (leafW * 0.5 - 0.07), py, 0.092, 0.024, ph + 0.024, 0.022, PALETTE.gold, 'brass');
        box(root, lx, py + s * (ph * 0.5), 0.092, leafW - 0.12, 0.024, 0.022, PALETTE.gold, 'brass');
      }
    }
    rod(root, [side * 0.13, 1.05, 0.115], [side * 0.13, 1.38, 0.115], 0.018, PALETTE.goldBright, 'brass', 6);
  }

  const shell = piece(root, curvedShellGeo(r - 0.02, r - 0.02, 0.11, 14, 3, 0.15), PALETTE.doorDark, 'marble');
  shell.position.set(0, transom, 0.095);

  const rays = 16;
  for (let i = 1; i < rays; i++) {
    const a = (Math.PI * i) / rays;
    const c = Math.cos(a), s = Math.sin(a);
    const len = r - 0.24;
    const rMid = 0.22 + len * 0.5;
    const ray = box(root, c * rMid, transom + s * rMid, 0.098, len, 0.052, 0.036, PALETTE.goldBright, 'brass');
    ray.rotation.z = a;
  }

  if (use && rosetteId) {
    sculptedMedallion(group(root, 0, 0, 0.055), use, rosetteId, transom + 0.04, 0.24);
  }
  return [x - r - 0.22, x + r + 0.22];
}

export function curvedSunburstNiche(parent, {
  x, y, z, width, height, rays,
  use = null, rosetteId = null, rosetteY = null, rosetteR = 0.42,
}) {
  const root = group(parent, x, y, z);
  const r = width * 0.5;
  const straight = Math.max(0.4, height - r);

  for (const s of [-1, 1]) {
    box(root, s * (r + 0.09), straight * 0.5, 0.075, 0.18, straight, 0.15, PALETTE.creamMid, 'stone');
    box(root, s * (r + 0.005), straight * 0.5, 0.125, 0.036, straight, 0.045, PALETTE.gold, 'brass');
  }
  box(root, 0, -0.06, 0.095, width + 0.36, 0.12, 0.2, PALETTE.creamMid, 'stone');
  box(root, 0, 0.005, 0.175, width + 0.38, 0.032, 0.04, PALETTE.gold, 'brass');

  const surround = piece(root, sweptArchGeo(r, r, 0.15, 0.18, 12, 0.075), PALETTE.creamMid, 'stone');
  surround.position.y = straight;
  for (const rad of [r - 0.015, r + 0.18]) {
    const rimMesh = piece(root, sweptArchGeo(rad, rad, 0.052, 0.035, 12, 0.13), PALETTE.gold, 'brass');
    rimMesh.position.y = straight;
  }

  box(root, 0, straight * 0.5, 0.02, width - 0.02, straight, 0.04, PALETTE.cream, 'stone');
  const shell = piece(root, curvedShellGeo(r - 0.015, r - 0.015, 0.095, 12, 3, 0.0), PALETTE.verdigris, 'marble');
  shell.position.set(0, straight, 0.11);

  for (let i = 1; i < rays; i++) {
    const a = (Math.PI * i) / rays;
    const c = Math.cos(a), s = Math.sin(a);
    const len = r * 0.8;
    const rm = r * 0.5;
    const ray = box(root, c * rm, straight + s * rm, 0.105, len, 0.026, 0.028, PALETTE.gold, 'brass');
    ray.rotation.z = a;
  }

  artNouveauPlaque(root, 0, straight * 0.48, 0.03, Math.min(1.18, width * 0.66), Math.min(2.0, straight * 0.82));
  if (use && rosetteId) {
    sculptedMedallion(group(root, 0, 0, 0.09), use, rosetteId, rosetteY ?? straight, rosetteR);
  }
  return root;
}

export function ashlarCladding(parent, x, y, z, width, height, depth, rows = 6, cols = 6) {
  const root = group(parent, x, y, z);
  box(root, 0, 0, 0, width, height, depth, PALETTE.cream, 'stone');
  const faceZ = depth * 0.5 - 0.006;
  const dy = height / rows;
  for (let r = 1; r < rows; r++) {
    const ry = -height * 0.5 + r * dy;
    box(root, 0, ry, faceZ, width, 0.026, 0.016, PALETTE.creamDeep, 'stone');
  }
  const dx = width / cols;
  for (let r = 0; r < rows; r++) {
    const ry = -height * 0.5 + (r + 0.5) * dy;
    const offset = (r % 2) * 0.5;
    for (let c = 1; c < cols; c++) {
      const cx = -width * 0.5 + (c - offset) * dx;
      if (Math.abs(cx) < width * 0.48) {
        box(root, cx, ry, faceZ, 0.022, dy - 0.03, 0.014, PALETTE.creamDeep, 'stone');
      }
    }
  }
  return root;
}

export function dadoWainscot(parent, from, to, z, openings) {
  let start = Math.min(from, to);
  const end = Math.max(from, to);
  for (const [left, right] of openings.sort(([a], [b]) => a - b)) {
    if (left > start) dadoPanel(parent, start, left, z);
    start = right;
  }
  if (start < end) dadoPanel(parent, start, end, z);
}

function dadoPanel(parent, left, right, z) {
  const width = right - left, x = (left + right) / 2;
  const root = group(parent, x, 0, z);
  box(root, 0, 0.14, 0.055, width, 0.28, 0.11, PALETTE.blackPlinth, 'marble');
  box(root, 0, 0.295, 0.092, width, 0.03, 0.045, PALETTE.gold, 'brass');
  box(root, 0, 0.68, 0.042, width, 0.74, 0.084, PALETTE.verdigris, 'marble');
  box(root, 0, 0.68, 0.086, width - 0.2, 0.52, 0.022, PALETTE.creamDeep, 'stone');
  for (const y of [0.43, 0.93]) box(root, 0, y, 0.098, width - 0.16, 0.022, 0.022, PALETTE.gold, 'brass');
  box(root, 0, 1.09, 0.068, width, 0.11, 0.136, PALETTE.creamMid, 'stone');
  box(root, 0, 1.15, 0.125, width, 0.028, 0.032, PALETTE.gold, 'brass');
}

export function entablatureCornice(parent, width, zFront) {
  const yBase = 7.36;
  const root = group(parent, 0, 0, zFront);
  box(root, 0, yBase + 0.06, 0.02, width, 0.12, 0.36, PALETTE.creamMid, 'stone');
  box(root, 0, yBase + 0.13, 0.17, width, 0.032, 0.08, PALETTE.gold, 'brass');
  box(root, 0, yBase + 0.23, 0.06, width, 0.17, 0.28, PALETTE.verdigris, 'marble');
  box(root, 0, yBase + 0.33, 0.14, width, 0.055, 0.42, PALETTE.cream, 'stone');
  box(root, 0, yBase + 0.365, 0.33, width, 0.032, 0.06, PALETTE.gold, 'brass');
  const count = Math.max(8, Math.round(width * 1.9));
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const x = -width * 0.5 + (i + 0.5) * step;
    box(root, x, yBase + 0.285, 0.24, step * 0.44, 0.072, 0.11, PALETTE.gold, 'brass');
  }
  return root;
}

export function cofferedCove(parent, { botW, topW, innerW, yBot, yTop, zBot, zTop, coffers }) {
  const dy = yTop - yBot, dz = zTop - zBot;
  const len = Math.hypot(dy, dz);
  const tilt = Math.atan2(dz, dy);
  const cove = group(parent, 0, (yBot + yTop) * 0.5, (zBot + zTop) * 0.5);
  cove.rotation.x = tilt;

  const ribDepth = 0.13;
  box(cove, 0, -len * 0.5 + 0.09, 0, botW, 0.18, ribDepth, PALETTE.creamMid, 'stone');
  box(cove, 0, len * 0.5 - 0.09, 0, topW, 0.18, ribDepth, PALETTE.creamMid, 'stone');
  box(cove, 0, -len * 0.5 + 0.02, ribDepth * 0.5 + 0.012, botW, 0.04, 0.03, PALETTE.gold, 'brass');
  box(cove, 0, len * 0.5 - 0.02, ribDepth * 0.5 + 0.012, topW, 0.04, 0.03, PALETTE.gold, 'brass');

  box(cove, 0, 0, -0.072, innerW, len - 0.28, 0.035, PALETTE.verdigris, 'marble');

  const step = innerW / coffers;
  const cofferH = len - 0.36;
  for (let i = 0; i <= coffers; i++) {
    const rx = -innerW * 0.5 + i * step;
    box(cove, rx, 0, 0, 0.16, len - 0.14, ribDepth, PALETTE.cream, 'stone');
  }
  for (let i = 0; i < coffers; i++) {
    const cx = -innerW * 0.5 + (i + 0.5) * step;
    const cw = step - 0.26;
    const ch = cofferH - 0.14;
    for (const s of [-1, 1]) {
      box(cove, cx + s * (cw * 0.5), 0, -0.022, 0.048, ch + 0.048, 0.055, PALETTE.gold, 'brass');
      box(cove, cx, s * (ch * 0.5), -0.022, cw, 0.048, 0.055, PALETTE.gold, 'brass');
    }
    box(cove, cx, 0, -0.05, cw - 0.09, ch - 0.09, 0.02, PALETTE.creamDeep, 'stone');
    box(cove, cx, 0.04, -0.025, 0.075, 0.26, 0.036, PALETTE.goldBright, 'brass');
    for (const s of [-1, 1]) {
      const petal = box(cove, cx + s * 0.095, -0.02, -0.025, 0.06, 0.2, 0.032, PALETTE.gold, 'brass');
      petal.rotation.z = -s * 0.52;
    }
  }

  for (const side of [-1, 1]) {
    const wing = new T.Shape();
    wing.moveTo(side * (innerW * 0.5), -len * 0.5);
    wing.lineTo(side * (botW * 0.5), -len * 0.5);
    wing.lineTo(side * (topW * 0.5), len * 0.5);
    wing.lineTo(side * (innerW * 0.5), len * 0.5);
    wing.closePath();
    const g = new T.ExtrudeGeometry(wing, { depth: ribDepth * 0.75, bevelEnabled: false });
    g.translate(0, 0, -ribDepth * 0.375);
    piece(cove, g, PALETTE.creamMid, 'stone');

    rod(
      cove,
      [side * (botW * 0.5), -len * 0.5, ribDepth * 0.42],
      [side * (topW * 0.5), len * 0.5, ribDepth * 0.42],
      0.042,
      PALETTE.gold,
      'brass',
      6
    );
  }
  return cove;
}

export function oculusRibs(parent, zMid, y) {
  const root = group(parent, 0, y, zMid);
  const halfW = clerestory.halfWidth, halfL = clerestory.paneLength / 2;
  for (const sign of [-1, 1]) {
    box(root, sign * halfW, 0, 0, 0.16, 0.1, halfL * 4 + 0.16, PALETTE.bronze, 'metal');
    box(root, sign * (halfW - 0.08), -0.045, 0, 0.04, 0.036, halfL * 4, PALETTE.gold, 'brass');
    const pane = group(root, 0, 0, sign * halfL);
    for (const radius of [1.74, 3.87]) {
      for (const [wire, drop, tint] of [[0.051, 0, PALETTE.bronze], [0.023, -0.045, PALETTE.gold]]) {
        const hoop = cached(`hoop:${radius}:${wire}`, () => new T.TorusGeometry(radius, wire, 6, 64));
        const ring = piece(pane, hoop, tint, drop ? 'brass' : 'metal');
        ring.rotation.x = Math.PI / 2;
        ring.position.y = drop;
        ring.scale.x = halfW / halfL;
      }
    }
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI * (i + 0.5) / 4;
      const u = Math.cos(angle), v = Math.sin(angle);
      const extent = 1 / Math.max(Math.abs(u), Math.abs(v));
      const x = u * halfW, z = v * halfL;
      for (const [wire, dy, tint] of [[0.035, 0, PALETTE.bronze], [0.018, -0.033, PALETTE.gold]]) {
        rod(pane, [x * 0.42, dy, z * 0.42], [x * extent, dy, z * extent], wire, tint, 'brass', 6);
      }
    }
  }
  for (const z of [-2 * halfL, 0, 2 * halfL]) {
    box(root, 0, 0, z, halfW * 2 + 0.16, 0.1, 0.16, PALETTE.bronze, 'metal');
    box(root, 0, -0.05, z, halfW * 2, 0.032, 0.055, PALETTE.gold, 'brass');
  }
}

export function sconceLamp(parent, use, x, id) {
  const root = group(parent, x, 2.7, 0.16);
  const back = turned(root, [[0, -0.03], [0.13, -0.03], [0.145, 0.015], [0.11, 0.04], [0, 0.04]], PALETTE.bronze, 'metal', 10);
  back.rotation.x = Math.PI / 2;
  const rim = piece(root, cached('sconce-rim', () => new T.TorusGeometry(0.135, 0.016, 4, 10)), PALETTE.gold, 'brass');
  rim.position.z = 0.022;

  leanPipe(root, [[0, 0, 0.02], [0, -0.25, 0.2], [0, -0.17, 0.36], [0, 0.015, 0.36]], 0.026, PALETTE.gold, 'brass', 8, 4);
  leanPipe(root, [[0, 0.1, 0.02], [0, -0.08, 0.14], [0, -0.18, 0.24]], 0.014, PALETTE.bronze, 'metal', 6, 4);

  const shade = group(root, 0, 0, 0.36);
  turned(shade, [[0.035, -0.04], [0.095, 0.01], [0.072, 0.025]], PALETTE.gold, 'brass', 10);
  turned(shade, [[0.072, 0.015], [0.145, 0.22], [0.19, 0.345]], PALETTE.alabaster, 'enamel', 10);
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3;
    const cx = Math.cos(a), cz = Math.sin(a);
    rod(shade, [cx * 0.075, 0.01, cz * 0.075], [cx * 0.2, 0.36, cz * 0.2], 0.012, PALETTE.gold, 'brass', 4);
  }
  const glow = turned(shade, [[0.074, 0.02], [0.15, 0.24], [0.194, 0.35], [0, 0.35]], 0xffd28a, 'light', 10);
  use({ id, root, kind: 'light', open: true, animate(t) { glow.visible = t > 0.12; } });
  return root;
}
