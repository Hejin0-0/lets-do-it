// The sanctuary's plants, grown in code where garden.js plans them: crimson maples and the green trees behind the walls,
// potted monsteras, the grotto's fern bed, moth orchids in bowls, beds and baskets, and flowering vines over the
// balustrades and the retaining wall. The first draft's flat leaves are hidden.
import * as THREE from 'three/webgpu';
import {
  lights, Fn, attribute, uniform, float, vec2, vec3, vec4, uv, length, min, select, step, dFdx, dFdy, modelWorldMatrix, positionLocal, positionWorld, positionGeometry, positionViewDirection, cameraPosition, cameraViewMatrix,
  normalWorldGeometry, faceDirection, varying, texture, log2, sin, cos, mix, smoothstep, saturate, dot, normalize, pow, fwidth, transformDirection, fract, diffuseColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise, plainNoise } from './noise.js';
import { slideLine, alongSlide, fade } from './terrace.js';
import { TOWER } from './waterways.js';
import { uStylizedNight, whereItReaches } from './stylized-look.js';
import { PLAN } from './garden.js';
import { ROOF, ROOM } from './bathhouse.js';
import { byArea, coarsen, onlyNear, pair, pairCut } from './lod.js';
import { share, skyAt } from './skylight.js';
import { basinEdge, footDist, inBed, upperEdge } from './grounds.js';
import { bankTop, landDist } from './shore.js';
import { sprayTexture } from './sprays.js';
import { barkSkin, leaning } from './finishes.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A seeded random source: the same garden grows every time. */
export function seeded(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The separate pieces of a mesh, in world space: vertices that touch belong together. [{ min, max, low }], low being
 * the middle of the piece's lowest 25 cm. */
export function pieces(mesh) {
  const pos = mesh.geometry.attributes.position, index = mesh.geometry.index;
  const at = new Map(), id = new Int32Array(pos.count), parent = [], pts = [];
  const root = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let i = 0; i < pos.count; i++) {
    const p = V().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const key = `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`;
    if (!at.has(key)) { at.set(key, parent.length); parent.push(parent.length); }
    id[i] = at.get(key); pts.push(p);
  }
  const n = index ? index.count : pos.count, v = (i) => id[index ? index.getX(i) : i];
  for (let i = 0; i < n; i += 3) { parent[root(v(i + 1))] = root(v(i)); parent[root(v(i + 2))] = root(v(i)); }
  const out = new Map();
  pts.forEach((p, i) => {
    const r = root(id[i]);
    if (!out.has(r)) out.set(r, { box: new THREE.Box3(), pts: [] });
    const c = out.get(r); c.box.expandByPoint(p); c.pts.push(p);
  });
  return [...out.values()].map(({ box, pts: own }) => {
    const foot = own.filter((p) => p.y < box.min.y + 0.25);
    return { min: box.min, max: box.max, low: foot.reduce((a, p) => a.add(p), V()).divideScalar(foot.length) };
  });
}

// ---------------------------------------------------------------------------------------------- leaf shapes
// A leaf is a small bent sheet in XZ, its stalk at the origin, its tip toward +Z, its face up; uv is the flat leaf (x
// across, y along, one leaf long), and the shader cuts the outline out of it: a smooth edge at any distance, and few
// triangles. An outline gives vec4(d: how far inside the edge, vein: how far from the nearest main vein, side: which
// side of that vein (-1..1), along: 0 at the vein's root to 1 at its tip).

function shape(rows, tris) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flatMap((r) => r.slice(0, 3)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flatMap((r) => r.slice(3, 5)), 2));
  g.setIndex(tris);
  g.computeVertexNormals();
  return g;
}
/** A sheet folded along its middle: `rows` of [along, half width], bent through `bend(across, along) → [x, y, z]`, with
 * `cols` strips on each half. */
function sheet(rows, bend, cols = 1) {
  const out = [], tris = [], n = cols * 2 + 1;
  rows.forEach(([t, w], i) => { for (let c = -cols; c <= cols; c++) { const x = (c / cols) * w; out.push([...bend(x, t), x, t]); } if (i) for (let c = 0; c + 1 < n; c++) { const k = i * n + c; tris.push(k - n, k, k - n + 1, k - n + 1, k, k + 1); } });
  return shape(out, tris);
}
/** A leaf for a far eye, cut out as kites: [where along the stalk one starts, its angle, length, half its width]. */
function kites(list, bend) {
  const out = [], tris = [];
  for (const [y, a, len, w] of list) {
    const s = Math.sin(a), c = Math.cos(a), n = out.length;
    for (const [d, o] of [[0, 0], [0.42, w], [1, 0], [0.42, -w]]) { const x = s * d * len + c * o, t = y + c * d * len - s * o; out.push([...bend(x, t), x, t]); }
    tris.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return shape(out, tris);
}
/** An eight-sided sheet of radius `R` round the origin, dished by `cup`. */
function dish(R, cup) {
  const rows = [[0, 0, 0, 0, 0]], tris = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = Math.sin(a) * R, z = Math.cos(a) * R; rows.push([x, cup, z, x, z]); tris.push(0, i + 1, ((i + 1) % 8) + 1); }
  return shape(rows, tris);
}
/** Small solid shapes run together, their uv.y running from `t0` at the heart (0) out to `t1` (radius `R`) for the colour. */
function blobs(list, R) {
  const parts = list.map(([x, y, z, a, b, c, tip = 0]) => { const g = new THREE.SphereGeometry(1, 7, 5).scale(a, b, c).rotateX(tip).translate(x, y, z), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, 0, Math.min(1, Math.hypot(P.getX(i), P.getZ(i)) / R) * 2.5 - 0.62); return g; });
  return mergeGeometries(parts);
}
/** The lip of a moth orchid, under a white hood: two raised side lobes and a tongue. */
const orchidLip = () => blobs([[0, 0.13, 0.03, 0.055, 0.070, 0.075], [-0.105, 0.15, -0.06, 0.030, 0.085, 0.095, -0.4], [0.105, 0.15, -0.06, 0.030, 0.085, 0.095, -0.4], [0, 0.10, -0.12, 0.070, 0.035, 0.080, 0.25], [0, 0.055, -0.26, 0.115, 0.026, 0.100, 0.55]], 0.30);
const bud = () => blobs([[0, 0, 0.42, 0.30, 0.30, 0.44], [0, 0, 0.02, 0.07, 0.07, 0.16]], 0.95);
/** A cupped petal of a water lily, coming to a point. */
function lilyPetal() {
  const g = sheet([[0, 0.09], [0.2, 0.20], [0.45, 0.27], [0.7, 0.23], [0.88, 0.12], [1, 0.012]], (x, t) => [x, 1.5 * x * x + 0.30 * t * t, t], 2), U = g.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setY(i, U.getY(i) ** 2.2 * 2.5 - 0.62);
  return g;
}
/** A fern frond's sheet: it leaves the crown `lean` radians from upright and bends over by `bend`. */
function frond(lean, bend, steps = 7) {
  const spine = [[0, 0, lean]], N = 28;
  for (let i = 1; i <= N; i++) { const [y, z] = spine[i - 1], a = lean + bend * (i / N) ** 1.35; spine.push([y + Math.cos(a) / N, z + Math.sin(a) / N, a]); }
  const rows = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return [t, 0.05 + 0.21 * Math.sin(Math.PI * Math.min(1, 0.10 + 0.88 * t))]; });
  return sheet(rows, (x, t) => { const [y, z, a] = spine[Math.round(t * N)], drop = Math.abs(x) * 0.30; return [x, y + Math.sin(a) * -drop, z + Math.cos(a) * drop * 0.4]; });
}

/** 0 to 1 and back as x goes from 0 to 1, never below: a hair under nought to any power is no number at all, and shows as a black speck. */
const arch = (x) => sin(x.mul(Math.PI)).max(1e-4);
const worst = (...d) => d.reduce((a, b) => min(a, b)), saw = (x) => fract(x).sub(0.5).abs().mul(2);
/** Keeps the better of two outlines. */
const better = (kept, e, vein, side, along) => { const c = vec4(e, vein, side, along); kept.assign(select(e.greaterThan(kept.x), c, kept)); };
/** Seven toothed lobes spread like fingers. */
const mapleOutline = Fn(([q]) => {
  const p = vec2(q.x.abs(), q.y), kept = vec4(float(0.12).sub(length(p)), 1, 0, 0).toVar();
  for (const [a, len, wide] of [[0, 1, 0.135], [0.68, 0.93, 0.125], [1.30, 0.74, 0.100], [2.02, 0.40, 0.062]]) {
    const dir = vec2(Math.sin(a), Math.cos(a)), along = dot(p, dir).toVar(), across = p.x.mul(dir.y).sub(p.y.mul(dir.x)).toVar(), t = saturate(along.div(len)).toVar();
    const w = pow(t.add(0.02), 0.62).mul(float(1).sub(t)).mul(wide * 2.35).mul(saw(t.mul(11).add(0.2)).mul(0.20).add(0.86)).toVar();
    better(kept, worst(w.sub(across.abs()), float(len).sub(along).mul(0.35), along.add(0.02)), across.abs(), across.div(w.add(0.01)), t);
  }
  return kept;
});
/** An oval leaf coming to a point, its edge a little toothed. */
const ovalOutline = (wide, teeth = 0) => Fn(([q]) => {
  const t = saturate(q.y).toVar(), w = pow(arch(pow(t, 0.80)), 0.85).mul(wide).mul(float(1).sub(t.mul(t).mul(0.30))).mul(saw(t.mul(17)).mul(teeth).add(1 - teeth * 0.5)).toVar();
  return vec4(worst(w.sub(q.x.abs()), q.y.mul(0.6), float(1).sub(q.y).mul(0.5)), q.x.abs(), q.x.div(w.add(0.01)), t);
});
/** A fern: `pairs` of blunt pinnae either side of the stalk, shrinking to the tip. */
const fernOutline = (pairs) => Fn(([q]) => {
  const x = q.x.abs().toVar(), shift = select(q.x.greaterThan(0), 0.42, 0), s = q.y.sub(x.mul(q.y.mul(0.75).add(0.16))).toVar(), k = s.mul(pairs).add(shift).toVar(), i = k.floor().add(0.5).sub(shift).div(pairs).toVar();
  const len = pow(arch(pow(saturate(i.mul(0.86).add(0.13)), 0.78)), 0.8).mul(0.215).add(0.012).toVar(), t = saturate(x.div(len)).toVar(), across = fract(k).sub(0.5).div(pairs).toVar();
  const w = float(0.40 / pairs).mul(smoothstep(-0.25, 0.22, t).mul(float(1).sub(pow(t, 3.2).mul(0.78)))).mul(saw(t.mul(9)).mul(0.14).add(0.9)).toVar();
  const leaf = worst(w.sub(across.abs()), len.sub(x).mul(0.8), s.sub(0.07), float(0.985).sub(i)).toVar(), rib = worst(float(0.0085).mul(float(1.1).sub(q.y)).sub(x), float(0.99).sub(q.y));
  return select(rib.greaterThan(leaf), vec4(rib, 0, 0, 0), vec4(leaf, across.abs(), across.div(w.add(0.002)), t));
});
/** A monstera: a heart, slit from the margin toward the midrib between its veins, with holes beside the rib. */
const monsteraOutline = Fn(([q]) => {
  const x = q.x.abs().toVar(), y = q.y.toVar(), t = saturate(y.add(0.16).div(1.16)).toVar();
  const w = pow(arch(pow(t, 0.70)), 0.62).mul(0.53).mul(float(1).sub(t.mul(0.16))).toVar();
  const heart = worst(w.sub(x), x.mul(0.9).add(y).add(0.02).max(y.add(0.16).mul(x.mul(9).min(1))), float(1.0).sub(y).mul(0.55)).toVar();
  const run = y.sub(x.mul(0.42)).sub(x.mul(x).mul(0.35)).mul(6.6).add(0.35).toVar(), row = run.floor().toVar(), f = fract(run).sub(0.5).div(6.6).toVar(), deep = fract(sin(row.mul(12.99).add(q.x.sign())).mul(43.7)).mul(0.16).add(0.36).toVar();
  const slit = length(vec2(x.sub(w.mul(deep.add(0.12))).min(0), f)).sub(x.div(w.add(0.01)).mul(0.030).add(0.004)), on = step(0.5, row).mul(step(row, 5.5));
  const hole = length(vec2(x.sub(0.115).mul(0.42), f.sub(0.002))).sub(0.017), pierced = step(1.5, row).mul(step(row, 4.5));
  const vein = fract(run.add(0.5)).sub(0.5).abs().div(6.6);
  return vec4(worst(heart, mix(float(1), slit, on), mix(float(1), hole, pierced)), min(x, vein.add(0.006)), fract(run.add(0.5)).sub(0.5).mul(2), x.div(w.add(0.01)));
});
/** Petals round an eye: [angle, length, half width] each, on both sides unless the angle is 0 or PI. */
const petalOutline = (petals, eye) => Fn(([q]) => {
  const p = vec2(q.x.abs(), q.y), kept = vec4(float(eye).sub(length(q)), 1, 0, 0).toVar();
  for (const [a, len, wide] of petals) {
    const dir = vec2(Math.sin(a), Math.cos(a)), along = dot(p, dir).div(len).toVar(), across = p.x.mul(dir.y).sub(p.y.mul(dir.x)).toVar(), t = saturate(along).toVar(), w = pow(sin(pow(t, 1.15).mul(Math.PI * 0.93).add(0.10)).max(1e-4), 0.62).mul(wide).toVar();
    better(kept, worst(w.sub(across.abs()), along.mul(0.5), float(1).sub(along).mul(0.6)), across.abs(), across.div(w.add(0.01)), t);
  }
  return kept;
});
const FIVE = [0, TAU / 5, (2 * TAU) / 5].map((a) => [a, 1, 0.40]), MOTH = [[0, 0.92, 0.25], [2.2, 0.92, 0.25], [1.32, 1, 0.47]];
const fold = (lift, droop) => (x, t) => [x, Math.abs(x) * lift - droop * t * t, t]; // both halves tipped up, the tip hanging

// ---------------------------------------------------------------------------------------------- growing wood

/** A tree's skeleton by space colonisation: the wood reaches for points scattered in the leaf layers (`pads`), and a
 * node's girth is what its branches need. Nodes: { p, parent, r, pad }; a parent always comes before its children. */
export function growSkeleton({ foot, fork, pads, rand, size = 1, step = 0.17 * size, reach = 0.27 * size, points = 44, sway = 0.12 }) {
  const nodes = [], targets = [];
  const add = (p, parent, pad = -1) => { nodes.push({ p, parent, kids: 0, r: 0, pad }); if (parent >= 0) nodes[parent].kids++; return nodes.length - 1; };
  const lean = fork.clone().sub(foot), side = V(-lean.z, 0, lean.x).normalize();
  const rise = Math.ceil(lean.length() / step);
  let last = -1;
  for (let i = 0; i <= rise; i++) { // the trunk: an easy S from the ground to the fork
    const t = i / rise;
    last = add(foot.clone().addScaledVector(lean, t).addScaledVector(side, Math.sin(t * TAU * 0.8) * sway * Math.min(2.4, lean.length())), last);
  }
  pads.forEach((pad, k) => {
    for (let i = 0; i < points; i++) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * pad.r;
      targets.push({ p: V(pad.c.x + Math.cos(a) * r, pad.c.y + ((rand() - 0.5) * 0.3 - (r / pad.r) ** 2 * 0.22) * size, pad.c.z + Math.sin(a) * r), pad: k, live: true });
    }
  });
  const first = Math.floor(rise * 0.62), d = V();
  for (let round = 0; round < 80; round++) {
    const pull = new Map();
    for (const t of targets) {
      if (!t.live) continue;
      let best = -1, bd = Infinity;
      for (let i = first; i < nodes.length; i++) { const q = nodes[i].p.distanceToSquared(t.p); if (q < bd) { bd = q; best = i; } }
      if (bd < reach * reach) { t.live = false; continue; }
      const a = pull.get(best) ?? { d: V(), pad: t.pad }; a.d.add(d.subVectors(t.p, nodes[best].p).normalize()); pull.set(best, a);
    }
    if (!pull.size) break;
    for (const [i, a] of pull) {
      const dir = a.d.normalize().add(V(rand() - 0.5, (rand() - 0.5) * 0.6, rand() - 0.5).multiplyScalar(0.42)).normalize();
      add(nodes[i].p.clone().addScaledVector(dir, step), i, a.pad);
    }
  }
  const TIP = 0.0095 * Math.sqrt(size), POW = 1.72, need = new Float64Array(nodes.length);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]; if (!n.kids) need[i] = TIP ** POW;
    n.r = need[i] ** (1 / POW); if (n.parent >= 0) need[n.parent] += need[i];
  }
  return nodes;
}

/** An old maple's foot: the trunk thickens to the ground and holds on to it with roots that snake out over the mound. */
function rooted(nodes, reach, rand, ground = null) {
  const trunk = nodes.filter((n) => n.pad < 0), F = nodes[0].p, n0 = trunk.length;
  trunk.forEach((n, i) => { n.r *= 1 + (ground ? 0.75 : 0.40) * (1 - i / n0) ** 1.3; });
  F.y -= 0.12; nodes.old = true; // it goes into the ground, not just down to it
  const girth = trunk[1].r, N = 7;
  for (let k = 0; k < N; k++) {
    let a = (k / N) * TAU + rand() * 0.6, last = 1, x = 0, z = 0; const long = reach * (0.62 + rand() * 0.34), thick = girth * (0.36 + rand() * 0.16), M = 9;
    nodes[1].kids++;
    for (let j = 1; j <= M; j++) {
      a += (rand() - 0.5) * 0.7; x += (Math.cos(a) * long) / M; z += (Math.sin(a) * long) / M;
      const d = Math.min(1, Math.hypot(x, z) / reach), r = thick * (1 - j / (M + 0.6)) ** 0.75;
      nodes.push({ p: V(F.x + x, (ground ? ground(F.x + x, F.z + z) + 0.05 : F.y + 0.34 - 0.13 * d) + r * 0.35 - 0.10 * (j / M) ** 5 + Math.exp(-j / 1.4) * girth * 0.9, F.z + z), parent: last, kids: j < M ? 1 : 0, r, pad: -1 }); last = nodes.length - 1;
    }
  }
}

const TILE = 1.5; // metres of bark in one picture
/** The skeleton's bark: a tube down every run of nodes, swollen at the foot, and one skin over all of them: where two
 * meet, each swells toward the other and takes on its slope, as wood does round a branch. stuff: (across and up the picture, a
 * number for the tree, metres above its foot). */
function barkGeometry(nodes, id = 0) {
  const pos = [], stuff = [], idx = [], kids = nodes.map(() => []), whose = [], thick = [], seams = [], lines = [];
  nodes.forEach((n, i) => { if (n.parent >= 0) kids[n.parent].push(i); });
  const y0 = nodes[0].p.y, t = V(), a = V(), b = V();
  const run = (chain, from) => {
    const girth = nodes[chain[1] ?? chain[0]].r, sides = girth > 0.09 ? 26 : girth > 0.05 ? 14 : girth > 0.022 ? 7 : 4, start = pos.length / 3, hidden = from >= 0 ? nodes[from].r : 0;
    const round = girth * 0.85 * TAU, laps = Math.max(1, Math.round(round / TILE)), scale = Math.min(1, Math.max(0.22, round / (laps * TILE))) * TILE, own = lines.length;
    let along = 0; a.set(1, 0, 0.3);
    // thick wood bends, it has no elbows: a curve goes through its nodes
    const fine = girth > 0.05 && chain.length > 2 ? 4 : girth > 0.022 && chain.length > 2 ? 2 : 1, bent = fine > 1 && new THREE.CatmullRomCurve3(chain.map((i) => nodes[i].p)), last = (chain.length - 1) * fine;
    const line = bent ? Array.from({ length: last + 1 }, (_, k) => { const i = Math.min(chain.length - 2, Math.floor(k / fine)), f = k / fine - i, e = f * f * (3 - 2 * f), from = i ? nodes[chain[i]].r : girth; return { p: bent.getPoint(k / last), r: from + (nodes[chain[i + 1]].r - from) * e }; }) : chain.map((i) => nodes[i]);
    lines.push(line);
    line.forEach((n, k) => {
      const q = line[Math.min(k + 1, last)].p, o = line[Math.max(k - 1, 0)].p, up = k / fine;
      t.subVectors(q, o).normalize(); if (nodes.old && up < 3 && girth > 0.05 && chain[0] === 0) t.lerp(UP, 1 - up / 3).normalize();
      a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a);
      if (k) along += n.p.distanceTo(o);
      const own2 = (k ? n.r : girth) * (hidden ? Math.min(1, 0.3 + 0.7 * (along / (hidden * 1.1))) : 1), foot = Math.exp(-Math.max(0, n.p.y - y0) / (girth * 2.2)), flare = 1 + (nodes.old ? 0.22 : 0.7) * foot; // it starts out narrow, inside the wood it grows from
      for (let s = 0; s <= sides; s++) {
        const ang = (s / sides) * TAU, r = own2 * flare * (own2 > 0.05 ? 1 + 0.09 * Math.sin(ang * 3 + n.p.y * 4) + 0.05 * Math.sin(ang * 5 - n.p.y * 7) + 0.025 * Math.sin(ang * 9 + n.p.y * 11) + 0.42 * foot * Math.max(0, Math.sin(ang * 5 + 1)) : 1);
        const c = Math.cos(ang) * r, e = Math.sin(ang) * r;
        pos.push(n.p.x + a.x * c + b.x * e, n.p.y + a.y * c + b.y * e, n.p.z + a.z * c + b.z * e);
        stuff.push((s / sides) * laps + own * 0.37, along / scale + own * 0.61, id, Math.max(0, n.p.y - y0)); whose.push(own); thick.push(own2);
        if (k && s) { const i = start + k * (sides + 1) + s, j = i - sides - 1; idx.push(j - 1, j, i - 1, i - 1, j, i); }
      }
      seams.push([pos.length / 3 - sides - 1, pos.length / 3 - 1]);
    });
  };
  const walk = (from, first) => {
    const chain = from >= 0 ? [from, first] : [first];
    for (let i = first; ;) {
      const next = kids[i].slice().sort((p, q) => nodes[q].r - nodes[p].r);
      for (const k of next.slice(1)) walk(i, k);
      if (!next.length) break;
      chain.push(i = next[0]);
    }
    run(chain, from);
  };
  walk(-1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('stuff', new THREE.Float32BufferAttribute(stuff, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, n = V(), m = V(), p = V(), d = V();
  for (const [i, j] of seams) { n.fromBufferAttribute(N, i).add(m.fromBufferAttribute(N, j)).normalize(); N.setXYZ(i, n.x, n.y, n.z); N.setXYZ(j, n.x, n.y, n.z); }
  // the skin over the joints
  const CELL = 0.35, near = new Map(), key = (x, y, z) => `${x},${y},${z}`, cell = (v) => Math.floor(v / CELL);
  lines.forEach((line, own) => { for (let k = 1; k < line.length; k++) {
    const o = line[k - 1], q = line[k]; if (q.r < 0.02) continue; const R = Math.max(o.r, q.r) * 1.6, lo = [0, 1, 2].map((c) => cell(Math.min(o.p.getComponent(c), q.p.getComponent(c)) - R)), hi = [0, 1, 2].map((c) => cell(Math.max(o.p.getComponent(c), q.p.getComponent(c)) + R));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const at = key(x, y, z); if (!near.has(at)) near.set(at, []); near.get(at).push([own, o, q]); }
  } });
  for (let i = 0; i < P.count; i++) {
    if (thick[i] < 0.012) continue;
    p.fromBufferAttribute(P, i); let best = Infinity, r = 0;
    for (const [own, o, q] of near.get(key(cell(p.x), cell(p.y), cell(p.z))) ?? []) {
      if (own === whose[i]) continue;
      d.subVectors(q.p, o.p); const f = Math.min(1, Math.max(0, n.subVectors(p, o.p).dot(d) / Math.max(1e-9, d.lengthSq()))), R = o.r + (q.r - o.r) * f; n.addScaledVector(d, -f); const s = n.length() - R;
      if (s < best) { best = s; r = R; m.copy(n).normalize(); }
    }
    const k = Math.min(r, thick[i]) * 1.1 + 0.012, w = Math.min(1, Math.max(0, 0.5 - (0.5 * best) / k)); if (!(w > 0)) continue;
    n.fromBufferAttribute(N, i).lerp(m, w).normalize(); p.addScaledVector(n, k * w * (1 - w));
    P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/** Thin stalks: one tapering tube per curve (a list of points). */
function stalkGeometry(curves, r0, r1) {
  const pos = [], idx = [], t = V(), a = V(), b = V();
  for (const pts of curves) pts.forEach((p, i) => {
    const r = r0 + (r1 - r0) * (i / (pts.length - 1)), base = pos.length / 3;
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    a.set(1, 0.01, 0.2); a.addScaledVector(t, -t.dot(a)).normalize(); b.crossVectors(t, a);
    for (let s = 0; s < 5; s++) {
      const c = Math.cos((s / 5) * TAU) * r, e = Math.sin((s / 5) * TAU) * r;
      pos.push(p.x + a.x * c + b.x * e, p.y + a.y * c + b.y * e, p.z + a.z * c + b.z * e);
      if (i) { const w = base + s, x = base + ((s + 1) % 5); idx.push(w - 5, x - 5, w, w, x - 5, x); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------------------------- how a leaf takes light

const air = { time: uniform(0), sun: uniform(new THREE.Vector3(0, 1, 0)) };

/** Leaf material. `outline` cuts the leaf out of its sheet; `through` is the colour of light that comes through the
 * blade; `round` how far the shading follows the whole clump instead of each blade; `sway` metres of movement at the
 * blade's tip; `quilt` how much each side of a vein is tipped; `eye` colours a flower's middle. aTint colours one leaf,
 * aClump holds the clump's outward direction and how open to the sky the leaf is. `card`: a picture of whole sprays (sprays.js) in
 * place of an outline; which of its four a leaf shows goes by its tint. */
function leafMaterial(name, { outline, base, edge, vein, through, rough = 0.62, round = 0.5, sway = 0.02, veinWidth = 0.012, quilt = 0.3, ribs = 0, eye = null, eyeWide = [0.08, 0.27], dark = 0, blotch = 0.22, card = null }, solid = false) {
  const m = new THREE.MeshStandardNodeMaterial({ name, side: THREE.DoubleSide, roughness: rough, metalness: 0 });
  m.envMapIntensity = 0.7; m.alphaToCoverage = !solid;
  const tint = attribute('aTint', 'vec3'), clump = attribute('aClump', 'vec4'), C = (c) => vec3(...c);
  const place = card && uv().add(vec2(0.5, 0)).add(varying(vec2(step(0.5, fract(tint.y.mul(91.7))), step(0.5, fract(tint.y.mul(57.3)))))).mul(0.5), at = card && texture(card, place).toVar();
  // seen small, a picture of leaves thins out as it is averaged: what is left of each is made up again
  const full = card && at.a.mul(log2(length(fwidth(place)).mul(card.image.width).max(1)).min(5).mul(0.26).add(1)).mul(smoothstep(0.02, 0.26, dot(normalWorldGeometry.normalize(), positionWorld.sub(cameraPosition).normalize()).abs())).toVar(); // nor does one show from its edge
  const L = card ? vec4(full.sub(0.5), 1, 0, 0.5) : solid ? vec4(1, 1, 0, 0.6) : outline(uv()).toVar(), soft = fwidth(L.x).max(1e-5);
  if (card) m.opacityNode = saturate(L.x.div(soft.max(0.02)).add(0.5)), m.maskNode = L.x.greaterThan(soft.max(0.02).mul(-0.5)), m.maskShadowNode = texture(card, place).a.greaterThan(0.42);
  else if (!solid) m.opacityNode = saturate(L.x.div(soft).add(0.5)), m.maskNode = L.x.greaterThan(soft.mul(-0.5)), m.maskShadowNode = outline(uv()).x.greaterThan(0);
  const face3 = normalWorldGeometry.normalize().mul(faceDirection);
  // every leaf of a spray leans its own way, and stirs on its own stalk
  const stir = card && sin(air.time.mul(2.6).add(at.b.mul(61)).add(positionWorld.x.mul(2.3))).mul(sin(air.time.mul(0.55).add(positionWorld.x.mul(0.35)).add(positionWorld.z.mul(0.22))).mul(0.5).add(0.6)).mul(0.13);
  const blade = card ? leaning(face3, at.xy.mul(2).sub(1).add(vec2(stir, stir.mul(0.6))).mul(faceDirection).mul(1.25), uv()) : solid ? face3 : Fn(() => { const side = transformDirection(vec3(1, 0, 0), modelWorldMatrix); return normalize(face3.add(normalize(dFdx(positionWorld).mul(dFdx(L.z)).add(dFdy(positionWorld).mul(dFdy(L.z))).add(side.mul(1e-5))).mul(L.z.mul(quilt)).mul(fade(0.10, 0.6, fwidth(L.z))))); })();
  m.positionNode = Fn(() => {
    const p = positionLocal, reach = positionGeometry.z.abs().add(positionGeometry.x.abs().mul(0.5)), t = air.time;
    const gust = sin(t.mul(0.55).add(p.x.mul(0.35)).add(p.z.mul(0.22))).mul(0.5).add(0.6);
    const late = reach.mul(1.1); // a blade bends: its tip comes after its middle, and goes further
    const a = sin(t.mul(1.7).sub(late).add(p.x.mul(1.9)).add(p.z.mul(1.3))), b = cos(t.mul(2.3).sub(late).add(p.z.mul(2.1)).add(p.y.mul(1.7)));
    const moved = p.add(vec3(a, b.mul(0.7), b.mul(a)).mul(gust).mul(reach).mul(reach.mul(0.6).add(0.55)).mul(sway));
    if (!card) return moved;
    // a tree's boughs, each in its own time as the air goes through the crown
    const bough = t.mul(0.95).add(p.x.mul(0.55)).add(p.z.mul(0.45)).add(p.y.mul(0.5));
    return moved.add(vec3(sin(bough), sin(bough.mul(1.7).add(1)).mul(0.45), cos(bough.mul(0.8))).mul(gust).mul(0.05));
  })();
  m.normalNode = Fn(() => transformDirection(normalize(mix(blade, normalize(clump.xyz), round)), cameraViewMatrix))();
  m.colorNode = card ? Fn(() => {
    const face = mix(C(base).mul(0.35), C(base), smoothstep(0.08, 0.40, at.b)).toVar(); face.assign(mix(face, C(edge), smoothstep(0.42, 0.95, at.b)));
    face.mulAssign(varying(plainNoise(positionWorld.mul(1.7))).mul(0.22).add(1));
    const lit = face.mul(tint).mul(clump.w.mul(0.62).add(0.38)).toVar();
    return mix(lit, vec3(dot(lit, vec3(0.30, 0.52, 0.18))).mul(vec3(1.02, 0.98, 1.0)), uStylizedNight.mul(0.40)).mul(uStylizedNight.mul(0.25).add(1));
  })() : solid ? mix(C(base), C(edge), uv().y.mul(0.4).add(0.25)).mul(tint).mul(clump.w.mul(0.62).add(0.38)).mul(uStylizedNight.mul(0.25).add(1)) : Fn(() => {
    const px = fwidth(L.y).max(length(fwidth(uv())).mul(0.6)).max(1e-5) /* (astride a vein its distance is the same on both sides: the leaf's own size on the screen, or the vein breaks into dashes) */, rib = float(1).sub(smoothstep(0, px.mul(1.5).add(veinWidth), L.y)).mul(float(veinWidth).div(px).mul(1.5).min(1)), near = fade(0.06, 0.35, fwidth(L.w));
    const face = mix(C(base), C(edge), L.z.abs().mul(0.40).add(L.w.mul(0.45))).toVar();
    face.mulAssign(L.z.mul(0.16).add(1)); // one half of every blade is turned to the light
    if (ribs) face.mulAssign(sin(L.w.mul(ribs).sub(L.z.abs().mul(4))).mul(0.10).mul(fade(0.3, 1.2, fwidth(L.w.mul(ribs)))).add(1));
    face.mulAssign(noise(vec3(uv().mul(14), tint.y.mul(90))).mul(blotch).mul(near).add(1)); // blotches
    face.assign(mix(face, face.mul(vec3(1.5, 0.95, 0.45)), fade(0.0, 0.012, L.x).mul(0.45).mul(near))); // a dry rim
    if (dark) face.mulAssign(smoothstep(-0.12, 0.55, uv().y).mul(dark).add(1 - dark)); // the heart of the clump is dark
    face.assign(mix(face, C(vein), rib.mul(0.6)));
    if (eye) face.assign(mix(C(eye), face, smoothstep(...eyeWide, length(uv()))));
    const lit = face.mul(tint).mul(clump.w.mul(0.62).add(0.38)).toVar(); // by night the colour goes out of a leaf, and red goes first
    return mix(lit, vec3(dot(lit, vec3(0.30, 0.52, 0.18))).mul(vec3(1.02, 0.98, 1.0)), uStylizedNight.mul(0.40)).mul(uStylizedNight.mul(0.25).add(1));
  })();
  // Light that comes through the blade from behind, and the glow round a leaf held against the sun: from every lamp,
  // and only as much of it as the shadows leave.
  const faint = 0.5 * (0.30 * through[0] + 0.52 * through[1] + 0.18 * through[2]); // by night little colour comes through
  m.setupLightingModel = function (builder) {
    const model = THREE.MeshStandardNodeMaterial.prototype.setupLightingModel.call(this, builder), direct = model.direct.bind(model);
    model.direct = (data, b) => {
      const { lightDirection, lightColor, reflectedLight } = data, facing = transformDirection(card ? blade : face3, cameraViewMatrix);
      const behind = saturate(dot(facing, lightDirection).negate()), halo = pow(saturate(dot(positionViewDirection, lightDirection).negate()), 5).mul(0.7);
      const open = saturate(dot(transformDirection(normalize(clump.xyz), cameraViewMatrix), lightDirection).mul(0.45).add(0.62)).mul(clump.w);
      reflectedLight.directDiffuse.addAssign(mix(C(through), vec3(faint), uStylizedNight.mul(0.7)).mul(tint).mul(lightColor).mul(diffuseColor.g.div(tint.g.max(0.02).mul((base[1] + edge[1]) / 2)).clamp(0.45, 1.4)).mul(behind.mul(0.62).add(halo)).mul(open));
      direct(data, b);
    };
    const indirect = model.indirect.bind(model);
    model.indirect = (b) => { const much = share(varying(skyAt(positionWorld, vec3(0, 1, 0), 0.1)), normalize(mix(blade, normalize(clump.xyz), 0.6))); for (const light of [b.context.radiance, b.context.irradiance, b.context.iblIrradiance]) light.mulAssign(much); indirect(b); };
    return whereItReaches(model);
  };
  m.receivedShadowPositionNode = positionWorld.add(air.sun.mul(0.07)); // no blade shades its own other side
  return m;
}

const _m = new THREE.Matrix4(), _s = V();
/** One draw of many leaves: [{ p, q, s, tint, n, open }]. */
function leaves(name, geometry, material, list) {
  if (!list.length) return null;
  const g = geometry.clone(), mesh = new THREE.InstancedMesh(g, material, list.length);
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.tint)), 3));
  g.setAttribute('aClump', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.n.x, l.n.y, l.n.z, l.open])), 4));
  list.forEach((l, i) => mesh.setMatrixAt(i, _m.compose(l.p, l.q, _s.setScalar(l.s))));
  mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.renderOrder = 1; // after the buildings, which hide many of them
  mesh.computeBoundingSphere();
  return mesh;
}

/** A lily pad of radius 1: a notched disc, dished a little, its rim turned up in waves. uv: (angle 0..1 from the notch, radius). */
function lilyPad(rings = 9, sides = 110) {
  const pos = [], uvs = [], index = [], cut = 0.17;
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= sides; k++) {
    const r = (i / rings) ** 0.8, f = k / sides, a = cut * (0.35 + 0.65 * r) + f * (TAU - 2 * cut * (0.35 + 0.65 * r));
    const wave = 1 + 0.018 * Math.sin(a * 5 + 1) + 0.012 * Math.sin(a * 9);
    pos.push(Math.sin(a) * r * wave, 0.02 * Math.sin(a * 3) * r * r + 0.085 * r ** 9 * (0.75 + 0.45 * Math.sin(a * 4 + 2)), Math.cos(a) * r * wave);
    uvs.push(f, r);
    if (i && k) { const q = i * (sides + 1) + k, u = q - sides - 1; index.push(u - 1, q - 1, q, u - 1, q, u); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** Waxy green, paler where the stalk joins, veins running out and forking, the rim flushed red-brown. */
function padMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Leaf_LilyPad', side: THREE.DoubleSide, roughness: 0.36, metalness: 0 });
  const at = uv(), tint = attribute('aTint', 'vec3');
  const vein = (count, from) => { // distance to the nearest of `count` rays, in pad radii
    const d = at.x.mul(count).fract().sub(0.5).abs().sub(0.5).abs().mul(at.y).mul(TAU / count);
    return float(1).sub(smoothstep(0.003, float(0.016).add(fwidth(d)), d)).mul(smoothstep(from, from + 0.12, at.y));
  };
  const veins = () => vein(13, 0.02).max(vein(26, 0.5).mul(0.7)).mul(float(1).sub(smoothstep(0.8, 1, at.y).mul(0.6)));
  m.colorNode = Fn(() => {
    const mottle = noise(positionWorld.xz.mul(9)).mul(0.5).add(noise(positionWorld.xz.mul(31)).mul(0.3));
    const face = mix(vec3(0.165, 0.330, 0.070), vec3(0.070, 0.215, 0.048), smoothstep(0.0, 0.55, at.y)).mul(mottle.mul(0.45).add(1));
    const rim = mix(face, vec3(0.170, 0.075, 0.030), smoothstep(0.86, 1, at.y.add(mottle.mul(0.06))).mul(0.8));
    return mix(rim, vec3(0.20, 0.34, 0.10), veins().mul(0.55)).mul(tint).mul(uStylizedNight.mul(0.5).add(1));
  })();
  return m;
}

/** Turns a leaf so its tip points along `tip` and its face toward `face`. */
function aim(tip, face, roll = 0) {
  const z = tip.clone().normalize(), x = V().crossVectors(face, z).normalize(), y = V().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), roll));
}
const vary = (rand, amount) => { const v = 1 + (rand() - 0.5) * amount; return [v * (1 + (rand() - 0.5) * amount * 0.5), v, v * (1 + (rand() - 0.5) * amount * 0.5)]; };

// ---------------------------------------------------------------------------------------------- the garden

/** Maple leaves turn from the outside in: crimson in the shade, scarlet, then orange where the sun reaches. */
const AUTUMN = [[0.30, 0.020, 0.030], [0.52, 0.040, 0.030], [0.72, 0.095, 0.030], [0.86, 0.23, 0.045]];
const autumn = (t) => { const f = Math.min(2.999, Math.max(0, t * 3)), i = Math.floor(f); return AUTUMN[i].map((v, k) => v + (AUTUMN[i + 1][k] - v) * (f - i)); };

/** A tree: its wood, and its leaves in layers. `paint(open, rand)` colours a leaf by how much sky it sees. */
const PADS = { spread: [[4, 1.45, 0.62, 1.1, 0.4], [6, 2.35, -0.22, 1.12, 0.1]], full: [[5, 1.10, 1.15, 1.05, 0.2], [7, 2.00, 0.35, 1.10, 0.5], [8, 2.45, -0.60, 1.12, 0.1], [4, 1.20, -0.75, 1.0, 0.7]] }; // rings of boughs: how many, how far out, how high, how wide
function tree({ foot, crown, size = 1, leaves: count, pit }, rand, { leaf, paint, hang = 0.22, boughs = PADS.spread, deep = 0.15, old = false, ground = null, face = 0 }) {
  const F = V(...foot), C = V(...crown), pads = [{ c: V(0, 1.15, 0), r: 1.15 }];
  for (const [n, R, h, r, off] of boughs)
    for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU + (rand() - 0.5) * 0.5, k = 0.85 + rand() * 0.3; pads.push({ c: V(Math.cos(a) * R * k, h + (rand() - 0.5) * 0.6, Math.sin(a) * R * k), r: r * (0.85 + rand() * 0.3) }); }
  for (const p of pads) { p.c.multiplyScalar(size).add(C); p.r *= size; }
  const nodes = growSkeleton({ foot: F, fork: F.clone().lerp(C, 0.52).add(V(0, -0.2 * size, 0)), pads, rand, size, sway: old ? 0.17 : 0.12 });
  const twigs = nodes.filter((n) => n.r < 0.026 * Math.sqrt(size) && n.pad >= 0), list = [];
  for (let i = 0; i < count; i++) {
    const n = twigs[Math.floor(rand() * twigs.length)], pad = pads[n.pad], from = nodes[n.parent].p;
    const a = rand() * TAU, out = n.p.clone().sub(from).normalize().multiplyScalar(0.9).add(V(Math.cos(a), 0, Math.sin(a)));
    out.y = -hang - rand() * 0.5; out.normalize();
    const p = n.p.clone().addScaledVector(out, (0.02 + rand() * 0.13) * size).add(V(0, (rand() - 0.4) * deep * size, 0));
    const rx = (p.x - pad.c.x) / pad.r, rz = (p.z - pad.c.z) / pad.r, h = (p.y - pad.c.y) / (0.3 * size);
    const open = Math.min(1, Math.max(0.12, 0.62 + h * 0.42 + (rx * rx + rz * rz) * 0.22)), tone = vary(rand, 0.24);
    list.push({
      p, s: leaf * (0.78 + rand() * 0.44) * (0.55 + 0.45 * size), q: aim(out, V((rand() - 0.5) * 1.3, 1, (rand() - 0.5) * 1.3).addScaledVector(n.p.clone().sub(C).setY(0).normalize(), face), (rand() - 0.5) * 1.3),
      n: V(rx * 0.8, 0.75 + h * 0.4, rz * 0.8).normalize(), open, tint: paint(open, rand).map((c, k) => c * tone[k]),
    });
  }
  if (old || ground) rooted(nodes, pit ? pit * 0.95 : (ground ? 1.15 : 0.8) * size, rand, ground);
  return { nodes, list };
}

/** A clump of fronds; `into` is one list per kind of frond, upright to leaning, and the upright ones stand inside. */
function fernClump(at, { count, size, spread, rand, into, light = 1 }) {
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, a = i * GOLDEN + rand() * 0.5, out = V(Math.cos(a), 0, Math.sin(a));
    const k = Math.min(into.length - 1, Math.floor(t * into.length)), tone = vary(rand, 0.3), young = t < 0.25 ? 1.25 : 1;
    into[k].push({
      p: at.clone().addScaledVector(out, spread * Math.sqrt(t)), s: size * (0.72 + rand() * 0.42) * (0.8 + 0.2 * t), q: aim(out, UP, (rand() - 0.5) * 0.5),
      n: V(out.x * 0.7, 0.9, out.z * 0.7).normalize(), open: Math.min(1, 0.55 + 0.45 * t) * light, tint: [tone[0] * young * 1.05, tone[1] * young, tone[2] * 0.95],
    });
  }
}

/** (geometry, leaf) => true when no part of that leaf reaches into the slide's trough. */
function clearOfSlide() {
  const line = slideLine(), end = line.at(-1)[3], p = V();
  return (g, l) => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 5) {
      p.fromBufferAttribute(pos, i).multiplyScalar(l.s).applyQuaternion(l.q).add(l.p);
      if (p.x < -5 || p.x > 1.5 || p.z < 5 || p.z > 13) continue;
      const [s, d] = alongSlide(line, p.x, p.z);
      if (Math.abs(d) < 0.72 && s > 0 && s < end + 0.2 && p.y > line.find((q) => q[3] >= Math.min(s, end))[1] - 0.12) return false;
    }
    return true;
  };
}

const made = (root, re) => { const out = []; root.traverse((o) => { if (o.isMesh && !o.name.endsWith('_InkOutline') && re.test(o.material?.name ?? '')) out.push(o); }); return out; };
const middle = (c) => V().addVectors(c.min, c.max).multiplyScalar(0.5);

/** How a vine's stem lies over a balustrade and down the stone under it: [metres outward from the edge, height]. */
const OVER = { sea: [[-0.36, 0.93], [-0.18, 0.955], [-0.01, 0.88], [0.035, 0.55], [0.05, 0.16], [0.13, 0.05], [0.225, -0.03], [0.225, -0.35], [0.20, -0.60], [0.17, -1.5]], wall: [[-0.36, 0.93], [-0.18, 0.955], [-0.01, 0.88], [0.035, 0.5], [0.05, 0.14], [0.13, -0.02], [0.125, -0.20], [0.06, -0.5], [0.05, -1.75]] };

/** Grows the garden in place of the scene's flat foliage. `lines`: the terraces' edges (grounds.js). Returns { group, count,
 * update(time, dir, light) }, or null when the scene has no foliage nodes (L05_…) to stand in for. */
export function growFoliage(root, lines) {
  root.updateMatrixWorld(true);
  const flat = made(root, /^M_(Fern_|Monstera|Maple_|Orchid)/).filter((o) => o.name.startsWith('L05_')), wood = made(root, /^M_Bark/)[0];
  if (!flat.length || !lines) return null;
  const group = new THREE.Group(), rand = seeded(1121);
  group.name = 'SanctuaryFoliage';
  const add = (m) => { if (m) group.add(m); return m; };
  /** Leaves near by; from a little way off half as many, each larger (a maple keeps them all: fewer and larger ones clump against the sky); for the mirrors and the shadows a quarter. */
  // the leaves of one kind, by area where they are many
  const here = (list, geometry) => (list.length * geometry.index.count > 90000 ? byArea(list.length, (i) => [list[i].p.x, list[i].p.z]).map((part) => part.map((i) => list[i])) : list.length ? [list] : []);
  const close = (name, geometry, material, list) => { for (const part of here(list, geometry)) onlyNear(add(leaves(name, geometry, material, part))); };
  const spread = (name, geometry, look, list, far = null, [each, size] = [2, 1.36]) => {
    const material = look.isMaterial ? look : leafMaterial(...look), simple = far ? leafMaterial(`${look[0]}_Far`, look[1], true) : material;
    const parts = here(list, geometry), thin = (all, each, size) => leaves(name, far ?? geometry, simple, all.filter((_, i) => i % each === 0).map((l) => ({ ...l, s: l.s * size })));
    if (parts.length > 1) pairCut(parts.map((part) => [add(leaves(name, geometry, material, part)), add(thin(part, each, size))]), add(thin(list, each, size)), thin(list, 4, 1.8)); else if (parts.length) pair(add(leaves(name, geometry, material, list)), thin(list, 2, 1.36));
  };
  const plain = [], white = [], stems = []; // leaves, flowers and stems of every shrub and vine
  const green = (t) => { const v = vary(rand, 0.34), y = t > 0.86 ? 1.6 : 1; return [v[0] * y * 1.1, v[1] * y, v[2] * y * 0.9]; };

  // ---- trees
  const bark = [], crimson = [], canopy = [];
  PLAN.maples.forEach((t, k) => {
    const { nodes, list } = tree(t, seeded(77 + k * 13), { old: true, leaf: 0.128, paint: (open, r) => { const k = r(), c = autumn(open * 0.66 + (r() - 0.45) * 0.42); return k > 0.93 ? [0.40, 0.30, 0.045] : k > 0.86 ? [0.26, 0.10, 0.035] : c; } });
    bark.push(barkGeometry(nodes, k + 20)); crimson.push(...list);
    for (let i = 0; i < (t.pit ? 46 : 0); i++) { // what has already come down
      const a = rand() * TAU, r = 0.35 + Math.sqrt(rand()) * 2.4, p = V(t.foot[0] + Math.cos(a) * r, 0.02 + rand() * 0.008, t.foot[2] + Math.sin(a) * r);
      if (footDist(p.x, p.z) < -0.45 && !(p.x < -9.3 && p.z > -9.6 && p.z < 3.7)) crimson.push({ p, s: 0.10 + rand() * 0.05, q: aim(V(Math.cos(a * 7), 0, Math.sin(a * 7)), V((rand() - 0.5) * 0.3, 1, (rand() - 0.5) * 0.3)), n: UP, open: 0.8, tint: autumn(rand() * 0.8).map((c) => c * 0.8) });
    }
  });
  PLAN.greens.forEach((t, k) => {
    const { nodes, list } = tree(t, seeded(401 + k * 17), { ground: bankTop, face: 1.15, leaf: 0.43, hang: -0.05, boughs: PADS.full, deep: 0.62, paint: (open, r) => { const y = r() > 0.8 ? 1.5 : 1; return [y * (0.8 + open * 0.5), y * (0.85 + open * 0.3), 0.9]; } });
    bark.push(barkGeometry(nodes, k)); canopy.push(...list);
  });
  // no leaf grows into the bath house
  const outside = ({ p }) => { const u = 1 - Math.abs(p.x - ROOF.x) / ROOF.half; return u < 0.30 || p.z < ROOM.z0 - 0.7 || p.z > ROOM.z1 + 0.7 || p.y < ROOM.floor || p.y > ROOF.eave + ROOF.high * (0.52 * u + 0.48 * u * u) + 0.4; };
  for (const list of [crimson, canopy]) list.splice(0, list.length, ...list.filter(outside).sort((a, b) => b.open - a.open)); // the crown's outside first: it hides the rest, which then costs nothing
  const trunks = add(new THREE.Mesh(mergeGeometries(bark), lines.bark ? barkSkin(lines.bark) : wood.material)); trunks.name = 'TreeWood'; trunks.castShadow = trunks.receiveShadow = true; coarsen(trunks);
  const autumnLeaf = ['M_Leaf_Maple', { outline: mapleOutline, base: [0.84, 0.76, 0.76], edge: [1.14, 1.10, 1.0], vein: [1.35, 1.5, 1.3], through: [1.0, 0.72, 0.5], rough: 0.58, round: 0.35, sway: 0.05, veinWidth: 0.012, ribs: 40 }];
  const GREEN = { base: [0.020, 0.078, 0.017], edge: [0.062, 0.165, 0.030], vein: [0.16, 0.27, 0.08], through: [0.115, 0.215, 0.028] };
  spread('MapleLeaves', sheet([[-0.2, 0.46], [0.42, 0.80], [1.02, 0.26]], fold(0.16, 0.22)), autumnLeaf, crimson, kites([[0, 0, 1, 0.13], [0, 0.68, 0.93, 0.12], [0, -0.68, 0.93, 0.12], [0, 1.30, 0.74, 0.10], [0, -1.30, 0.74, 0.10]], fold(0.16, 0.22)), [1, 1]);
  const spray = (cut) => sheet(cut, (x, y) => [x, 0.30 * x * x - 0.24 * y * y, y]);
  const crowns = leafMaterial('M_Leaf_Canopy', { ...GREEN, card: sprayTexture(seeded(77)), rough: 0.56, round: 0.42, sway: 0.03 });
  // the great trees stand apart: most lamps end before they come to them, and need not be asked at every leaf
  if (lines.lamps) crowns.lightsNode = lights(lines.lamps.filter((l) => !l.distance || PLAN.greens.some(({ crown, size }) => l.position.distanceTo(V(...crown)) < l.distance + size * 3)));
  spread('CanopySprigs', spray([[0, 0.5], [0.5, 0.5], [1, 0.5]]), crowns, canopy);

  // ---- ferns: the bed, thinner where something else stands, and a few in every tree's pit
  const fernKinds = [frond(0.22, 0.95), frond(0.42, 1.35), frond(0.68, 1.65)], fronds = fernKinds.map(() => []);
  const LOW = PLAN.lanterns[0][1], taken = [...PLAN.lanterns.map(([x, , z]) => [x, z, 0.62]), ...PLAN.maples.map(({ foot: [x, , z] }) => [x, z, 0.5]), ...PLAN.blooms.map(([x, z]) => [x, z, 0.40])];
  for (let gx = -9; gx < 9; gx += 0.56) for (let gz = 7.6; gz < 19.4; gz += 0.56) {
    const x = gx + (rand() - 0.5) * 0.3, z = gz + (rand() - 0.5) * 0.3;
    if (!inBed(x, z) || taken.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) || rand() < 0.12) continue;
    fernClump(V(x, LOW + 0.05, z), { count: 8, size: 0.46 + rand() * 0.34, spread: 0.06, rand, into: fronds, light: 0.95 });
  }
  for (const { foot: [x, y, z], pit } of PLAN.maples) if (pit) for (let k = 0; k < 4; k++) { const a = k * GOLDEN + x; fernClump(V(x + Math.cos(a) * pit * 0.66, y + 0.10, z + Math.sin(a) * pit * 0.66), { count: 8, size: 0.36 + rand() * 0.14, spread: 0.04, rand, into: fronds }); }
  // the bank behind the walls: ferns under the trees, low bushes at the foot of the stone
  const bushes = [...PLAN.shrubs];
  for (let gx = -27; gx < 27; gx += 0.86) for (let gz = -21; gz < 4.5; gz += 0.86) {
    const x = gx + (rand() - 0.5) * 0.9, z = gz + (rand() - 0.5) * 0.9, e = -landDist(x, z), wall = footDist(x, z);
    if (wall < 0.35 || e < 1.15 || rand() < 0.16 || PLAN.greens.some(({ foot }) => Math.hypot(x - foot[0], z - foot[2]) < 0.85)) continue;
    if (wall < 1.3 && rand() < 0.5) bushes.push([x, bankTop(x, z) + 0.05, z, 0.42 + rand() * 0.34]); else fernClump(V(x, bankTop(x, z) + 0.02, z), { count: 9, size: 0.62 + rand() * 0.42, spread: 0.10, rand, into: fronds, light: 0.9 });
  }
  const fern = leafMaterial('M_Leaf_Fern', { outline: fernOutline(17), base: [0.026, 0.092, 0.018], edge: [0.090, 0.225, 0.036], vein: [0.15, 0.27, 0.07], through: [0.20, 0.44, 0.05], rough: 0.52, round: 0.34, sway: 0.035, veinWidth: 0.0016, quilt: 0.45, ribs: 46, dark: 0.7 });
  // no frond passes through the pool's rim or the wall behind the bed
  const spine = V(), clear = clearOfSlide(), overStone = (g, l) => {
    const pos = g.attributes.position; if (l.p.y > -0.6) return true;
    for (let i = 0; i < pos.count; i += 3) { spine.fromBufferAttribute(pos, i).multiplyScalar(l.s).applyQuaternion(l.q).add(l.p); if ((spine.y < -1.66 && basinEdge(spine.x, spine.z) < 0.47) || upperEdge(spine.x, spine.z) < 0.03) return false; }
    return true;
  };
  fernKinds.forEach((g, k) => spread(`FernFronds_${k}`, g, fern, fronds[k].filter((l) => clear(g, l) && overStone(g, l))));

  // ---- monsteras in their pots
  const broad = [], petioles = [];
  for (const [px, py, pz, k] of PLAN.monsteras) {
    const at = V(px, py + 0.79 * k, pz), R = 0.50 * k;
    for (let i = 0; i < 14; i++) { // leaves held out on long stalks, the old ones low and wide
      const t = (i + 0.4) / 14, a = i * GOLDEN + rand() * 0.4, out = V(Math.cos(a), 0, Math.sin(a));
      const tip = at.clone().addScaledVector(out, R * (0.30 + 1.05 * t)).add(V(0, R * (2.9 - 2.0 * t + rand() * 0.3), 0));
      const from = at.clone().addScaledVector(out, R * 0.16), knee = from.clone().lerp(tip, 0.55).add(V(0, R * 0.42, 0));
      petioles.push(new THREE.QuadraticBezierCurve3(from, knee, tip).getPoints(8));
      const hang = 0.12 + t * 0.55 + rand() * 0.25;
      broad.push({
        p: tip, s: R * (1.0 + 0.55 * t + rand() * 0.2), q: aim(V(out.x, -hang, out.z), V(out.x * 0.5 + (rand() - 0.5) * 0.5, 1, out.z * 0.5 + (rand() - 0.5) * 0.5)),
        n: V(out.x * 0.6, 0.9, out.z * 0.6).normalize(), open: 1 - 0.4 * t, tint: i < 3 ? [1.5, 1.45, 1.1] : vary(rand, 0.26),
      });
    }
  }
  spread('MonsteraLeaves', sheet([[-0.17, 0.30], [0.08, 0.55], [0.36, 0.55], [0.68, 0.45], [1.0, 0.12]], (x, t) => [x, 0.20 * Math.abs(x) - 0.55 * x * x - 0.30 * t * Math.abs(t), t], 2), leafMaterial('M_Leaf_Monstera', { outline: monsteraOutline, base: [0.016, 0.082, 0.024], edge: [0.036, 0.150, 0.036], vein: [0.16, 0.30, 0.10], through: [0.085, 0.235, 0.030], rough: 0.47, round: 0.24, sway: 0.03, veinWidth: 0.007, quilt: 0.22 }), broad);

  // ---- moth orchids: strap leaves, and arching sprays that carry their flowers two by two
  const flowers = [], buds = [], sprays = [], straps = [];
  const orchid = (at, k, { count = 4, pink = 0, low = false } = {}) => {
    for (let i = 0; i < 9; i++) { const a = i * GOLDEN + rand() * 0.5, out = V(Math.cos(a), low ? -0.15 : 0.35 + rand() * 0.3, Math.sin(a)); straps.push({ p: at.clone().add(V(out.x * 0.03, 0, out.z * 0.03)), s: k * (0.30 + rand() * 0.12), q: aim(out, UP), n: V(out.x * 0.5, 0.9, out.z * 0.5).normalize(), open: 0.6 + rand() * 0.4, tint: vary(rand, 0.3) }); }
    for (let c = 0; c < count; c++) {
      const a = c * GOLDEN + rand() * 0.8, out = V(Math.cos(a), 0, Math.sin(a)), H = k * (low ? 0.22 : 0.50 + rand() * 0.2), W = k * (0.26 + rand() * 0.12);
      const curve = Array.from({ length: 12 }, (_, j) => { const t = j / 11; return at.clone().addScaledVector(out, W * (0.12 * t + 0.95 * t * t)).add(V(0, H * (1.9 * t - 0.95 * t ** 2.4), 0)); });
      sprays.push(curve);
      curve.slice(-3).forEach((p, j) => { const side = j % 2 ? 1 : -1, d = V(out.x * 0.5 - out.z * side * 0.8, 0.15 - j * 0.25, out.z * 0.5 + out.x * side * 0.8).normalize(); buds.push({ p: p.clone(), s: k * (0.050 - j * 0.009), q: aim(d, UP), n: d, open: 1, tint: [1, 1, 1] }); });
      curve.slice(4, -3).forEach((p, j) => { const side = j % 2 ? 1 : -1, n = V(out.x * 0.7 - out.z * side * 0.55, 0.12 + rand() * 0.25, out.z * 0.7 + out.x * side * 0.55).normalize(), blush = pink > 0.5 ? [1, 0.50, 0.78] : [1, 0.98, 0.95]; flowers.push({ p: p.clone().addScaledVector(n, 0.035 * k), s: k * (0.092 - j * 0.005) * (0.9 + rand() * 0.2), q: aim(UP.clone().addScaledVector(n, -n.y), n), n, open: 1, tint: blush.map((v) => v * (0.94 + rand() * 0.1)) }); });
    }
  };
  PLAN.orchids.forEach(([x, y, z, k], i) => orchid(V(x, y + 0.385 * k, z), k * 1.25, { count: 5, pink: i % 3 === 1 ? 1 : 0 }));
  PLAN.blooms.forEach(([x, z], i) => { for (let c = 0; c < 3; c++) orchid(V(x + Math.cos(c * 2.1 + i) * 0.17, LOW + 0.06, z + Math.sin(c * 2.1 + i) * 0.17), 1.2, { count: 3, pink: i % 4 === 3 ? 1 : 0 }); });
  for (const [x, y, z] of lines.hangs ?? []) { orchid(V(x, y - 0.60, z), 0.95, { count: 5, pink: Math.round(x + z) % 3 === 0 ? 1 : 0, low: true }); }
  spread('OrchidBlossoms', dish(1.04, 0.13), leafMaterial('M_Leaf_Orchid', { outline: petalOutline(MOTH, 0.12), base: [0.80, 0.60, 0.58], edge: [0.94, 0.89, 0.85], vein: [0.82, 0.56, 0.60], through: [0.9, 0.72, 0.66], rough: 0.46, round: 0.12, quilt: 0.75, sway: 0.006, ribs: 26, blotch: 0.05, eye: [0.62, 0.085, 0.24], eyeWide: [0.04, 0.52] }), flowers);
  close('OrchidLips', orchidLip(), leafMaterial('M_Leaf_OrchidLip', { base: [0.92, 0.50, 0.05], edge: [0.66, 0.075, 0.27], through: [0.8, 0.2, 0.3], rough: 0.42, round: 0.1, sway: 0.006 }, true), flowers);
  close('OrchidBuds', bud(), leafMaterial('M_Leaf_OrchidBud', { base: [0.26, 0.36, 0.085], edge: [0.80, 0.52, 0.50], through: [0.5, 0.5, 0.2], rough: 0.45, round: 0.1, sway: 0.006 }, true), buds);
  spread('OrchidStraps', sheet([[0, 0.05], [0.2, 0.13], [0.45, 0.15], [0.7, 0.14], [1, 0.05]], fold(0.35, 0.42)), leafMaterial('M_Leaf_Strap', { ...GREEN, outline: ovalOutline(0.135), rough: 0.36, round: 0.4, sway: 0.01, veinWidth: 0.008 }), straps);

  // ---- vines with white flowers, thrown over the balustrades and hanging down the stone
  const runs = { sea: { w: lines.front, y: LOW, at: PLAN.sea, ok: (q) => q.z > 8.4 }, wall: { w: lines.up, y: 0, at: PLAN.wall, ok: (q) => q.z > 4.4 } };
  for (const [kind, { w, y, at, ok }] of Object.entries(runs)) for (const [x, span] of at) {
    let s0 = 0, least = 9; for (let s = 0; s < w.long; s += 0.05) { const q = w.at(s), d = Math.abs(q.x - x); if (ok(q) && d < least) { least = d; s0 = s; } }
    const L = OVER[kind], run = [0]; for (let i = 1; i < L.length; i++) run.push(run[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    const lie = (d) => { let i = 1; while (i < L.length - 1 && run[i] < d) i++; const t = Math.min(1, (d - run[i - 1]) / (run[i] - run[i - 1])); return [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t]; };
    const old = 0.55 + 1.0 * rand(), crown = (rand() - 0.5) * 0.7, wide = span * (0.75 + 0.55 * rand()); // no two plants are the same age, nor fullest in the middle
    for (let n = Math.round(wide * 11), c = 0; c < n; c++) {
      const u = (c + 0.5) / n - 0.5, off = u - crown, long = Math.min(run.at(-1), Math.max(0.35, (0.65 + rand() ** 1.6 * 2.1) * old * (1.15 - 1.9 * off * off))), stem = []; let s = s0 + u * wide, drift = (rand() - 0.5) * 0.3;
      for (let d = 0; d < long; d += 0.055) {
        drift += (rand() - 0.5) * 0.22; drift *= 0.94; s += drift * 0.055;
        const [out, up] = lie(d), q = w.at(s), lift = 0.012 + rand() * 0.03, p = V(q.x + q.nx * (out + lift), y + up + (up > 0.9 ? lift : 0), q.z + q.nz * (out + lift)), face = V(q.nx, up > 0.9 ? 1.4 : 0.45, q.nz);
        if (Math.round(d / 0.055) % 3 === 0) stem.push(p.clone());
        for (let e = 0; e < 2; e++) { const side = e ? 1 : -1, tip = V(q.tx * side * (0.6 + rand() * 0.6) + q.nx * 0.35, -0.55 - rand() * 0.6 + (up > 0.9 ? 0.6 : 0), q.tz * side * (0.6 + rand() * 0.6) + q.nz * 0.35); plain.push({ p: p.clone().add(V((rand() - 0.5) * 0.07, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.07)), s: (0.080 + rand() * 0.055) * (1.1 - 0.35 * (d / long)), q: aim(tip, face.clone().add(V((rand() - 0.5) * 0.7, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.7))), n: face.clone().normalize(), open: 0.45 + rand() * 0.55, tint: green(rand()) }); }
        if (rand() < 0.055) { const nn = face.clone().add(V((rand() - 0.5) * 0.8, 0.1, (rand() - 0.5) * 0.8)).normalize(); white.push({ p: p.clone().addScaledVector(nn, 0.055), s: 0.056 + rand() * 0.022, q: aim(UP.clone().addScaledVector(nn, -nn.y), nn), n: nn, open: 1, tint: [1, 0.99, 0.95] }); }
      }
      if (stem.length > 2) stems.push(stem);
    }
  }
  // ---- the same vine up the siphon: over each leg to the belt, and on up two sides of the glass
  const climb = (line, thick) => {
    const path = new THREE.CatmullRomCurve3(line.map(({ p }) => p)), long = path.getLength(), stem = [], n = Math.round(long / 0.05);
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = path.getPointAt(t), T = path.getTangentAt(t), q = line[Math.min(line.length - 1, Math.round(path.getUtoTmapping(t) * (line.length - 1)))], face = q.n, side = V().crossVectors(T, face).normalize();
      p.addScaledVector(side, 0.035 * Math.sin(i * 0.31 + p.x * 7)); if (i % 2 === 0) stem.push(p.clone());
      for (let e = 0; e < thick * (1 - 0.55 * t); e++) {
        const s = e % 2 ? 1 : -1, nn = face.clone().addScaledVector(side, s * 0.5).add(V((rand() - 0.5) * 0.8, 0.25 + (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.8));
        plain.push({ p: p.clone().addScaledVector(side, s * rand() * 0.06).addScaledVector(face, 0.015 + rand() * 0.05), s: (0.092 + rand() ** 2 * 0.095) * (1 - 0.35 * t), q: aim(side.clone().multiplyScalar(s * (0.5 + rand())).add(V(0, -0.5 - rand() * 0.6, 0)), nn), n: nn.clone().normalize(), open: 0.5 + rand() * 0.5, tint: green(rand()) });
      }
      if (rand() < 0.09) { const nn = face.clone().add(V((rand() - 0.5) * 0.7, 0.2, (rand() - 0.5) * 0.7)).normalize(); white.push({ p: p.clone().addScaledVector(nn, 0.075), s: 0.060 + rand() * 0.022, q: aim(UP.clone().addScaledVector(nn, -nn.y), nn), n: nn, open: 1, tint: [1, 0.99, 0.95] }); }
    }
    stems.push(stem);
  };
  const about = (a, r, y, up = 0) => ({ p: V(TOWER.x + Math.cos(a) * r, y, TOWER.z + Math.sin(a) * r), n: V(Math.cos(a), up, Math.sin(a)).normalize() });
  for (let k = 0; k < 4; k++) climb([[1.80, -1.42], [1.80, -1.05], [1.79, -0.62], [1.74, -0.22], [1.58, 0.16], [1.36, 0.42], [1.10, 0.61], [0.90, 0.72]].map(([r, y], i) => about(TAU / 8 + (k * TAU) / 4 + 0.02 * Math.sin(i * 2 + k), r, y, Math.max(0, (i - 2) * 0.35))), [6, 4, 5, 3][k]);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) { // and shoots that let go of the iron and hang
    const a = TAU / 8 + (k * TAU) / 4, r = [1.78, 1.66, 1.42, 1.14, 0.95][j], y = [-0.45, 0.02, 0.38, 0.62, 0.72][j], long = 0.28 + rand() * 0.55, side = (j % 2 ? 1 : -1) * (0.13 + rand() * 0.05) / r;
    climb([about(a, r, y, 0.6), about(a + side * 0.7, r + 0.05, y + 0.02, 0.3), about(a + side, r + 0.05, y - long * 0.4), about(a + side * 1.1, r + 0.03, y - long)], 3);
  }
  for (const [a, top] of [[3.95, 3.7], [5.6, 2.9]]) climb(Array.from({ length: 9 }, (_, i) => about(a + 0.16 * Math.sin(i * 1.1) - i * 0.03, i ? 0.72 : 0.90, 0.80 + (i / 8) * (top - 0.80))), 3.4);
  // ---- low shrubs with the same flowers, by the bath house and along the walls
  for (const [x, y, z, r] of bushes) for (let i = 0, n = Math.round(340 * r * r / 0.16); i < n; i++) {
    const a = i * GOLDEN, up = 1 - (i + 0.5) / n, side = Math.sqrt(1 - up * up), d = V(Math.cos(a) * side, up * 0.85, Math.sin(a) * side), deep = 0.62 + 0.38 * Math.sqrt(rand()), p = V(x, y, z).addScaledVector(d, r * deep * (0.88 + 0.16 * Math.sin(a * 3 + x)));
    plain.push({ p, s: 0.10 + rand() * 0.06, q: aim(d.clone().add(V((rand() - 0.5), 0.1 - rand() * 0.5, (rand() - 0.5))), d.clone().add(V(0, 0.8, 0))), n: d.clone().normalize(), open: Math.max(0.2, (deep - 0.55) * 2.2) * (0.6 + 0.4 * up), tint: green(rand()) });
    if (deep > 0.94 && rand() < 0.11) white.push({ p: p.clone().addScaledVector(d, 0.05), s: 0.060 + rand() * 0.02, q: aim(UP.clone().addScaledVector(d, -d.y).add(V(0.01, 0, 0)), d), n: d.clone().normalize(), open: 1, tint: [1, 0.99, 0.95] });
  }
  // ---- the sprigs tied to the easel: a flower, and leaves fanned out behind it
  for (const [p, n, size] of lines.posies ?? []) {
    const flat = V().crossVectors(UP, n).normalize(), up = V().crossVectors(n, flat);
    white.push({ p: p.clone().addScaledVector(n, 0.030), s: size, q: aim(up, n), n, open: 1, tint: [1, 0.99, 0.95] });
    for (let k = 0; k < 5; k++) { const a = k * (TAU / 5) + rand() * 0.7, d = flat.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); plain.push({ p: p.clone().addScaledVector(d, size * 0.35).addScaledVector(n, 0.014 - 0.004 * k), s: size * (1.1 + rand() * 0.5), q: aim(d.clone().addScaledVector(n, -0.12), n.clone().addScaledVector(d, 0.12)), n, open: 0.9, tint: green(rand()) }); }
  }
  spread('VineLeaves', sheet([[0, 0.30], [1, 0.27]], fold(0.30, 0.14)), ['M_Leaf_Vine', { outline: ovalOutline(0.33, 0.10), base: [0.022, 0.090, 0.018], edge: [0.074, 0.205, 0.034], vein: [0.22, 0.34, 0.12], through: [0.18, 0.42, 0.05], rough: 0.50, round: 0.4, sway: 0.03, ribs: 34 }], plain, kites([[0, 0, 1, 0.27]], fold(0.30, 0.14)));
  spread('WhiteFlowers', dish(1.04, 0.16), ['M_Leaf_WhiteFlower', { outline: petalOutline(FIVE, 0.14), base: [0.90, 0.84, 0.70], edge: [0.93, 0.91, 0.86], vein: [0.86, 0.80, 0.66], through: [0.8, 0.76, 0.66], rough: 0.55, round: 0.2, sway: 0.02, ribs: 20, blotch: 0.05, eye: [0.86, 0.46, 0.05] }], white, kites([0, 1, 2, 3, 4].map((k) => [0, (k * TAU) / 5, 0.98, 0.34]), (x, t) => [x, 0.16 * (x * x + t * t), t]));

  for (const [name, curves, color, r0, r1] of [['MonsteraStalks', petioles, 0x3f7a33, 0.015, 0.009], ['OrchidStems', sprays, 0x4b7a3a, 0.006, 0.003], ['VineStems', stems, 0x4a3b2a, 0.008, 0.004]]) {
    if (!curves.length) continue;
    const m = new THREE.Mesh(stalkGeometry(curves, r0, r1), new THREE.MeshStandardMaterial({ name: `M_${name}`, color, roughness: 0.6 }));
    m.name = name; m.castShadow = m.receiveShadow = true; add(m); coarsen(m, 0.006);
  }

  // lily pads: the scene's flat discs give the places
  const discs = made(root, /^M_Lily_Pad/);
  spread('LilyPads', lilyPad(), padMaterial(), discs.flatMap(pieces).map((c) => {
    const a = rand() * TAU;
    return { p: middle(c).setY(c.max.y - 0.006), s: (c.max.x - c.min.x + c.max.z - c.min.z) / 4, q: aim(V(Math.cos(a), 0, Math.sin(a)), UP), n: UP, open: 1, tint: vary(rand, 0.3) };
  }));
  // and their flowers: three rings of petals, white flushed pink at the tips, round a tuft of gold
  const lotus = made(root, /^M_Lotus_White/), hearts = lotus.flatMap(() => made(root, /^M_Brass/).filter((o) => /Lilies/.test(o.name))).flatMap(pieces).map(middle).filter((c, i, all) => all.findIndex((d) => d.distanceTo(c) < 0.3) === i), petals = [], gold = [];
  for (const c of hearts) { const base = c.clone().setY(-0.062), size = 0.165 + rand() * 0.03;
    for (const [n, up, long, turn] of [[8, 0.22, 1.0, 0], [8, 0.62, 0.92, 0.39], [6, 1.05, 0.74, 0.2]]) for (let i = 0; i < n; i++) { const a = turn + ((i + (rand() - 0.5) * 0.25) / n) * TAU + c.x, e = up + (rand() - 0.5) * 0.16, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), face = V(-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)); petals.push({ p: base.clone().addScaledVector(d, 0.012), s: size * long * (0.94 + rand() * 0.12), q: aim(d, face), n: face, open: 1, tint: vary(rand, 0.06) }); }
    for (let i = 0; i < 22; i++) { const a = i * GOLDEN, t = Math.sqrt((i + 0.5) / 22), d = V(Math.cos(a) * t * 0.55, 1, Math.sin(a) * t * 0.55).normalize(); gold.push({ p: base.clone().add(V(Math.cos(a) * t * 0.026, 0.018, Math.sin(a) * t * 0.026)), s: 0.044 - t * 0.010, q: aim(d, V(Math.cos(a), 0, Math.sin(a))), n: d, open: 1, tint: vary(rand, 0.2) }); }
  }
  const lily = add(leaves('LilyFlowers', lilyPetal(), leafMaterial('M_Leaf_LilyFlower', { base: [1.06, 0.94, 0.78], edge: [1.04, 0.50, 0.52], through: [1.1, 0.74, 0.62], rough: 0.42, round: 0.15, sway: 0 }, true), petals));
  if (lily) onlyNear(add(leaves('LilyGold', blobs([[0, 0, 0.45, 0.11, 0.11, 0.50]], 0.95), leafMaterial('M_Leaf_LilyGold', { base: [0.80, 0.36, 0.02], edge: [0.95, 0.62, 0.06], through: [0.8, 0.5, 0.1], rough: 0.5, round: 0.2, sway: 0 }, true), gold)));
  for (const o of [...discs, ...lotus, ...made(root, /^M_Brass/).filter((q) => /Lilies/.test(q.name)), ...flat, wood]) o.visible = false;
  let count = 0; group.traverse((o) => { if (o.isInstancedMesh) count += o.count; });
  return {
    group, count,
    /** time in seconds; dir: the sun's or moon's direction. */
    update(time, dir) { air.time.value = time; air.sun.value.copy(dir).normalize(); },
  };
}
