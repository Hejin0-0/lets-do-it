import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraViewMatrix, clamp, dot, float, floor, fract, fwidth, length, max, min, mix, normalView, normalWorldGeometry, positionLocal, positionWorld, sin, smoothstep, step, vec2, vec3, vec4, select,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { coarsen } from './lod.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HEARTH } from './hearth.js';
import { noise } from './noise.js';
import { cutOut, letLightThrough, tube } from './floats.js';
import { clearSurface, edge, glass } from './waterworks.js';

// The terrace's furniture and what its guests leave lying about, made here: deck chairs with slung canvas, the
// sauna's hourglass, a tap, towels, slippers, a drink. Wood is cut from a log: its rings run through it.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const lin = (hex) => (Array.isArray(hex) ? hex : new THREE.Color(hex).toArray());

/** Readies a part to be merged: `grain` is where each point lies in its own stuff (x along it) with `id` telling pieces
 * apart, `tint` its colour. */
function part(g, { id = 0, tint = 0xffffff, grain = (x, y, z) => [x, y, z] } = {}) {
  const f = g.index ? g.toNonIndexed() : g, p = f.attributes.position, n = p.count, uv = f.attributes.uv, G = new Float32Array(n * 4), T = new Float32Array(n * 3), c = lin(tint);
  for (let i = 0; i < n; i++) { G.set([...grain(p.getX(i), p.getY(i), p.getZ(i), uv?.getX(i), uv?.getY(i)), id], i * 4); T.set(c, i * 3); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', p); out.setAttribute('normal', f.attributes.normal);
  out.setAttribute('grain', new THREE.BufferAttribute(G, 4)); out.setAttribute('tint', new THREE.BufferAttribute(T, 3));
  return out;
}
const put = (g, at = [0, 0, 0], { x = 0, y = 0, z = 0 } = {}) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ')).setPosition(...at));

let pieces = 0;
/** A sawn bar from a to b, `h` deep (along `up`) and `w` wide, its edges eased. */
function bar(a, b, h, w, { up = V(0, 1, 0), ease = 0.003, tint } = {}) {
  const X = b.clone().sub(a), l = X.length(), Z = V().crossVectors(X.normalize(), up).normalize(), Y = V().crossVectors(Z, X);
  return part(new RoundedBoxGeometry(l, h, w, 2, ease), { id: ++pieces, tint }).applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(a.clone().add(b).multiplyScalar(0.5)));
}
/** Turned on a lathe: [radius, height] from the bottom up. */
const turned = (profile, { seg = 40, tint, id = ++pieces } = {}) => part(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), { id, tint, grain: (x, y, z) => [y, x, z] });
/** A profile's corners drawn into one curve, as clay leaves the wheel. */
const thrown = (profile) => new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(profile.length * 6).map((p) => [Math.max(0, p.x), p.y]);
const rod = (points, r, { flat = 1, axis = V(0, 0, 1), tint, id = ++pieces, nu = 40, nv = 10 } = {}) => part(tube(points, [].concat(r).map((q) => [q, flat]), axis, { ink: 0xffffff }, { nu, nv, crease: 0 }), { id, tint });
/** Cloth: at(u, v) is where it lies; `long` and `wide` its size in metres. */
function sheet(at, long, wide, nu, nv, { id = 0, tint } = {}) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, E = 2e-3, du = V(), dv = V();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), q = at(u, v);
    du.subVectors(at(u + E, v), at(u - E, v)); dv.subVectors(at(u, v + E), at(u, v - E)); du.cross(dv).normalize();
    p.setXYZ(i, q.x, q.y, q.z); n.setXYZ(i, du.x, du.y, du.z);
  }
  return part(g, { id, tint, grain: (x, y, z, u, v) => [u * long, v * wide, Math.min(u, 1 - u) * long] });
}

const CLOTH = { sling: 1, towel: 2 }, YUZU = 0.44;

/** A folding deck chair, facing +z. Gives { wood, cloth, brass }. */
function deckChair({ tint, towel }) {
  const wood = [], cloth = [], brass = [], W = 0.29, w = 0.255;
  const top = V(0, 0.97, -0.50), foot = V(0, 0.022, 0.54), front = V(0, 0.44, 0.50), heel = V(0, 0.022, -0.56);
  const at = (p, x) => V(x, p.y, p.z), on = (a, b, t) => a.clone().lerp(b, t);
  const pivot = on(top, foot, 0.505);
  for (const e of [-1, 1]) {
    wood.push(bar(at(on(top, foot, -0.045), e * W), at(foot, e * W), 0.046, 0.022), bar(at(on(front, heel, -0.06), e * w), at(heel, e * w), 0.046, 0.022));
    const prop = on(top, foot, 0.30), rest = on(front, heel, 0.86);
    wood.push(bar(at(prop, e * (W + 0.024)), at(rest.clone().add(V(0, 0.03, 0)), e * (W + 0.024)), 0.034, 0.018));
    for (const q of [pivot, prop]) brass.push(put(turned([[0, 0], [0.011, 0], [0.012, 0.003], [0.009, 0.006], [0, 0.0065]], { seg: 14 }), [e * (W + (q === prop ? 0.034 : 0.012)), q.y, q.z], { z: -e * PI / 2 }));
  }
  const dowel = (p, half, r = 0.0155) => rod([at(p, -half), at(p, 0), at(p, half)], [r, r, r], { nu: 6, nv: 14 });
  wood.push(dowel(top, W + 0.004), dowel(front, w + 0.03), bar(at(on(top, foot, 0.93), -W), at(on(top, foot, 0.93), W), 0.036, 0.018), bar(at(on(front, heel, 0.90), -w), at(on(front, heel, 0.90), w), 0.036, 0.018), dowel(on(front, heel, 0.86).add(V(0, 0.03, 0)), W + 0.034, 0.011));
  // the sling: round the top bar, down in a long belly, up and round the front bar; its middle hangs lower than its hems
  const long = 1.42, wide = 0.45, R = 0.0185, wrap = 0.075;
  const hang = (u, v) => {
    const x = (v - 0.5) * wide, across = 1 - (2 * v - 1) ** 2;
    if (u < wrap) { const a = -0.6 + (u / wrap) * (PI * 1.15); return V(x, top.y + Math.cos(a) * R, top.z - Math.sin(a) * -R); }
    if (u > 1 - wrap) { const a = -1.9 + ((u - 1 + wrap) / wrap) * (PI * 1.25); return V(x, front.y + Math.cos(a) * R, front.z + Math.sin(a) * R); }
    const t = (u - wrap) / (1 - 2 * wrap), a = V(0, top.y - 0.010, top.z + R), b = V(0, front.y + 0.006, front.z - R), p = a.lerp(b, t);
    const belly = 4 * t * (1 - t) * (1 + 0.34 * (2 * t - 1)), pull = Math.exp(-t / 0.10) + Math.exp(-(1 - t) / 0.10);
    p.y -= belly * (0.395 + 0.016 * across); p.z -= belly * 0.085;
    p.y += 0.0035 * pull * Math.sin(v * 41 + 2 * Math.sin(v * 9)); p.x = x * (1 - 0.035 * belly);
    return p;
  };
  cloth.push(sheet(hang, long, wide, 120, 26, { id: CLOTH.sling, tint }));
  if (towel) {
    // thrown over the top bar: folds that gather at the bar and open as they fall, one end longer than the other
    const drape = (u, v) => {
      const s = (u - 0.42) * 1.15, down = Math.abs(s), side = s < 0 ? -1 : 1, x0 = (v - 0.5) * (0.36 + 0.05 * down) + 0.02 + 0.03 * s;
      const fall = THREE.MathUtils.smoothstep(down, 0.02, 0.28), folds = Math.sin(v * 15 + 1.3 * Math.sin(v * 6 + s * 2) + s * 1.7) * 0.020 + Math.sin(v * 31 + s * 5) * 0.006;
      if (down < 0.06) { const a = (s / 0.06) * 1.45; return V(x0, top.y + Math.cos(a) * 0.026 + 0.004 * Math.sin(v * 24), top.z + Math.sin(a) * 0.026); }
      if (side < 0) return V(x0, top.y + 0.003 - (down - 0.06) * 0.985, top.z - 0.026 - 0.012 * fall - (folds + 0.012) * fall * 0.9 + 0.045 * down);
      const t = Math.min(0.93, wrap + ((down - 0.02) / long)), q = hang(t, 0.5), r = hang(t + 0.004, 0.5).sub(q).normalize(), n = V(0, r.z, -r.y);
      return V(x0, q.y, q.z).addScaledVector(n, -(0.012 + (folds + 0.021) * fall * 0.75) * Math.sign(n.y || 1) * -1);
    };
    cloth.push(sheet(drape, 1.15, 0.38, 110, 72, { id: CLOTH.towel, tint: towel }));
  }
  return { wood, cloth, brass };
}

/** The bathers' hourglass, as tall as a stool is: { wood, brass, glass, sand }. */
function hourglass() {
  const N = 0.615, bulb = (y) => { const s = Math.abs(y - N) / 0.49; return 0.0115 + 0.197 * Math.sin(Math.min(1, s * 1.28) * PI / 2) ** 1.7 - (s > 0.9 ? 0.09 * ((s - 0.9) / 0.1) ** 2 : 0); };
  const run = (a, b, n, pad = 0) => Array.from({ length: n + 1 }, (_, i) => { const y = a + (b - a) * (i / n); return [Math.max(0.001, bulb(y) - pad), y]; });
  const plate = (y) => turned([[0, y], [0.300, y], [0.315, y + 0.006], [0.320, y + 0.016], [0.312, y + 0.026], [0.296, y + 0.032], [0.296, y + 0.040], [0.302, y + 0.048], [0.292, y + 0.058], [0.24, y + 0.062], [0, y + 0.062]], { seg: 64 });
  const post = [[0, 0.060], [0.024, 0.060], [0.024, 0.075], [0.014, 0.082], [0.011, 0.10], [0.017, 0.118], [0.011, 0.136], [0.0105, 0.30], [0.013, 0.52], [0.019, 0.585], [0.014, 0.605], [0.021, 0.615], [0.014, 0.625], [0.019, 0.645], [0.013, 0.71], [0.0105, 0.93], [0.011, 1.094], [0.017, 1.112], [0.011, 1.13], [0.014, 1.148], [0.024, 1.155], [0.024, 1.17], [0, 1.17]];
  return {
    wood: [plate(0), put(plate(0), [0, 1.23, 0], { x: PI })],
    brass: [0.4, 2.5, 4.6].map((a) => put(turned(post, { seg: 18 }), [Math.cos(a) * 0.262, 0, Math.sin(a) * 0.262])),
    glass: [turned(run(0.066, 1.164, 90), { seg: 56 }), put(turned([[0.026, -0.02], [0.030, -0.012], [0.030, 0.012], [0.026, 0.02]], { seg: 24 }), [0, N, 0])],
    sand: [
      turned([[0, 0.070], ...run(0.070, 0.215, 12, 0.004), [0.170, 0.248], [0.11, 0.300], [0.05, 0.348], [0.012, 0.372], [0, 0.374]], { seg: 48 }),
      turned([...run(0.622, 0.845, 26, 0.004), [bulb(0.845) * 0.7, 0.822], [bulb(0.845) * 0.35, 0.786], [0.01, 0.764], [0, 0.762]], { seg: 48 }),
      turned([[0.0034, 0.372], [0.0026, 0.5], [0.0034, 0.622]], { seg: 8 }),
    ],
  };
}

/** A swan-neck tap on its flange, its spout toward -x. */
function tap() {
  const Z = V(0, 0, 1), neck = [V(0, 0, 0), V(0, 0.16, 0), V(0, 0.34, 0), V(-0.035, 0.465, 0), V(-0.13, 0.525, 0), V(-0.235, 0.475, 0), V(-0.262, 0.385, 0)];
  const out = [
    turned([[0, 0], [0.046, 0], [0.048, 0.006], [0.040, 0.012], [0.026, 0.018], [0.022, 0.040], [0.026, 0.048], [0.026, 0.056], [0.017, 0.064], [0, 0.065]], { seg: 32 }),
    rod(neck, [0.0135, 0.0135, 0.0135, 0.0135, 0.0135, 0.0135, 0.0135], { axis: Z, nu: 70, nv: 18 }),
    put(turned([[0.0125, -0.022], [0.019, -0.022], [0.020, -0.018], [0.020, 0.004], [0.0165, 0.010], [0.0135, 0.012]], { seg: 24 }), [-0.264, 0.385, 0], { z: -0.14 }),
  ];
  for (const e of [-1, 1]) {
    out.push(put(turned([[0, 0], [0.013, 0], [0.013, 0.05], [0.019, 0.056], [0.019, 0.070], [0.012, 0.080], [0, 0.082]], { seg: 20 }), [0, 0.105, 0], { x: e * PI / 2 }));
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.35 * e; out.push(rod([V(0, 0.105, e * 0.064), V(Math.cos(a) * 0.024, 0.105 + Math.sin(a) * 0.024, e * 0.066), V(Math.cos(a) * 0.044, 0.105 + Math.sin(a) * 0.044, e * 0.066), V(Math.cos(a) * 0.050, 0.105 + Math.sin(a) * 0.050, e * 0.066)], [0.0055, 0.0055, 0.0082, 0.001], { axis: V(0, 0, 1), nu: 12, nv: 10 })); }
  }
  return out.map((g) => put(g, [0.655, 1.142, 0]));
}

/** A pool slide: a moulded sole and a broad strap. */
function slipper(tint, insole, e = 1) {
  const s = new THREE.Shape(), foot = [[-0.132, 0], [-0.118, 0.034], [-0.06, 0.036], [0, 0.036], [0.06, 0.047], [0.108, 0.042], [0.138, 0.012], [0.136, -0.018], [0.10, -0.043], [0.03, -0.045], [-0.05, -0.036], [-0.118, -0.034]];
  s.setFromPoints(new THREE.CatmullRomCurve3(foot.map(([x, y]) => V(x, y * e, 0)), true).getPoints(70).map((p) => new THREE.Vector2(p.x, p.y)));
  const sole = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 40 }).rotateX(-PI / 2).translate(0, 0.004, 0);
  const g = new THREE.PlaneGeometry(1, 1, 8, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i), a = (p.getY(i) + 0.5) * PI, lift = 1 - 0.18 * (t + 0.5);
    p.setXYZ(i, 0.042 + t * (0.082 - 0.016 * Math.sin(a)) + 0.006, 0.016 + Math.sin(a) ** 0.8 * 0.050 * lift, Math.cos(a) * (0.053 + 0.002 * Math.sin(a * 2)));
  }
  g.computeVertexNormals();
  const under = g.clone(), u = under.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < u.count; i++) u.setXYZ(i, u.getX(i) - n.getX(i) * 0.0035, u.getY(i) - n.getY(i) * 0.0035, u.getZ(i) - n.getZ(i) * 0.0035);
  return [part(sole, { id: 0.62, tint }), part(new THREE.ShapeGeometry(s, 40).rotateX(-PI / 2).scale(0.93, 1, 0.88).translate(0, 0.0247, 0), { id: 0.85, tint: insole }), part(g, { id: 0.42, tint }), part(under, { id: 0.6, tint: insole })];
}

/** A bird bath laid in glazed mosaic: each course of tiles is a hoop of its own, with its own whole number of tiles. */
function birdBath(high, wide) {
  const s = wide / 0.72, f = high / 1.15, outline = [[0.34, 0], [0.335, 0.03], [0.30, 0.10], [0.262, 0.22], [0.235, 0.36], [0.222, 0.50], [0.228, 0.64], [0.262, 0.76], [0.34, 0.85], [0.46, 0.925], [0.58, 0.985], [0.68, 1.045], [0.715, 1.10], [0.72, 1.135], [0.705, 1.15], [0.665, 1.15], [0.645, 1.135], [0.60, 1.085], [0.50, 1.045], [0.36, 1.018], [0.20, 1.005], [0.03, 1.0]];
  const line = new THREE.CatmullRomCurve3(outline.map(([r, y]) => V(r * s, y * f, 0)), false, 'chordal'), courses = Math.round(line.getLength() / 0.046), at = line.getSpacedPoints(courses), out = [];
  for (let i = 0; i < courses; i++) {
    const [a, b] = [at[i], at[i + 1]], n = Math.max(3, Math.round((PI * (a.x + b.x)) / 0.048));
    out.push(part(new THREE.LatheGeometry([new THREE.Vector2(Math.max(0.0005, a.x), a.y), new THREE.Vector2(Math.max(0.0005, b.x), b.y)], Math.max(48, n)), { id: n, grain: (x, y, z, u, v) => [u * n, v, i] }));
  }
  return out;
}

/** A thick towel rolled up along x: the cloth, and at each end the coiled edge of it. */
function rolledTowel(tint, long = 0.36) {
  const turns = 4.6, pile = 0.0112, at = (u, x, out = 0) => {
    const a = u * turns * PI * 2, r = (0.004 + pile * (u * turns + out)) * (1 + 0.03 * Math.sin((x / long + 0.5) * 9));
    return V(x, 0.061 + Math.sin(a) * r, Math.cos(a) * r);
  }, look = { id: CLOTH.towel, tint };
  const hem = (e) => sheet((u, w) => at(u, e * (long / 2 + 0.005 * Math.sin(PI * Math.min(1, Math.max(0, w)))), e > 0 ? 1 - w : w), 1.0, 0.012, 200, 6, look);
  return [sheet((u, v) => at(u, (v - 0.5) * long, 1), 1.0, 0.6, 200, 26, look), hem(-1), hem(1)];
}

/** A bath towel someone put down over a bench: across the seat and off its front, one corner turned back. */
function laidTowel(tint, drop = 0.27) {
  const wide = 0.40, seat = 0.34, long = seat + drop + 0.05, at = (u, v) => {
    const s = u * long, x = (v - 0.5) * wide, over = s - seat, turn = Math.min(1, Math.max(0, over / 0.06)), a = turn * PI * 0.5, r = 0.046, q = Math.abs((s - 0.15) / 0.2075), dome = 0.040 * Math.max(0, 1 - q ** 4); // the cushion under it
    const z = over < 0 ? s - seat : Math.sin(a) * r, y = over < 0 ? 0 : -(1 - Math.cos(a)) * r - Math.max(0, over - 0.06);
    const rumple = 0.010 * Math.sin(x * 23 + s * 6) * Math.sin(s * 13 + 1) + 0.007 * Math.sin(x * 47 + s * 19), hang = 0.016 * Math.sin(x * 21 + 1) * turn * Math.min(1, over / 0.2);
    return V(x * (1 - 0.05 * turn) + 0.05 * s + 0.012 * Math.sin(s * 9), y + dome + 0.010 + Math.max(0, rumple) * (1 - turn) + 0.004 * x, z + hang + 0.004 * turn);
  };
  return [sheet(at, long, wide, 70, 44, { id: CLOTH.towel, tint })];
}

// sake flask and cup, turned
const FLASK = [[0, 0], [0.034, 0], [0.041, 0.010], [0.044, 0.045], [0.038, 0.082], [0.018, 0.112], [0.0145, 0.128], [0.021, 0.146], [0.0185, 0.1465], [0.012, 0.128], [0, 0.120]], CUP = [[0, 0.006], [0.017, 0.006], [0.017, 0], [0.021, 0], [0.021, 0.006], [0.029, 0.020], [0.032, 0.040], [0.030, 0.041], [0.026, 0.021], [0, 0.012]];

const YUZUS = [[-0.20, -0.12, 0.060], [-0.08, -0.17, 0.056], [-0.27, 0.01, 0.058], [-0.13, 0.02, 0.063], [-0.21, 0.14, 0.055], [-0.155, -0.055, 0.056, 0.062]]; // x, z, radius, height it lies at
/** A round cypress tray afloat, 0.9 m across, with what the bathers sent for: { wood, plain }. Coopered, as a bath pail is: a
 * ring of upright staves, each its own piece of wood, about a floor of four boards. */
function bathTray() {
  const pale = [2.3, 2.75, 3.1], wood = [], plain = [];
  wood.push(put(part(new THREE.CylinderGeometry(0.43, 0.43, 0.018, 96), { id: ++pieces, tint: pale }), [0, -0.0185, 0]));
  const rim = [[0.418, -0.034], [0.452, -0.034], [0.458, -0.028], [0.458, 0.040], [0.452, 0.047], [0.432, 0.047], [0.426, 0.040], [0.420, -0.024], [0.418, -0.034]].map(([r, y]) => new THREE.Vector2(r, y)), STAVES = 26, turn = (2 * PI) / STAVES;
  for (let k = 0; k < STAVES; k++) {
    const a = (k + 0.5) * turn, [sin, cos] = [Math.sin(a), Math.cos(a)], shade = 0.93 + 0.14 * ((k * 0.618) % 1);
    wood.push(part(new THREE.LatheGeometry(rim, 4, k * turn + 0.0011, turn - 0.0022), { id: ++pieces, tint: pale.map((c) => c * shade), grain: (x, y, z) => [y + k * 0.31, x * cos - z * sin, x * sin + z * cos - 0.31] }));
  }
  wood.push(turned([[0.422, -0.032], [0.4555, -0.032], [0.4555, 0.041], [0.450, 0.0445], [0.434, 0.0445], [0.4285, 0.039], [0.422, -0.032]], { seg: 96, tint: [0.30, 0.26, 0.22] })); // what shows in the joints
  // the floor's boards, darker where something stands on them
  const stands = [[0.20, -0.06, 0.040], [0.29, 0.07, 0.022], [0.12, 0.10, 0.022], ...YUZUS.map(([x, z, r, y]) => [x, z, y ? 0 : r * 0.55])], WIDE = 0.852 / 4;
  for (let k = 0; k < 4; k++) {
    const g = new THREE.PlaneGeometry(1, 1, 48, 14).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = -0.426 + (k + 0.5 + p.getZ(i) * 0.994) * WIDE; p.setXYZ(i, 2 * p.getX(i) * Math.sqrt(Math.max(0, 0.426 ** 2 - z * z)), -0.007, z); }
    const board = part(g, { id: ++pieces, tint: pale.map((c) => c * (0.95 + 0.1 * ((k * 0.618) % 1))) }), at = board.attributes.position, tint = board.attributes.tint;
    for (let i = 0; i < at.count; i++) { let lit = 1; for (const [x, z, r] of stands) { const near = r ? Math.min(1, Math.max(0, (Math.hypot(at.getX(i) - x, at.getZ(i) - z) - r * 0.7) / (r * 0.6 + 0.022))) : 1; lit *= 1 - 0.62 * (1 - near) ** 2; } tint.setXYZ(i, tint.getX(i) * lit, tint.getY(i) * lit, tint.getZ(i) * lit); }
    wood.push(board);
  }
  const glaze = 0xe9e6da, set = (g, x, z, y = -0.007) => plain.push(put(g, [x, y, z]));
  set(turned(thrown(FLASK), { seg: 48, id: 0.16, tint: glaze }), 0.20, -0.06);
  for (const [x, z] of [[0.29, 0.07], [0.12, 0.10]]) {
    set(turned(thrown(CUP), { seg: 40, id: 0.18, tint: 0x3d6f86 }), x, z);
    set(turned([[0, 0.030], [0.028, 0.030]], { seg: 40, id: 0.09, tint: 0xcfc79a }), x, z);
  }
  // yuzu: squat, dimpled at the stalk
  YUZUS.forEach(([x, z, r, y = 0], i) => {
    const skin = Array.from({ length: 21 }, (_, k) => { const a = (k / 20) * PI; return [Math.sin(a) * r, r * 0.86 * (1 - Math.cos(a)) - 0.012 * Math.exp(-(((PI - a) / 0.28) ** 2))]; });
    plain.push(put(turned(skin, { seg: 40, id: YUZU, tint: [0xf0b21a, 0xf3bd2a, 0xe9a614][i % 3] }), [x, y - 0.007, z], { x: 0.5 * Math.sin(i * 2.3), z: 0.45 * Math.cos(i * 1.9) }));
    plain.push(put(turned([[0, 0], [0.005, 0], [0.004, 0.005], [0, 0.006]], { seg: 8, id: 0.8, tint: 0x4d5a22 }), [x + 0.02 * Math.cos(i * 1.9), y + r * 1.62, z + 0.02 * Math.sin(i * 2.3)]));
  });
  return { wood, plain };
}

/** A low slatted table with what someone was having. */
function sideTable() {
  const wood = [], top = 0.43;
  for (let i = 0; i < 6; i++) wood.push(bar(V(-0.28, top, -0.19 + i * 0.076), V(0.28, top, -0.19 + i * 0.076), 0.018, 0.066, { ease: 0.004 }));
  for (const x of [-0.21, 0.21]) wood.push(bar(V(x, top - 0.024, -0.215), V(x, top - 0.024, 0.215), 0.030, 0.026));
  for (const x of [-1, 1]) for (const z of [-1, 1]) wood.push(bar(V(x * 0.212, top - 0.01, z * 0.175), V(x * 0.245, 0.002, z * 0.205), 0.030, 0.030, { up: V(1, 0, 0) }));
  const y = top + 0.0095, d = [0.13, y, 0.05];
  const drink = [put(turned([[0, 0.012], [0.0265, 0.012], [0.0325, 0.105], [0, 0.105]], { seg: 28, id: 0.12, tint: 0xf0602c }), d)];
  drink.push(put(rod([V(0, 0.016, 0), V(0.012, 0.10, 0), V(0.024, 0.185, 0), V(0.05, 0.205, 0)], [0.0032, 0.0032, 0.0032, 0.0032], { id: 0.35, tint: 0xf4efe2 }), [d[0] - 0.012, y, d[2]], { y: 0.7 }));
  drink.push(put(turned([[0, -0.003], [0.027, -0.003], [0.029, 0], [0.027, 0.003], [0, 0.003]], { seg: 32, id: 0.4, tint: 0xf6b81c }), [d[0] + 0.036, y + 0.128, d[2] + 0.004], { x: 0.3, z: 1.25 }));
  const bottle = [[0, 0], [0.026, 0], [0.028, 0.004], [0.028, 0.100], [0.024, 0.116], [0.013, 0.124], [0.013, 0.128]], cap = [[0.0155, 0.126], [0.0155, 0.150], [0.013, 0.153], [0, 0.153]];
  const lotion = [put(turned(bottle, { seg: 28, id: 0.3, tint: 0xf5a21a }), [-0.17, y, -0.09]), put(turned(cap, { seg: 28, id: 0.35, tint: 0xf4efe2 }), [-0.17, y, -0.09]), put(turned([[0.0283, 0.030], [0.0284, 0.078]], { seg: 28, id: 0.45, tint: 0xf4efe2 }), [-0.17, y, -0.09])];
  // a paperback left open on its face
  const leaf = (e, r, tint) => put(part(new RoundedBoxGeometry(0.105, r, 0.17, 1, 0.0008), { id: 0.8, tint }), [-0.02 + e * 0.047, y + 0.030, -0.03], { z: -e * 0.50 });
  const book = [leaf(1, 0.003, 0x1f6f78), leaf(-1, 0.003, 0x1f6f78), ...[1, -1].map((e) => put(part(new RoundedBoxGeometry(0.098, 0.010, 0.162, 1, 0.001), { id: 0.9, tint: 0xe9dfc6 }), [-0.02 + e * 0.045, y + 0.0235, -0.03], { z: -e * 0.50 }))];
  return { wood, plain: [...drink, ...lotion, ...book], glass: [put(turned([[0, 0.001], [0.029, 0.001], [0.030, 0.004], [0.0365, 0.134], [0.0368, 0.136], [0.0350, 0.136], [0.0285, 0.010], [0, 0.010]], { seg: 36 }), d)] };
}

// ---- what they are made of
const near = (size) => float(1).sub(smoothstep(size * 0.35, size, length(fwidth(attribute('grain', 'vec4').xyz))));

/** Oiled teak, gone silver where the sun and the rain get at it. */
function timber() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Teak', metalness: 0 }), g = attribute('grain', 'vec4'), p = g.xyz, id = g.w;
  const own = (k) => fract(sin(id.mul(k)).mul(4375.85));
  const look = Fn(() => {
    const pith = vec2(own(12.9).mul(0.07).add(0.015), own(78.2).mul(0.06).sub(0.03)), sway = vec2(noise(vec3(p.x.mul(1.9), id.mul(3.1), 1)), noise(vec3(p.x.mul(1.9), id.mul(3.1), 7))).mul(0.012);
    const r = length(p.yz.add(pith).add(sway)).mul(230).add(noise(vec3(p.x.mul(2.2), p.y.mul(24), p.z.mul(24).add(id))).mul(1.1)), w = fwidth(r);
    const ring = mix(smoothstep(0.05, 0.80, fract(r)).mul(float(1).sub(smoothstep(0.88, 0.99, fract(r)))), float(0.42), smoothstep(0.25, 0.8, w));
    const pores = noise(vec3(p.x.mul(26), p.y.mul(620), p.z.mul(620))).mul(near(0.004));
    const c = mix(vec3(0.300, 0.150, 0.062), vec3(0.115, 0.047, 0.019), ring.mul(0.75).add(pores.mul(0.35)).add(0.1)).mul(own(39.4).mul(0.42).add(0.80)).toVar();
    const bare = smoothstep(-0.10, 0.55, noise(positionWorld.mul(2.7)).add(noise(positionWorld.mul(9)).mul(0.4))).mul(smoothstep(0.1, 0.9, normalWorldGeometry.y));
    c.assign(mix(c, vec3(0.215, 0.195, 0.165).mul(float(1).sub(ring.mul(0.45))), bare.mul(0.62)));
    c.mulAssign(attribute('tint', 'vec3'));
    c.mulAssign(mix(float(0.55), float(1), smoothstep(0.0, 0.14, fract(positionWorld.y.add(2.1).div(2.1)).mul(2.1)))); // feet stand in the wet
    return vec4(c, float(0.46).add(ring.mul(0.10)).add(bare.mul(0.28)).add(pores.mul(0.2)));
  })().toVar();
  m.colorNode = look.xyz; m.roughnessNode = clamp(look.w, 0.3, 0.95);
  m.normalNode = normalView.add(vec3(noise(vec3(p.x.mul(20), p.y.mul(420), p.z.mul(420))), noise(vec3(p.x.mul(20), p.y.mul(420), p.z.mul(420).add(9))), 0).mul(near(0.005)).mul(0.16)).normalize();
  return m;
}

/** Brass that hands have kept bright, brown and a little green where they do not reach. */
function brassy() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Brass_Handled', metalness: 1 }), p = positionWorld;
  const dull = smoothstep(-0.05, 0.5, noise(p.mul(9)).add(noise(p.mul(37)).mul(0.5))).toVar(), green = smoothstep(0.38, 0.62, noise(p.mul(21)).add(noise(p.mul(6)).mul(0.5)));
  m.colorNode = mix(mix(vec3(0.80, 0.56, 0.24), vec3(0.34, 0.19, 0.075), dull.mul(0.8)), vec3(0.10, 0.22, 0.16), green.mul(0.55));
  m.roughnessNode = float(0.17).add(dull.mul(0.24)).add(green.mul(0.3)); m.metalnessNode = float(1).sub(green.mul(0.6));
  return m;
}

/** Canvas (id 1): woven stripes. Terry (id 2): looped pile with a woven band near each end. */
function cloth(sunDir) {
  const m = new THREE.MeshPhysicalNodeMaterial({ name: 'M_Cloth', metalness: 0, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.55, sheenColor: 0xfff4e2 });
  const g = attribute('grain', 'vec4'), p = g.xyz, terry = smoothstep(1.4, 1.6, g.w), dye = attribute('tint', 'vec3'), cream = vec3(0.74, 0.66, 0.52);
  const band = (x, a, b) => { const w = fwidth(x).add(1e-5); return smoothstep(float(a).sub(w), float(a).add(w), x).mul(float(1).sub(smoothstep(float(b).sub(w), float(b).add(w), x))); };
  const threads = sin(p.x.mul(5200)).mul(sin(p.y.mul(5200))).mul(near(0.0011)), loops = noise(vec3(p.xy.mul(520), 3)).mul(near(0.004)), tufts = noise(vec3(p.xy.mul(150), 5));
  const ink = Fn(() => {
    const s = fract(p.y.add(0.0225).div(0.09)).mul(0.09), sling = mix(cream, dye, max(band(s, 0.022, 0.068), max(band(s, 0.008, 0.013), band(s, 0.077, 0.082))));
    const pile = mix(dye, cream, max(band(p.z, 0.085, 0.125), max(band(p.z, 0.068, 0.075), band(p.z, 0.135, 0.142))));
    const c = mix(sling.mul(threads.mul(0.22).add(1)), pile.mul(loops.mul(0.55).add(tufts.mul(0.16)).add(0.92)), terry).toVar();
    const used = smoothstep(0.0, 0.7, noise(positionWorld.mul(4.1)).add(noise(positionWorld.mul(13)).mul(0.35))); // damp and handled
    return c.mul(mix(vec3(1), vec3(0.70, 0.66, 0.60), used.mul(0.7)));
  })().toVar();
  m.colorNode = ink; m.roughnessNode = float(0.86).add(terry.mul(0.1));
  m.normalNode = normalView.add(vec3(noise(vec3(p.xy.mul(430), 1)), noise(vec3(p.xy.mul(430), 8)), 0).mul(near(0.0045)).mul(mix(float(0.14), float(0.75), terry))).normalize();
  letLightThrough(m, { ink, share: 0.30, bulk: 0.05, sunDir, sheen: true });
  return m;
}

function sandy() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Hour_Sand', roughness: 0.95, metalness: 0 }), p = positionWorld;
  m.colorNode = vec3(0.66, 0.46, 0.26).mul(noise(p.mul(520)).mul(0.5).add(noise(p.mul(60)).mul(0.12)).add(1));
  return m;
}

/** Small glazed tiles, each its own green, a little crooked, in grey grout that has gone dark. */
function mosaic() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Mosaic', metalness: 0 }), g = attribute('grain', 'vec4'), cell = vec2(floor(g.x), floor(g.z.add(0.5))), f = vec2(fract(g.x), g.y);
  const own = (k) => fract(sin(dot(cell, vec2(127.1, 311.7)).add(g.w.mul(k)).add(k)).mul(43758.5)), w = fwidth(g.x).max(fwidth(g.y)).max(0.001), far = smoothstep(0.25, 0.7, w);
  const e = min(min(f.x, float(1).sub(f.x)), min(f.y, float(1).sub(f.y))).add(noise(positionWorld.mul(90)).mul(0.012)), tile = mix(smoothstep(float(0.045).sub(w), float(0.045).add(w), e), float(0.86), far).toVar();
  const glaze = mix(mix(vec3(0.004, 0.075, 0.045), vec3(0.016, 0.190, 0.115), own(1.3)), vec3(0.010, 0.105, 0.135), smoothstep(0.72, 0.9, own(2.9))).mul(noise(positionWorld.mul(31)).mul(0.35).add(1));
  const missing = step(0.985, own(7.7)); // one here and there has come away
  m.colorNode = mix(vec3(0.060, 0.056, 0.048).mul(noise(positionWorld.mul(50)).mul(0.4).add(1)), glaze, tile.mul(float(1).sub(missing)));
  m.roughnessNode = mix(float(0.9), float(0.09).add(noise(positionWorld.mul(12)).mul(0.06)).max(0.05), tile.mul(float(1).sub(missing)));
  m.normalNode = normalView.add(vec3(own(4.1).sub(0.5), own(5.7).sub(0.5), 0).mul(0.11).mul(float(1).sub(far))).normalize();
  return m;
}

/** A dishful of water: what it mirrors, and a breath of ripples from the drip. */
function stillWater() {
  const m = clearSurface({ side: THREE.DoubleSide }, 'M_Dish_Water', edge().mul(0.5).add(0.10), vec3(0.02, 0.05, 0.05));
  const p = positionWorld;
  m.normalNode = cameraViewMatrix.mul(vec4(vec3(noise(vec3(p.xz.mul(9), 2)), 14, noise(vec3(p.xz.mul(9), 7))).normalize(), 0)).xyz.normalize();
  return m;
}

/** Moulded, printed or poured: the piece's id is how rough it is. */
function plain() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Small_Things', metalness: 0, side: THREE.DoubleSide });
  const pores = noise(positionLocal.mul(210)).mul(near(0.004)).mul(select(abs(attribute('grain', 'vec4').w.sub(YUZU)).lessThan(0.005), 1, 0));
  m.colorNode = attribute('tint', 'vec3').mul(pores.mul(0.16).add(1)); m.normalNode = normalView.add(vec3(pores, noise(positionLocal.mul(210).add(7)).mul(pores.abs().sign()), 0).mul(0.22)).normalize();
  m.roughnessNode = clamp(attribute('grain', 'vec4').w.add(noise(positionWorld.mul(40)).mul(0.08)), 0.08, 1);
  return m;
}

/** Where a wet duck walked from the pool to a chair: webbed prints, left and right, drying behind it. */
function footprints(from, to) {
  const web = new THREE.Shape([[0, -0.014], [0.006, -0.006], [0.026, 0.026], [0.012, 0.021], [0.001, 0.036], [-0.010, 0.021], [-0.025, 0.027], [-0.006, -0.006]].map(([x, y]) => new THREE.Vector2(x, y)));
  const foot = new THREE.ShapeGeometry(web).rotateX(-PI / 2), way = to.clone().sub(from), n = Math.floor(way.length() / 0.085), fade = new Float32Array(n);
  const m = new THREE.MeshBasicNodeMaterial({ name: 'M_Wet_Print', transparent: true, depthWrite: false, color: 0x0a0503, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  m.opacityNode = attribute('fade', 'float').mul(noise(positionWorld.mul(60)).mul(0.25).add(0.85));
  const mesh = new THREE.InstancedMesh(foot, m, n), o = new THREE.Object3D(), side = V(way.z, 0, -way.x).normalize();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), sway = 0.14 * Math.sin(t * 5.2), e = i % 2 ? 1 : -1;
    o.position.copy(from).addScaledVector(way, t).addScaledVector(side, sway + e * 0.030); o.position.y += 0.003;
    o.rotation.y = Math.atan2(-way.x, -way.z) + 0.55 * Math.cos(t * 5.2) * 0.3 + e * 0.22; o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix); fade[i] = 0.62 * (1 - 0.75 * t);
  }
  foot.setAttribute('fade', new THREE.InstancedBufferAttribute(fade, 1));
  mesh.name = 'Wet_Duck_Prints'; mesh.raycast = () => {};
  return mesh;
}

/** Everything in its place: { wood, brass, cloth, sand, plain, glass } lists of parts. Pure; no GPU needed. */
export function furniture() {
  pieces = 0;
  const all = { wood: [], brass: [], cloth: [], sand: [], plain: [], glass: [], mosaic: [], water: [] };
  const place = (set, at, yaw = 0) => { for (const [k, list] of Object.entries(set)) all[k].push(...list.map((g) => put(g, at, { y: yaw }))); };
  place(deckChair({ tint: 0x0f7a5c, towel: 0xe0912a }), [6.45, 0, -9.35], -0.16);
  place(deckChair({ tint: 0x0f7a5c }), [2.75, 0, -9.35], 0.20);
  place(sideTable(), [5.42, 0, -9.42], 0.12);
  place(hourglass(), [11.4, 0, 4.6]);
  place({ mosaic: birdBath(1.15, 0.72), brass: tap(), water: [turned([[0.0005, 1.082], [0.35, 1.082], [0.600, 1.082]], { seg: 48 })] }, [14.6, 0, -4.4]);
  place({ mosaic: birdBath(0.82, 0.68), water: [turned([[0.0005, 0.770], [0.3, 0.770], [0.565, 0.770]], { seg: 48 })] }, [14.8, 0, 0.8]);
  place({ plain: slipper(0x24425f, 0x8b8f92, 1) }, [6.02, 0, -8.46], 1.9); place({ plain: slipper(0x24425f, 0x8b8f92, -1) }, [6.20, 0, -8.36], 1.35);
  place({ plain: slipper(0xb9502f, 0xc9b89a, 1) }, [10.35, 0, -9.05], -1.2); place({ plain: slipper(0xb9502f, 0xc9b89a, -1) }, [10.47, 0, -9.20], -1.75);
  // round the hearth: a towel on a bench, slides by it, a flask and two cups on the kerb; at the bath house's steps, what was slipped off
  const low = -2.1, seat = low + 0.40 + 0.108;
  place({ cloth: laidTowel(0xd9cfb8) }, [HEARTH.x + 0.42, low + 0.475, HEARTH.z + 2.468], 0.022); place({ cloth: rolledTowel(0x2f6f96) }, [HEARTH.x - 2.20, seat - 0.004, HEARTH.z + 0.42], 1.75);
  place({ plain: slipper(0x2c5a4a, 0xb9a98a, 1) }, [HEARTH.x - 0.42, low, HEARTH.z + 2.68], 1.45); place({ plain: slipper(0x2c5a4a, 0xb9a98a, -1) }, [HEARTH.x - 0.27, low, HEARTH.z + 2.80], 1.95);
  place({ plain: [turned(thrown(FLASK), { seg: 48, id: 0.16, tint: 0x9fb3a0 })] }, [HEARTH.x + 1.38, low + 0.27, HEARTH.z + 0.62]); for (const [x, z] of [[1.36, 0.80], [1.43, 0.47]]) place({ plain: [turned(thrown(CUP), { seg: 40, id: 0.18, tint: 0x9fb3a0 }), turned([[0, 0.030], [0.028, 0.030]], { seg: 40, id: 0.09, tint: 0xcfc79a })] }, [HEARTH.x + x, low + 0.27, HEARTH.z + z]);
  for (const [x, z, yaw, tint, sole] of [[-14.78, 4.86, 1.62, 0x24425f, 0x8b8f92], [-14.10, 4.80, 1.50, 0xb9502f, 0xc9b89a]]) for (const e of [-1, 1]) place({ plain: slipper(tint, sole, e) }, [x + e * 0.062, 0, z + e * 0.018 * (x + 14.4)], yaw + e * 0.06);
  // rolled towels left on the bench
  place({ cloth: rolledTowel(0x2f6f96) }, [10.62, 0.472, -9.93], PI / 2 + 0.05); place({ cloth: rolledTowel(0xd9cfb8) }, [10.755, 0.472, -9.92], PI / 2 - 0.04);
  place({ cloth: rolledTowel(0xa8452f) }, [10.69, 0.576, -9.925], PI / 2 + 0.02);
  return all;
}

/** Clears away the modelled furniture and sets out ours; `afloat`: the group whose members ride the water. */
export function furnish(root, scene, sunDir, afloat) {
  const spots = [[6.6, -9.5, 0.95], [2.6, -9.5, 0.95], [4.6, -9.56, 0.8], [-1.8, -9.85, 1.25], [11.2, -9.85, 1.25], [11.4, 4.6, 0.6]];
  cutOut(root, 'L05_Sanctuary_Vignette_Props', (p, material) => p.y > -0.1 && (spots.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r) || (/Brass|Tile/.test(material) && p.x > 13.5)));
  const stuff = { wood: timber, brass: brassy, cloth: () => cloth(sunDir), sand: sandy, plain, mosaic, glass: () => glass({ name: 'M_Clear_Glass', side: THREE.DoubleSide }), water: stillWater }, group = new THREE.Group();
  group.name = 'Terrace_Furniture';
  for (const [k, list] of Object.entries(furniture())) {
    const mesh = new THREE.Mesh(mergeGeometries(list), stuff[k]());
    mesh.name = `Furniture_${k}`; mesh.castShadow = k !== 'glass' && k !== 'water'; mesh.receiveShadow = true; mesh.raycast = () => {};
    group.add(mesh); if (mesh.castShadow && mesh.geometry.attributes.position.count > 9000) coarsen(mesh);
  }
  group.add(footprints(V(5.0, 0, -6.95), V(6.35, 0, -8.75)), footprints(V(-4.45, -2.1, 13.7), V(-6.0, -2.1, 14.9)));
  const tray = new THREE.Group(), at = [-3.6, -0.052, -1.8];
  cutOut(root, 'L05_Pool_Toys', (p) => p.y > -0.3 && Math.hypot(p.x - at[0], p.z - at[2]) < 0.75);
  for (const [k, list] of Object.entries(bathTray())) {
    const mesh = new THREE.Mesh(mergeGeometries(list), group.getObjectByName(`Furniture_${k}`).material);
    mesh.name = `Tray_${k}`; mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {};
    tray.add(mesh);
  }
  tray.name = 'Float_BathTray'; tray.userData.float = { at, yaw: 0.35, weight: 1.1 };
  afloat.add(tray);
  scene.add(group);
  return group;
}
