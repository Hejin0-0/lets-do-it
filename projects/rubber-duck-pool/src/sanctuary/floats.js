import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cross, dot, exp, float, fract, fwidth, max, mix, normalLocal, normalView, normalWorldGeometry, positionLocal, positionViewDirection, positionWorld, smoothstep,
  texture, transformNormalToView, vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { coarsen } from './lod.js';
import { whereItReaches } from './stylized-look.js';
import { noise } from './noise.js';
import { basinEdge, poolEdge } from './grounds.js';

// The pool's inflatables, blown up from welded sheets: each skin knows how far along its weld a point lies and how far from
// it, and gathers into puckers there, as vinyl does where a flat sheet is bent round a curve.

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI2 = Math.PI * 2;
const lin = (hex) => new THREE.Color(hex).toArray();
export const VINYL = { pink: 0xf2708f, blush: 0xf9a3b4, cream: 0xf4efe2, sun: 0xffc21f, mint: 0x3fc6a0, aqua: 0x35b4e0, coral: 0xff5a3c, leaf: 0x2f9a48, bark: 0xa8703c, husk: 0x7d4c26, black: 0x17151a };

/** Gathers along a weld, `s` metres along it: -1 to 1, a crease every five centimetres or so, none alike. */
const gather = (s, seed = 0) => Math.sin(s * 118 + seed) * 0.45 + Math.sin(s * 71 + seed * 2.3 + 1.7 * Math.sin(s * 23)) * 0.35 + Math.sin(s * 203 + seed * 5.1) * 0.2;

/** A closed skin. `at(u, v)` gives a point p, a point `core` inside the skin behind it, s and d (metres along the nearest
 * weld and from it) and k (how hard it puckers there). `print` picks the two inks: `stripe(u, v)` in its first half cycle
 * is `ink`, in its second `ink2`. */
export function skin(at, nu, nv, { ink, ink2 = ink, stripe = () => 0.25, matte = 0, mark = null }) {
  const n = (nu + 1) * (nv + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 4), S = new Float32Array(n * 4), A = new Float32Array(n * 3), B = new Float32Array(n * 3), K = new Float32Array(n * 3), index = [];
  const a = lin(ink), b = lin(ink2), E = 1e-3, du = V(), dv = V(), out = V(), nor = V();
  let flip = 0;
  for (let i = 0, q = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, q++) {
    const u = i / nu, v = j / nv, h = at(u, v);
    du.subVectors(at(u + E, v).p, at(u - E, v).p); dv.subVectors(at(u, v + E).p, at(u, v - E).p);
    out.subVectors(h.p, h.core).normalize(); nor.crossVectors(du, dv);
    if (nor.length() < 1e-9) nor.copy(out);
    nor.normalize();
    if (nor.dot(out) < 0) { nor.negate(); flip++; }
    h.p.toArray(P, q * 3); nor.toArray(N, q * 3); (h.t ?? du.normalize()).toArray(T, q * 4); T[q * 4 + 3] = 1;
    S.set([h.s, h.d, h.k, matte], q * 4); A.set(a, q * 3); B.set(b, q * 3);
    const m = mark?.(u, v) ?? [-1, -1];
    K.set([stripe(u, v), m[0], m[1]], q * 3);
    if (i < nu && j < nv) index.push([q, q + nv + 1, q + 1], [q + 1, q + nv + 1, q + nv + 2]);
  }
  const g = new THREE.BufferGeometry(), set = (name, data, size) => g.setAttribute(name, new THREE.BufferAttribute(data, size));
  set('position', P, 3); set('normal', N, 3); set('tangent', T, 4); set('skin', S, 4); set('ink', A, 3); set('inkTwo', B, 3); set('print', K, 3);
  g.setIndex((flip > n / 2 ? index.map(([x, y, z]) => [x, z, y]) : index).flat());
  return g;
}

/** A ring welded from two flat hoops: one weld round its outside, one, deeply gathered, round its hole. */
export function ring(R, r, look, seed = 0, fine = 1) {
  const at = (u, v) => {
    const f = u * PI2, a = v * PI2, outer = Math.cos(a) > 0, edge = Math.abs(outer ? Math.asin(Math.sin(a)) : Math.abs(Math.asin(Math.sin(a)))), d = edge * r, s = f * (outer ? R + r : R - r);
    const k = outer ? 0.22 : 1, pull = k * Math.exp(-d / (0.10 * (r / 0.2))) * (0.010 + 0.007 * gather(s, seed));
    const tube = r - pull, x = R + tube * Math.cos(a) * 1.02, y = tube * Math.sin(a) * 0.94;
    return { p: V(Math.cos(f) * x, y, Math.sin(f) * x), core: V(Math.cos(f) * R, 0, Math.sin(f) * R), s, d, k };
  };
  const lip = (e) => (u, v) => {
    const f = u * PI2, a = v * PI2, x = R + e * (r * 1.02 + 0.006) + Math.cos(a) * 0.009, wave = 0.003 * gather(f * x, seed + 3) * (e < 0 ? 2 : 0.7);
    return { p: V(Math.cos(f) * x, Math.sin(a) * 0.0016 + wave, Math.sin(f) * x), core: V(Math.cos(f) * (R + e * r), wave, Math.sin(f) * (R + e * r)), s: f * x, d: 0, k: 0 };
  };
  const lips = { ...look, mark: null };
  return [skin(at, Math.round(132 * fine), 30, look), skin(lip(1), 110, 5, lips), skin(lip(-1), 110, 5, lips), valve().rotateX(-0.5).translate(0, r * 0.80, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(2.1).multiply(new THREE.Matrix4().makeTranslation(R + r * 0.42, 0, 0)))];
}

/** A tube along a curve lying in the plane across `axis`, its radius (x) and flatness (y) running along `size`; its welds
 * run down the inside and the outside of the bends, and it creases across the inside of each. */
export function tube(points, size, axis, look, { nu = 60, nv = 22, seed = 0, crease = 1.5 } = {}) {
  const line = new THREE.CatmullRomCurve3(points), girth = new THREE.CatmullRomCurve3(size.map(([r, f = 1]) => V(r, f, 0))), length = line.getLength();
  const at = (u, v) => {
    const t = THREE.MathUtils.clamp(u, 0, 1), c = line.getPoint(t), T = line.getTangent(t), g = girth.getPoint(t), n = V().crossVectors(axis, T).normalize(), a = v * PI2;
    const bend = V().subVectors(line.getTangent(Math.min(1, t + 0.02)), line.getTangent(Math.max(0, t - 0.02))).divideScalar(0.04 * length).dot(n) * g.x;
    const inward = Math.cos(a) * Math.sign(bend), k = Math.min(1, 0.16 + crease * Math.abs(bend) * Math.max(0, inward)), s = t * length;
    const d = Math.abs(Math.asin(Math.sin(a))) * g.x, r = g.x * (1 - 0.05 * k * Math.exp(-d / 0.09) * (1 + gather(s, seed)));
    const p = c.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(axis, Math.sin(a) * r * g.y);
    return { p: p.addScaledVector(T, u - t), core: c, s, d, k, t: T };
  };
  return skin(at, nu, nv, look);
}

/** A cushion welded round its edge: `edge(f)` is its outline's radius at angle f, `thick` half its height, `quilt(f, q)`
 * thins it where the two sheets are welded together. */
export function cushion(edge, thick, look, { quilt = () => 1, nu = 84, nv = 20, seed = 0, k = 0.7 } = {}) {
  const at = (u, v) => {
    const f = u * PI2, a = v * Math.PI, q = Math.abs(Math.sin(a)) ** 0.75, R = edge(f), s = f * R, d = (1 - q) * R;
    const pull = 1 - 0.05 * k * Math.exp(-d / 0.05) * (1 + gather(s, seed));
    return { p: V(Math.cos(f) * R * q * pull, Math.cos(a) * thick * quilt(f, q), Math.sin(f) * R * q * pull), core: V(Math.cos(f) * R * q * 0.9, 0, Math.sin(f) * R * q * 0.9), s, d, k };
  };
  return skin(at, nu, nv, look);
}

/** A ball of six gores and two round caps. */
export function ball(r, inks) {
  const gore = (g) => (u, v) => {
    const f = (g + u) * (PI2 / 6), a = 0.02 + v * (Math.PI - 0.04), d = Math.min(u, 1 - u) * (PI2 / 6) * r * Math.sin(a), s = a * r;
    const pull = 1 - (0.012 + 0.006 * gather(s, g)) * Math.exp(-Math.max(d, 0) / 0.022), R = r * pull;
    return { p: V(Math.sin(a) * Math.cos(f) * R, Math.cos(a) * R, Math.sin(a) * Math.sin(f) * R), core: V(0, 0, 0), s, d: Math.max(d, 0), k: 0.55, t: V(Math.cos(a) * Math.cos(f), -Math.sin(a), Math.cos(a) * Math.sin(f)) };
  };
  const cap = (e) => (u, v) => {
    const f = u * PI2, a = v * 0.25, R = r * 1.003;
    return { p: V(Math.sin(a) * Math.cos(f) * R, e * Math.cos(a) * R, Math.sin(a) * Math.sin(f) * R), core: V(0, 0, 0), s: f * 0.25 * r, d: (0.25 - a) * r, k: 0.5 };
  };
  return [...inks.map((ink, g) => skin(gore(g), 12, 40, { ink })), skin(cap(1), 28, 4, { ink: VINYL.cream }), skin(cap(-1), 28, 4, { ink: VINYL.cream }), valve().translate(0, r * 1.0, 0)];
}

/** The stem you blow through, pushed in as far as it goes, and its plug on its strap. */
function valve() {
  const stem = tube([V(0, -0.012, 0), V(0, 0.004, 0), V(0, 0.012, 0), V(0, 0.0145, 0)], [[0.013], [0.012], [0.0105], [0.001]], V(0, 0, 1), { ink: VINYL.cream, matte: 0.35 }, { nu: 10, nv: 12, crease: 0 });
  const plug = tube([V(0.030, -0.004, 0), V(0.030, 0.006, 0), V(0.030, 0.013, 0), V(0.030, 0.0145, 0)], [[0.0075], [0.0085], [0.007], [0.0005]], V(0, 0, 1), { ink: VINYL.cream, matte: 0.35 }, { nu: 8, nv: 10, crease: 0 });
  const strap = tube([V(0.008, 0.002, 0), V(0.018, 0.005, 0), V(0.027, 0.003, 0)], [[0.0012, 3.4], [0.0012, 3.4], [0.0012, 3.4]], V(0, 0, 1), { ink: VINYL.cream, matte: 0.35 }, { nu: 6, nv: 6, crease: 0 });
  return mergeGeometries([stem, plug, strap]);
}

const turned = (g, { x = 0, y = 0, z = 0, at = [0, 0, 0] }) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ')).setPosition(...at));

/** Faces +x: a seat ring, a neck welded down its front and back, and quilted wings. */
function flamingo() {
  const pink = { ink: VINYL.pink }, Z = V(0, 0, 1);
  const neck = tube(
    [V(0.74, 0.02, 0), V(0.96, 0.24, 0), V(1.10, 0.55, 0), V(1.05, 0.88, 0), V(0.90, 1.16, 0), V(0.90, 1.44, 0), V(1.08, 1.59, 0), V(1.27, 1.54, 0), V(1.35, 1.44, 0)],
    [[0.20], [0.205], [0.165], [0.135], [0.122], [0.128, 1.02], [0.150, 1.0], [0.118, 0.95], [0.03, 0.9]], Z, pink, { nu: 120, nv: 26, seed: 4, crease: 2.6 });
  const beak = tube(
    [V(1.22, 1.555, 0), V(1.36, 1.51, 0), V(1.47, 1.42, 0), V(1.53, 1.30, 0), V(1.525, 1.22, 0), V(1.51, 1.195, 0)],
    [[0.085, 0.9], [0.080, 0.85], [0.066, 0.8], [0.045, 0.75], [0.022, 0.8], [0.002, 1]], Z, { ink: VINYL.cream, ink2: VINYL.black, stripe: (u) => 0.06 + u * 0.84 }, { nu: 44, nv: 18, seed: 9 });
  const eye = (e) => [
    turned(cushion(() => 0.034, 0.010, { ink: VINYL.cream }, { nu: 24, nv: 8, k: 0 }), { x: e * Math.PI / 2, at: [1.135, 1.615, e * 0.137] }),
    turned(cushion(() => 0.024, 0.010, { ink: VINYL.black }, { nu: 24, nv: 8, k: 0 }), { x: e * Math.PI / 2, at: [1.140, 1.615, e * 0.1415] }),
    turned(cushion(() => 0.0065, 0.006, { ink: VINYL.cream, matte: 0.3 }, { nu: 12, nv: 6, k: 0 }), { x: e * Math.PI / 2, at: [1.148, 1.624, e * 0.1495] }),
  ];
  // three feathers: scallops on the trailing edge, a weld run between each two
  const wing = (e) => {
    const lobe = (f) => { const back = Math.cos(f); return (0.27 + 0.17 * Math.max(0, -back) + 0.05 * Math.max(0, back)) * (1 - 0.13 * Math.max(0, -back) * Math.abs(Math.cos(f * 3.5 + Math.PI / 2)) ** 3); };
    const quilt = (f, q) => 1 - 0.62 * Math.min(1, [2.72, 3.56].reduce((m, w) => m + Math.exp(-((((f - w) * q * 0.4) / 0.022) ** 2)), 0)) * THREE.MathUtils.smoothstep(q, 0.25, 0.55);
    return turned(cushion(lobe, 0.095, { ink: VINYL.pink, ink2: VINYL.blush, stripe: (u, v) => (Math.abs(Math.sin(v * Math.PI)) ** 0.75 > 0.60 && Math.abs(u - 0.5) < 0.24 ? 0.55 : 0.25) }, { quilt, nu: 120, nv: 26, seed: 3 + e }), { x: e * 0.72, y: e * 0.10, z: -0.16, at: [-0.08, 0.36, e * 0.86] });
  };
  const tail = turned(cushion((f) => 0.20 + 0.10 * Math.max(0, -Math.cos(f)), 0.075, { ink: VINYL.pink, ink2: VINYL.blush }, { nu: 60, nv: 16, seed: 7 }), { z: -0.75, at: [-1.02, 0.42, 0] });
  return [...ring(0.80, 0.295, { ...pink, mark: (u, v) => [1 - (u - 0.655) / 0.115, (v - 0.13) / 0.05] }, 1, 1.25), neck, beak, ...eye(1), ...eye(-1), wing(1), wing(-1), tail];
}

/** A yellow island: a ring with a floor, a leaning trunk and a crown of welded leaves. */
function palm() {
  const Z = V(0, 0, 1), deck = turned(cushion(() => 0.62, 0.05, { ink: VINYL.sun }, { nu: 60, nv: 12, k: 1 }), { at: [0, -0.02, 0] });
  const lean = [V(0, 0.0, 0), V(0.02, 0.35, 0), V(0.07, 0.75, 0), V(0.16, 1.15, 0), V(0.30, 1.50, 0), V(0.35, 1.60, 0)];
  const trunk = tube(lean, [[0.150], [0.128], [0.112], [0.100], [0.090], [0.02]], Z, { ink: VINYL.bark, ink2: VINYL.husk, stripe: (u) => u * 8.0 }, { nu: 110, nv: 22, seed: 5, crease: 1 });
  const leaf = (i) => {
    const long = 0.80 + 0.10 * Math.sin(i * 2.7), droop = 0.34 + 0.12 * Math.sin(i * 4.1), W = 0.135;
    const at = (u, v) => {
      const t = THREE.MathUtils.clamp(u, 0.004, 0.998), a = v * PI2, tooth = Math.abs(((t * 6.5) % 1) - 0.5) * 2;
      const w = W * Math.abs(Math.sin(Math.PI * t ** 0.62)) ** 0.8 * (0.80 + 0.20 * tooth) + 0.012, q = Math.cos(a), rib = 1 - 0.68 * Math.exp(-((q * w / 0.016) ** 2));
      const c = V(0.04 + t * long, 0.20 * Math.sin(t * 2.2) - droop * t * t, 0), s = t * long, d = (1 - Math.abs(q)) * w;
      const lift = 0.030 * Math.sign(Math.sin(a)) * Math.sqrt(Math.max(0, 1 - q * q)) * rib * (0.35 + 0.65 * Math.sin(Math.PI * t)) + 0.10 * Math.abs(q * w) + 0.004 * gather(s, i) * q * q;
      return { p: V(c.x, c.y + lift, q * w), core: c.clone().add(V(0, 0.10 * Math.abs(q * w), q * w * 0.9)), s, d, k: 0.8, t: V(1, 0, 0) };
    };
    return turned(skin(at, 70, 18, { ink: VINYL.leaf }), { y: i * (PI2 / 7) + 0.3, at: [0.32, 1.555, 0] });
  };
  const nuts = [[0.42, 1.44, 0.10], [0.25, 1.42, 0.12], [0.33, 1.42, -0.13]].map((at) => turned(cushion(() => 0.075, 0.072, { ink: VINYL.husk }, { nu: 24, nv: 14, k: 0.2 }), { at }));
  return [...ring(0.72, 0.265, { ink: VINYL.sun, mark: (u, v) => [1 - (u - 0.30) / 0.125, (v - 0.13) / 0.055] }, 2), deck, trunk, ...Array.from({ length: 7 }, (_, i) => leaf(i)), ...nuts];
}

/** A foam noodle, hollow, a little bent. */
function noodle(ink, bend) {
  const Y = V(0, 1, 0), look = { ink, matte: 1 }, pts = [-0.82, -0.4, 0, 0.4, 0.82].map((x) => V(x, 0, bend * (x * x - 0.3))), r = 0.046;
  const end = (e) => {
    const c = pts.at(e < 0 ? 0 : -1), T = new THREE.CatmullRomCurve3(pts).getTangent(e < 0 ? 0 : 1).multiplyScalar(e), n = V().crossVectors(Y, T);
    return skin((u, v) => ({ p: c.clone().addScaledVector(n, Math.cos(u * PI2) * r * (1 - v)).addScaledVector(Y, Math.sin(u * PI2) * r * (1 - v)).addScaledVector(T, 0.004 * Math.sin(Math.min(1, v * 6) * 1.57)), core: c.clone().addScaledVector(T, -0.1), s: u, d: 1, k: 0, t: n.clone() }), 20, 8, { ...look, ink2: VINYL.black, stripe: (u, v) => 0.05 + v * 0.75 });
  };
  return [tube(pts, [[r], [r], [r], [r], [r]], Y, look, { nu: 40, nv: 16, crease: 0 }), end(1), end(-1)];
}

const swim = (outer, r, ink, ink2, seed) => ring(outer - r, r, { ink, ink2, stripe: (u) => u * 7, mark: (u, v) => [1 - (u - 0.44) / 0.16, (v - 0.13) / 0.07] }, seed);

/** Each float: what it is, where it lies, how far its bulk stands above and below, how it is turned, and how it rides. */
export const FLOATS = [
  { name: 'Flamingo', make: flamingo, at: [3.6, 0.105, -2.2], yaw: -0.563, reach: 1.7, weight: 1.5 },
  { name: 'PalmIsland', make: palm, at: [9.2, 0.07, -4.1], yaw: 0.5, reach: 1.3, weight: 1.6 },
  { name: 'RingMint', make: () => swim(0.78, 0.215, VINYL.mint, VINYL.cream, 6), at: [-1.8, 0.035, -4.4], yaw: 0.2, reach: 0.9, weight: 0.8 },
  { name: 'RingSunset', make: () => swim(0.72, 0.195, VINYL.pink, VINYL.sun, 8), at: [1.6, 0.025, 1.6], yaw: 1.1, reach: 0.9, weight: 0.75 },
  { name: 'RingGrotto', make: () => swim(0.75, 0.205, VINYL.aqua, VINYL.cream, 11), at: [-1.2, -2.045, 14.8], yaw: 0, reach: 0.9, weight: 0.8 },
  { name: 'BeachBall', make: () => ball(0.44, [VINYL.coral, VINYL.cream, VINYL.sun, VINYL.cream, VINYL.aqua, VINYL.cream]), at: [7.6, 0.27, 1.5], yaw: 0.4, tilt: 0.9, reach: 0.6, weight: 0.35 },
  { name: 'BeachBallAshore', make: () => ball(0.48, [VINYL.pink, VINYL.cream, VINYL.mint, VINYL.cream, VINYL.sun, VINYL.cream]), at: [9.8, -1.622, 16.8], yaw: 2.1, tilt: 1.05, reach: 0.7, weight: 0 },
  { name: 'NoodlePink', make: () => noodle(VINYL.pink, 0.22), at: [10.4, -0.085, 1.0], yaw: 1.05, reach: 1.1, weight: 0.6 },
  { name: 'NoodleAqua', make: () => noodle(VINYL.aqua, -0.16), at: [-2.5, -0.085, 0.96], yaw: -0.55, reach: 1.1, weight: 0.6 },
];

/** Where a float rides at time t, about where it lies: it drifts, turns, and rocks as the water passes under it. */
export function ride({ at: [x, y, z], yaw, tilt = 0, weight }, t, out = { p: V(), r: new THREE.Euler() }) {
  const go = weight ? 1 : 0, slow = 1 / Math.max(weight, 0.3), ph = x * 1.7 + z * 0.9;
  out.p.set(x + go * 0.10 * Math.sin(t * 0.11 * slow + ph), y + go * (0.016 * Math.sin(t * 1.55 + ph) + 0.009 * Math.sin(t * 2.7 + ph * 2)), z + go * 0.09 * Math.cos(t * 0.09 * slow + ph * 1.3));
  out.r.set(tilt + go * 0.022 * slow * Math.sin(t * 1.25 + ph), yaw + go * 0.22 * Math.sin(t * 0.07 * slow + ph * 0.7), go * 0.024 * slow * Math.sin(t * 1.45 + ph * 1.9), 'YXZ');
  return out;
}

/** The small print every inflatable carries. */
function smallPrint() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 192); x.fillStyle = x.strokeStyle = '#fff'; x.textAlign = 'center';
  x.lineWidth = 5; x.strokeRect(12, 12, 1000, 168);
  x.font = '700 40px Helvetica, Arial, sans-serif'; x.fillText('WARNING', 512, 62);
  x.font = '500 27px Helvetica, Arial, sans-serif'; x.fillText('THIS IS NOT A LIFESAVING DEVICE. DO NOT LEAVE', 512, 100); x.fillText('DUCK UNATTENDED WHILE IN USE. MAX. LOAD 80 kg', 512, 134);
  x.font = '400 19px Helvetica, Arial, sans-serif'; x.fillText('PVC 0.30 mm  ·  INFLATE BY MOUTH OR PUMP  ·  KEEP FROM FIRE', 512, 165);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}

class ThroughLighting extends THREE.PhysicalLightingModel {
  constructor({ coat, sheen, ink, share }) { super(coat, sheen); this.ink = ink; this.share = share; }
  direct(light, builder) {
    super.direct(light, builder);
    const through = max(dot(normalView, light.lightDirection).negate(), 0).mul(this.share);
    light.reflectedLight.directDiffuse.addAssign(light.lightColor.mul(this.ink).mul(this.ink.mul(0.5).add(0.5)).mul(through));
  }
}

/** Lets `share` of the light that falls on the far side of a thin skin through it, coloured by its `ink`. On the side turned
 * from the sun the shadow is looked up beyond the thing itself, `bulk` metres in, so that its own does not stop it. */
export function letLightThrough(m, { ink, share, bulk, sunDir, coat = false, sheen = false }) {
  const away = float(1).sub(smoothstep(-0.12, 0.02, dot(normalWorldGeometry, sunDir)));
  m.setupLightingModel = () => whereItReaches(new ThroughLighting({ coat, sheen, ink, share }));
  m.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.mul(mix(float(0.02), float(-bulk), away)));
}

function vinyl(sunDir) {
  const m = new THREE.MeshPhysicalNodeMaterial({ name: 'M_Inflatable', metalness: 0, clearcoat: 1, clearcoatRoughness: 0.09 });
  const at = attribute('skin', 'vec4'), s = at.x, d = max(at.y, 0), k = max(at.z, 0), // (at an outline a value runs on past its edge)
    foam = at.w, print = attribute('print', 'vec3');
  const weld = exp(d.div(-0.0045)).mul(float(1).sub(foam)), near = float(1).sub(smoothstep(0.002, 0.012, max(fwidth(s), fwidth(d))));
  const words = texture(smallPrint(), print.yz.clamp(0, 1)).r.mul(smoothstep(0, 0.01, print.y)).mul(smoothstep(0, 0.01, float(1).sub(print.y))).mul(smoothstep(0, 0.02, print.z)).mul(smoothstep(0, 0.02, float(1).sub(print.z)));
  const ink = Fn(() => {
    const w = fwidth(print.x).max(1e-4), two = float(1).sub(smoothstep(float(0.25).sub(w), float(0.25).add(w), abs(fract(print.x.sub(0.25)).sub(0.5))));
    const c = mix(attribute('ink', 'vec3'), attribute('inkTwo', 'vec3'), two).toVar();
    c.assign(mix(c, vec3(0.012, 0.012, 0.018), words.mul(0.8)));
    // chalked by sun and chlorine in patches, grey along the welds
    c.assign(mix(c, vec3(0.55, 0.52, 0.47), smoothstep(0.1, 0.7, noise(positionLocal.mul(2.3))).mul(0.10)));
    return c.mul(mix(float(1), float(0.72), weld)).mul(mix(float(1), noise(positionLocal.mul(420)).mul(0.22).add(0.92), foam.mul(near)));
  })();
  m.colorNode = ink;
  m.roughnessNode = Fn(() => {
    const scuff = noise(positionLocal.mul(7)).mul(0.6).add(noise(positionLocal.mul(31)).mul(0.4));
    return mix(float(0.30).add(scuff.mul(0.12)).add(weld.mul(0.2)), float(0.92), foam);
  })();
  m.clearcoatNode = float(1).sub(foam).mul(float(1).sub(weld.mul(0.6)));
  m.clearcoatRoughnessNode = float(0.075).add(smoothstep(0.05, 0.7, noise(positionLocal.mul(5.3).add(9))).mul(0.16));
  // the fine creases that run off each weld, and the slack ripple of a skin that is not quite full
  const relief = Fn(() => {
    const fall = exp(d.div(k.mul(0.055).add(0.012).negate())).mul(k), high = (q) => {
      const a = noise(vec3(q.mul(15), d.mul(5), k.mul(3))), b = noise(vec3(q.mul(37), d.mul(9), 4));
      return float(1).sub(abs(a).mul(2.2)).mul(0.0052).add(float(1).sub(abs(b).mul(2)).mul(0.0017)).mul(fall).add(noise(vec3(q.mul(5), d.mul(6), 9)).mul(0.0016));
    };
    const e = 0.003, slope = high(s.add(e)).sub(high(s.sub(e))).div(2 * e).mul(float(1).sub(foam)).clamp(-0.9, 0.9), along = attribute('tangent', 'vec4').xyz;
    const cell = noise(positionLocal.mul(300)).mul(foam).mul(near).mul(0.35);
    const n = transformNormalToView(normalLocal.sub(along.mul(slope.add(cell))).add(cross(normalLocal, along).mul(cell)).normalize()).toVar();
    // a crease never tips a surface that is in sight out of it: at the outline that would blow up its highlight
    return n.add(positionViewDirection.mul(max(float(0.08).sub(dot(n, positionViewDirection)), 0))).normalize();
  })();
  m.normalNode = relief;
  m.clearcoatNormalNode = relief;
  letLightThrough(m, { ink, share: 0.16, bulk: 0.62, sunDir, coat: true });
  return m;
}

/** Takes out of the meshes whose name starts with `prefix` every triangle whose middle (and material) `gone` picks. */
export function cutOut(root, prefix, gone) {
  root.updateMatrixWorld(true);
  const v = V();
  root.traverse((o) => {
    if (!o.isMesh || !o.name.startsWith(prefix) || !o.geometry.index) return;
    const { index, attributes: { position } } = o.geometry, keep = [];
    for (let i = 0; i < index.count; i += 3) {
      const c = [0, 1, 2].map((q) => index.getX(i + q)), mid = c.reduce((m, q) => m.add(v.fromBufferAttribute(position, q).applyMatrix4(o.matrixWorld)), V()).divideScalar(3);
      if (!gone(mid, o.material.name)) keep.push(...c);
    }
    o.geometry.setIndex(keep);
    o.visible = keep.length > 0;
  });
}

/** [x, z], moved out of any inflatable it falls on: `y`, the water it lies in. */
export function clearOfFloats(x, y, z, room = 0.2) {
  for (let pass = 0; pass < 3; pass++) for (const { at, reach } of FLOATS) {
    const dx = x - at[0], dz = z - at[2], d = Math.hypot(dx, dz), r = reach + room;
    if (d < r && Math.abs(y - at[1]) < 1) { const k = d > 1e-3 ? r / d : 0; x = at[0] + (k ? dx * k : r); z = at[2] + dz * k; }
  }
  return [x, z];
}

const TOUCH = 0.40; // a duck's side against a lantern's
/** What is light enough to be pushed aside: `m` drifts out of the way of `ducks` ([{ obj }]) and comes back to its place. The
 * two never go through each other, nor `m` through the pool's wall. */
export function makeWay(m, ducks, dt) {
  const { at } = m.userData.float, o = m.userData.pushed ??= { x: 0, z: 0, vx: 0, vz: 0 };
  let ax = -0.5 * o.x - 1.1 * o.vx, az = -0.5 * o.z - 1.1 * o.vz;
  for (const { obj } of ducks) {
    const dx = at[0] + o.x - obj.position.x, dz = at[2] + o.z - obj.position.z, d = Math.hypot(dx, dz), deep = 0.44 - d;
    if (deep > 0 && Math.abs(obj.position.y - at[1]) < 0.5) { ax += (dx / (d + 0.01)) * deep * 26; az += (dz / (d + 0.01)) * deep * 26; }
  }
  o.vx += ax * dt; o.vz += az * dt; o.x += o.vx * dt; o.z += o.vz * dt;
  const x0 = o.x, z0 = o.z, edge = at[1] > -1 ? poolEdge : basinEdge;
  for (let pass = 0; pass < 4; pass++) {
    for (const { obj } of ducks) {
      const dx = at[0] + o.x - obj.position.x, dz = at[2] + o.z - obj.position.z, d = Math.hypot(dx, dz);
      if (d < TOUCH && Math.abs(obj.position.y - at[1]) < 0.5) { const k = (TOUCH - d) / (d + 1e-4); o.x += dx * k; o.z += dz * k; }
    }
    const x = at[0] + o.x, z = at[2] + o.z, over = edge(x, z) + 0.26;
    if (over > 0) { const e = 0.02, gx = edge(x + e, z) - edge(x - e, z), gz = edge(x, z + e) - edge(x, z - e), l = Math.hypot(gx, gz) || 1; o.x -= (gx / l) * over; o.z -= (gz / l) * over; }
  }
  if (dt > 0) { o.vx += ((o.x - x0) / dt) * 0.35; o.vz += ((o.z - z0) / dt) * 0.35; const v = Math.hypot(o.vx, o.vz); if (v > 1.2) { o.vx *= 1.2 / v; o.vz *= 1.2 / v; } }
  return o;
}

/** Puts the inflatables in the water. `tick(t)` rides them; `carried(at)` gives a rider sitting at `at` on the flamingo its
 * place now. */
export function launchFloats(root, scene, sunDir) {
  const palmTrunk = FLOATS[1].at;
  cutOut(root, 'L05_Pool_Toys', (p, material) => FLOATS.some(({ at, reach }) => /Vinyl|Linen/.test(material) && Math.hypot(p.x - at[0], p.z - at[2]) < reach && p.y > at[1] - 0.7)
    || (Math.hypot(p.x - palmTrunk[0], p.z - palmTrunk[2]) < 0.8 && Math.abs(p.y - palmTrunk[1]) < 2.2));
  const material = vinyl(sunDir), group = new THREE.Group(), now = { p: V(), r: new THREE.Euler() };
  group.name = 'Pool_Inflatables';
  for (const f of FLOATS) {
    const mesh = new THREE.Mesh(mergeGeometries(f.make()), material);
    mesh.name = `Float_${f.name}`; mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.userData.float = f;
    group.add(mesh); coarsen(mesh); for (const m of group.children) m.userData.float ??= f;
  }
  const tick = (t, ducks = [], dt = 0) => { for (const m of group.children) { ride(m.userData.float, t, now); m.position.copy(now.p); m.rotation.copy(now.r); if (m.userData.float.light) { const o = makeWay(m, ducks, Math.min(dt, 0.05)); m.position.x += o.x; m.position.z += o.z; m.rotation.z -= o.vx * 0.22; m.rotation.x += o.vz * 0.22; } } };
  tick(0);
  group.updateMatrixWorld(true);
  scene.add(group);
  const bird = group.children[0], rest = new THREE.Matrix4().makeRotationY(FLOATS[0].yaw).setPosition(...FLOATS[0].at).invert(), seat = V();
  return { group, tick, carried: (at) => { bird.updateMatrix(); return seat.copy(at).applyMatrix4(rest).applyMatrix4(bird.matrix); } };
}
