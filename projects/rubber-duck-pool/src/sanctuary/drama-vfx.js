// Steam-Flagship Instanced Drama VFX, Living Ecosystem (Koi, Coastal Seagulls, Weather Particles),
// World-Space Diegetic Emote Pops & Refined Bamboo Fishing Rig + 3D Catch Reveal.
// Minimal GPU overhead (~10 batched draw calls total); deterministic Mulberry32 PRNG (seeded-sim compliant).

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, clamp, cos, float, instanceIndex, length, materialOpacity, max, mix, normalView, output, positionGeometry,
  positionLocal, pow, sin, smoothstep, step, uniform, uniformArray, uv, vec3, vec4,
} from 'three/tsl';
import { noise } from './noise.js';
import { softRings } from './waterworks.js';
import { makeCatch, makeTackle, makeYuzu } from './tackle.js';
import { seaLevel } from './tsl-shaders.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UNDER_WATER } from './pool-light.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const b2t = (x, y, z) => new THREE.Vector3(x, z, -y);

// Subtle drifting firefly beacons above the 5 interactive places (Zero-UI 30s readability)
const STATION_BEACONS = [
  { role: 'book',     pos: b2t(-9.12, -5.10, 1.38), color: 0xb6e4ff },
  { role: 'onsen',    pos: b2t(-10.50, 3.20, 2.25), color: 0xffc876 },
  { role: 'atelier',  pos: b2t(2.85, -5.57, 1.82),  color: 0xffd86e },
  { role: 'campfire', pos: b2t(-8.60, -14.20, -1.10), color: 0xff8c3e },
  { role: 'fishing',  pos: b2t(-3.80, -22.25, -0.75), color: 0xffcf74 },
];

// Anchored directly into the handcrafted Blender Coastal Hinoki Pier rod saddle (X=-3.80, Y=-22.42, Z=-1.40)
const PIER_POS = b2t(-3.80, -22.42, -1.04);
export const BOBBER_REST_POS = b2t(-4.15, -28.60, -4.13);
const BOBBER_CAST_POS = b2t(-4.30, -30.40, -4.13);
/** Where one looks from once the line is out: at the pier's end, the rod's tip and the float both in view, the float clear above the words. */
export const FISHING_VIEW = { pos: b2t(-3.22, -21.7, -0.36), target: b2t(-4.02, -27, -2.2), fov: 56 };

function coloredPart(geo, hex, pos = null, rot = null, scale = null) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (scale) g.scale(scale[0], scale[1], scale[2]);
  if (rot) {
    if (rot[0]) g.rotateX(rot[0]);
    if (rot[1]) g.rotateY(rot[1]);
    if (rot[2]) g.rotateZ(rot[2]);
  }
  if (pos) g.translate(pos[0], pos[1], pos[2]);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const count = g.attributes.position.count;
  const col = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.dispose();
  return g;
}

/** Stations [[...], ...] as a smooth curve: at(t) for t in 0..1 gives the numbers in between. */
const smooth = (stations) => {
  const curve = new THREE.CatmullRomCurve3(stations.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), v = new THREE.Vector3();
  return (t) => curve.getPoint(t, v).toArray();
};

/** A koi, nose to +z, about half a metre long. `fin` is (0, 0) on the body; on a fin, how far out and how far across. */
export function buildKoiGeo() {
  const RINGS = 26, SIDES = 16, NOSE = 0.21, LENGTH = 0.4, pos = [], fin = [], idx = [];
  const vert = (p, f = [0, 0]) => { pos.push(...p); fin.push(...f); return pos.length / 3 - 1; };
  // [how far down the fish, half its width, half its height]
  const body = smooth([[0, 0.001, 0.001], [0.015, 0.016, 0.012], [0.06, 0.030, 0.025], [0.15, 0.041, 0.041], [0.28, 0.047, 0.053], [0.42, 0.045, 0.055], [0.57, 0.037, 0.047], [0.72, 0.026, 0.035], [0.87, 0.014, 0.024], [1, 0.006, 0.020]]);
  for (let i = 0; i <= RINGS; i++) {
    const [u, wide, tall] = body(i / RINGS);
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      vert([Math.cos(a) * wide, Math.sin(a) * tall * (Math.sin(a) > 0 ? 1 : 0.86), NOSE - LENGTH * u]);
    }
  }
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) {
    const p = i * SIDES + k, q = i * SIDES + ((k + 1) % SIDES);
    idx.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
  }
  // a fin spreads from a line on the body to a curved edge
  const spread = (from, to, edge) => {
    const ROWS = 3, COLS = 14, at = smooth(edge), first = pos.length / 3;
    for (let i = 0; i <= ROWS; i++) for (let k = 0; k <= COLS; k++) {
      const v = k / COLS, s = i / ROWS, tip = at(v);
      vert(from.map((f, n) => (f + (to[n] - f) * v) * (1 - s) + tip[n] * s), [Math.max(s, 0.02), v]);
    }
    for (let i = 0; i < ROWS; i++) for (let k = 0; k < COLS; k++) {
      const p = first + i * (COLS + 1) + k;
      idx.push(p, p + 1, p + COLS + 1, p + 1, p + COLS + 2, p + COLS + 1);
    }
  };
  const tail = NOSE - LENGTH + 0.006;
  spread([0, 0.018, tail], [0, -0.016, tail], [[0, 0.070, tail - 0.118], [0, 0.056, tail - 0.114], [0, 0.026, tail - 0.074], [0, 0, tail - 0.056], [0, -0.026, tail - 0.072], [0, -0.052, tail - 0.106], [0, -0.064, tail - 0.108]]);
  spread([0, 0.050, 0.055], [0, 0.034, -0.075], [[0, 0.074, 0.045], [0, 0.084, 0.022], [0, 0.074, -0.022], [0, 0.056, -0.066], [0, 0.040, -0.096]]);
  for (const m of [-1, 1]) {
    spread([m * 0.036, -0.020, 0.115], [m * 0.036, -0.024, 0.088], [[m * 0.076, -0.028, 0.126], [m * 0.108, -0.034, 0.118], [m * 0.122, -0.038, 0.092], [m * 0.108, -0.038, 0.064], [m * 0.070, -0.034, 0.062]]);
    spread([m * 0.026, -0.036, -0.015], [m * 0.022, -0.036, -0.035], [[m * 0.050, -0.044, -0.012], [m * 0.070, -0.048, -0.028], [m * 0.068, -0.048, -0.052], [m * 0.040, -0.044, -0.060]]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('fin', new THREE.Float32BufferAttribute(fin, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A gull gliding to +z, 1.4 m across: a white body, grey wings with the bend at the wrist, black tips. */
export function buildSeagullGeo() {
  const body = coloredPart(new THREE.SphereGeometry(0.1, 14, 10), 0xf6f7f6, [0, 0, 0], null, [0.72, 0.62, 1.9]);
  const head = coloredPart(new THREE.SphereGeometry(0.052, 12, 8), 0xf8f9f8, [0, 0.022, 0.185], null, [0.92, 0.9, 1.15]);
  const beak = coloredPart(new THREE.ConeGeometry(0.014, 0.07, 8), 0xe8a52c, [0, 0.014, 0.27], [Math.PI * 0.5, 0, 0]);
  const pos = [], col = [], idx = [];
  const strip = (at, colour, cols, rows) => {
    const first = pos.length / 3;
    for (let i = 0; i <= cols; i++) for (let k = 0; k <= rows; k++) {
      const u = i / cols, v = k / rows; pos.push(...at(u, v)); col.push(...colour(u, v));
    }
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
      const p = first + i * (rows + 1) + k; idx.push(p, p + rows + 1, p + 1, p + 1, p + rows + 1, p + rows + 2);
    }
  };
  // the wing from the shoulder to its tip: [out, up, leading edge], [out, up, trailing edge]
  const lead = smooth([[0.02, 0.03, 0.09], [0.2, 0.075, 0.13], [0.35, 0.1, 0.15], [0.52, 0.085, 0.09], [0.66, 0.055, 0.0], [0.74, 0.04, -0.075]]);
  const trail = smooth([[0.02, 0.025, -0.09], [0.2, 0.065, -0.05], [0.35, 0.085, -0.035], [0.5, 0.075, -0.06], [0.63, 0.05, -0.08], [0.73, 0.038, -0.09]]);
  for (const m of [-1, 1]) strip((u, v) => {
    const a = lead(u), b = trail(u), y = a[1] + (b[1] - a[1]) * v + Math.sin(v * Math.PI) * 0.014;
    return [m * (a[0] + (b[0] - a[0]) * v), y, a[2] + (b[2] - a[2]) * v];
  }, (u, v) => (u > 0.84 ? [0.05, 0.05, 0.06] : v > 0.8 ? [0.9, 0.91, 0.91] : [0.46, 0.5, 0.54]), 18, 4);
  strip((u, v) => [(u - 0.5) * (0.06 + v * 0.13), 0.01, -0.15 - v * 0.13 + Math.abs(u - 0.5) * 0.03 * v], () => [0.93, 0.94, 0.94], 6, 2);
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  skin.setIndex(idx); skin.computeVertexNormals();
  const parts = [body, head, beak].map((g) => { g.deleteAttribute('uv'); return g; });
  const merged = mergeGeometries([...parts, skin].map((g) => (g.index ? g.toNonIndexed() : g)), false);
  parts.forEach((g) => g.dispose()); skin.dispose();
  return merged;
}

// What a duck says, in a soap bubble: each mark drawn in a box 2 by 2 about the origin, in the paint it is called in.
const path = (d) => new Path2D(d), star = (n, r0, r1, turn = 0) => { const p = new Path2D(); for (let i = 0; i < n * 2; i++) { const a = turn + (i * Math.PI) / n, r = i % 2 ? r1 : r0; p.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } p.closePath(); return p; };
const DROP = 'M0,-1 C.18,-.55 .62,-.1 .62,.32 A.62,.62 0 0 1 -.62,.32 C-.62,-.1 -.18,-.55 0,-1Z', zee = (ink, x, y, s, turn) => ink.at(x, y, s, turn, () => ink.line('M-.62,-.72 H.62 L-.62,.72 H.62', '#3f6ea6', 0.34));
const EMOTES = {
  spark: (ink) => ink.fill('M.28,-1 L-.62,.14 H-.06 L-.3,1 L.64,-.2 H.06Z', '#ffc93a', '#e98a12'),
  magnet: (ink) => { ink.line('M-.5,-.62 V.1 A.5,.5 0 0 0 .5,.1 V-.62', '#d8344e', 0.42); ink.line('M-.5,-.62 V-.36 M.5,-.62 V-.36', '#eef1f4', 0.42); },
  crown: (ink) => { ink.fill('M-.86,-.46 L-.42,.02 L0,-.74 L.42,.02 L.86,-.46 L.68,.62 H-.68Z', '#ffd65a', '#d8941c'); for (const [x, y] of [[-0.86, -0.5], [0, -0.78], [0.86, -0.5]]) ink.dot(x, y, 0.13, '#ffe9a0'); ink.dot(0, 0.32, 0.14, '#d8344e'); },
  heart: (ink) => ink.fill('M0,.86 C-1.5,-.18 -.78,-1.08 0,-.42 C.78,-1.08 1.5,-.18 0,.86Z', '#ff6f92', '#d42c58'),
  music: (ink) => { ink.line('M-.34,.56 V-.7 L.62,-.9 V.34', '#1f8f82', 0.16); ink.line('M-.34,-.52 L.62,-.72', '#1f8f82', 0.24); ink.at(-0.54, 0.58, 0.27, -0.3, () => ink.oval(1, 0.74, '#27a897')); ink.at(0.42, 0.38, 0.27, -0.3, () => ink.oval(1, 0.74, '#27a897')); },
  splash: (ink) => { for (const [x, y, s, turn] of [[-0.42, 0.24, 0.62, 0.5], [0.40, -0.10, 0.74, 0.32], [0.30, 0.74, 0.30, 0.9]]) ink.at(x, y, s, turn, () => ink.fill(DROP, '#7fd0f5', '#2587c9')); },
  star: (ink) => { ink.fill(star(4, 0.92, 0.26), '#ffe07a', '#e8a21c'); ink.at(0.66, -0.62, 0.34, 0, () => ink.fill(star(4, 1, 0.28), '#ffe9a8', '#eab038')); ink.at(-0.62, 0.62, 0.28, 0, () => ink.fill(star(4, 1, 0.28), '#ffe9a8', '#eab038')); },
  anger: (ink) => { for (let i = 0; i < 4; i++) ink.at(0, 0, 1, (i * Math.PI) / 2, () => ink.line('M.20,-.86 Q.18,-.20 .86,-.20', '#d6342c', 0.23)); },
  stare: (ink) => { ink.fill('M-1,0 Q0,-.98 1,0 Q0,.98 -1,0Z', '#ffffff', '#dfe6ea'); ink.dot(0, 0, 0.42, '#2f7f6c'); ink.dot(0, 0, 0.21, '#14201c'); ink.dot(-0.13, -0.15, 0.10, '#ffffff'); ink.line('M-1,0 Q0,-.98 1,0', '#3a2a20', 0.13); },
  jet: (ink) => ink.line('M-.86,-.34 H.30 A.30,.30 0 1 0 .02,-.70 M-.62,.04 H.70 A.32,.32 0 1 1 .40,.44 M-.86,.40 H-.04', '#4aa6d6', 0.17),
  sleep: (ink) => { zee(ink, -0.50, 0.46, 0.36, -0.16); zee(ink, 0.10, -0.02, 0.46, 0.04); zee(ink, 0.62, -0.66, 0.30, 0.22); },
};

function createEmoteTextureMap() {
  const map = {};
  if (typeof document === 'undefined') return map;
  const S = 256, R = 112, M = S / 2;
  for (const [key, draw] of Object.entries(EMOTES)) {
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d'); cv.width = cv.height = S;
    const round = (x0, y0, r0, x1, y1, r1, stops) => { const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); for (const [at, c] of stops) g.addColorStop(at, c); return g; };
    // milky inside so that the mark reads over water, clear just within its rim, and the rim turning through the colours of a thin film
    ctx.beginPath(); ctx.arc(M, M, R, 0, Math.PI * 2); ctx.fillStyle = round(M, M, 0, M, M, R, [[0, 'rgba(255,252,244,.90)'], [0.62, 'rgba(250,250,244,.80)'], [0.86, 'rgba(222,240,242,.42)'], [0.96, 'rgba(236,250,252,.62)'], [1, 'rgba(255,255,255,.88)']]); ctx.fill();
    const film = ctx.createConicGradient(0.6, M, M); ['rgba(255,190,214,.75)', 'rgba(255,232,170,.70)', 'rgba(176,240,222,.75)', 'rgba(164,206,255,.80)', 'rgba(216,186,255,.75)', 'rgba(255,190,214,.75)'].forEach((c, i) => film.addColorStop(i / 5, c));
    ctx.beginPath(); ctx.arc(M, M, R - 7, 0, Math.PI * 2); ctx.lineWidth = 9; ctx.strokeStyle = film; ctx.stroke();
    ctx.save(); ctx.translate(M, M + 2); ctx.scale(R * 0.58, R * 0.58); ctx.lineCap = ctx.lineJoin = 'round';
    const ink = {
      fill: (d, top, low) => { const g = ctx.createLinearGradient(0, -1, 0, 1); g.addColorStop(0, top); g.addColorStop(1, low); const p = typeof d === 'string' ? path(d) : d; ctx.lineWidth = 0.12; ctx.strokeStyle = low; ctx.stroke(p); ctx.fillStyle = g; ctx.fill(p); },
      line: (d, c, w) => { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(path(d)); },
      oval: (rx, ry, c) => { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); },
      dot: (x, y, r, c) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); },
      at: (x, y, s, turn, f) => { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(s, s); f(); ctx.restore(); },
    };
    draw(ink); ctx.restore();
    // the sky's window in it, and the light that comes round to the far side
    ctx.save(); ctx.translate(M - R * 0.46, M - R * 0.56); ctx.rotate(-0.68); ctx.scale(1, 0.46); ctx.beginPath(); ctx.arc(0, 0, R * 0.30, 0, Math.PI * 2); ctx.fillStyle = round(0, 0, 0, 0, 0, R * 0.30, [[0, 'rgba(255,255,255,.98)'], [0.55, 'rgba(255,255,255,.80)'], [1, 'rgba(255,255,255,0)']]); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(M, M, R * 0.80, 0.35, 1.25); ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    const tex = map[key] = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  }
  return map;
}

/** `shine`: a node, how bright the pool's moving light is at a point under water. */
export function createDramaVfx(scene, { shine = float(1) } = {}) {
  const rng = mulberry32(9913);
  const group = new THREE.Group();
  group.name = 'SanctuaryDramaVfx';
  scene.add(group);

  // 1. Instanced Motes (Thermal steam + collision/guitar sparks + fireflies)
  const MAX_MOTES = 128;
  const moteGeo = new THREE.IcosahedronGeometry(0.066, 2);
  const moteMat = new MeshBasicNodeMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  moteMat.opacityNode = pow(normalView.z.clamp(0, 1), 7).mul(materialOpacity); // a puff or a spark, not a bead: it fades out to its edge
  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, MAX_MOTES);
  moteMesh.setColorAt(0, new THREE.Color(0xffffff));
  moteMesh.name = 'DramaMotes';
  moteMesh.frustumCulled = false;
  group.add(moteMesh);

  const motes = Array.from({ length: MAX_MOTES }, () => ({
    alive: false,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    color: new THREE.Color(0xffffff),
    age: 0,
    life: 1.0,
    size0: 0.8,
    size1: 0.2,
    gravity: 0,
  }));
  let moteCursor = 0;

  function emitMote({ x, y, z, vx = 0, vy = 0.5, vz = 0, hex = 0xffffff, life = 1.1, size0 = 0.7, size1 = 0.1, gravity = 0 }) {
    const m = motes[moteCursor % MAX_MOTES];
    moteCursor++;
    m.alive = true;
    m.p.set(x, y, z);
    m.v.set(vx, vy, vz);
    m.color.setHex(hex);
    m.age = 0;
    m.life = life;
    m.size0 = size0;
    m.size1 = size1;
    m.gravity = gravity;
  }

  function emitBurst(x, y, z, hex = 0xffe484, count = 8, speed = 1.4) {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const spd = (0.45 + rng() * 0.75) * speed;
      emitMote({
        x, y: y + 0.14, z,
        vx: Math.cos(a) * spd * 0.7,
        vy: 0.65 + rng() * speed,
        vz: Math.sin(a) * spd * 0.7,
        hex,
        life: 0.55 + rng() * 0.45,
        size0: 0.58,
        size1: 0.05,
        gravity: -2.4,
      });
    }
  }

  // 2. Instanced Nocturnal & Unexpected Signature Water Halos (glowStrength + magnet rings!)
  const MAX_HALOS = 20;
  const haloGeo = new THREE.CircleGeometry(0.62, 32);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new MeshBasicNodeMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  haloMat.opacityNode = pow(float(1).sub(length(uv().sub(0.5).mul(2))).max(0), 1.6).mul(materialOpacity); // a glow under the duck, no edge
  const haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, MAX_HALOS);
  haloMesh.setColorAt(0, new THREE.Color(0xffffff));
  haloMesh.name = 'NocturnalDuckHalos';
  haloMesh.frustumCulled = false;
  group.add(haloMesh);

  // 3. The fishing rod, its float and line, and the catch
  const fishingRig = new THREE.Group();
  fishingRig.name = 'UI_Station_FishingPier';
  fishingRig.position.copy(PIER_POS);

  const tackle = makeTackle();
  fishingRig.add(tackle.rod);
  group.add(fishingRig);

  // the float, and the rings it sends out
  const bobberGroup = new THREE.Group();
  bobberGroup.name = 'CoastalFishingBobber';
  const bobberMesh = tackle.float; bobberMesh.scale.setScalar(1.5); // a big sea float: it is what one watches
  const ringGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), ringShape = softRings();
  const [bobRing, bobRingOuter] = [0, 1].map(() => {
    const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.opacityNode = ringShape; // a float's ripples, soft as any other's
    return new THREE.Mesh(ringGeo, mat);
  });
  // what has taken the bait: a long shadow under the water, beating its tail
  const fishAt = uniform(0), fishSeen = uniform(0), fishMat = new MeshBasicNodeMaterial({ name: 'M_FishShadow', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  fishMat.colorNode = vec3(0.004, 0.018, 0.026);
  fishMat.opacityNode = Fn(() => {
    const s = uv().x, y = uv().y.sub(0.5).mul(0.42).add(sin(s.mul(5.2).add(fishAt)).mul(s.oneMinus()).mul(0.045)), body = smoothstep(0, 0.35, s.sub(0.22)).mul(smoothstep(1.0, 0.72, s)).mul(0.085).add(0.012);
    const tail = smoothstep(0.30, 0.02, s).mul(smoothstep(0.0, 0.03, s)).mul(0.10);
    return smoothstep(0.035, -0.02, y.abs().sub(max(body, tail))).mul(smoothstep(0, 0.05, s)).mul(smoothstep(1, 0.95, s)).mul(fishSeen);
  })();
  const fish = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.52).rotateX(-Math.PI / 2), fishMat); fish.name = 'Fish_Shadow'; fish.raycast = () => {}; fish.visible = false;
  group.add(fish);
  bobberGroup.add(bobberMesh, bobRing, bobRingOuter);
  bobberGroup.position.copy(BOBBER_REST_POS);
  group.add(bobberGroup);

  // Smooth 16-segment catenary fishing line
  const LINE_SEGS = 16;
  const linePts = Array.from({ length: LINE_SEGS + 1 }, () => new THREE.Vector3());
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe6faf6, transparent: true, opacity: 0.62 });
  const fishingLine = new THREE.Line(lineGeo, lineMat);
  fishingLine.frustumCulled = false;
  group.add(fishingLine);

  // 3D Catch Reveal Treasure (lifts out of ocean when reeling in a reward, tinted to species rarity!)
  const { group: catchMesh, seal } = makeCatch();
  catchMesh.visible = false;
  group.add(catchMesh);
  let catchRevealT = 0;

  function triggerCatchReveal(accentHex = 0xffe680) {
    catchRevealT = 0.001;
    catchMesh.visible = true;
    seal(accentHex);
    emitBurst(bobberGroup.position.x, bobberGroup.position.y + 0.15, bobberGroup.position.z, accentHex, 20, 2.3);
  }

  // 4. Living Sanctuary Ecosystem — 6 Underwater Golden/Vermilion Koi in Upper Emerald Pool
  const KOI_COUNT = 6;
  const koiTime = uniform(0);
  const koiMat = new MeshStandardNodeMaterial({ name: 'M_Koi', roughness: 0.38, metalness: 0, side: THREE.DoubleSide });
  // the water colours all it covers as if a metre deep, and they swim at 60 cm: what the last 40 took and laid over them is given back
  koiMat.outputNode = vec4(max(output.rgb.mul(vec3(1.5, 0.86, 0.80)).sub(vec3(0, 0.022, 0.026)), 0), UNDER_WATER);
  // six fish, each its own breed: [skin, patches, how much is patched, how much is inked black]
  const BREEDS = [
    [[0.88, 0.85, 0.78], [0.86, 0.085, 0.012], 0.10, 1], [[0.88, 0.85, 0.78], [0.84, 0.10, 0.015], 0.14, 0.30], [[0.90, 0.50, 0.06], [0.90, 0.50, 0.06], 1, 1],
    [[0.90, 0.87, 0.80], [0.94, 0.26, 0.02], -0.02, 1], [[0.88, 0.84, 0.77], [0.80, 0.06, 0.012], 0.06, 0.08], [[0.92, 0.32, 0.03], [0.90, 0.86, 0.80], 0.34, 1],
  ];
  const skins = uniformArray(BREEDS.map(([c]) => new THREE.Vector3(...c))), marks = uniformArray(BREEDS.map(([, c]) => new THREE.Vector3(...c)));
  const amounts = uniformArray(BREEDS.map(([, , patched, inked]) => new THREE.Vector2(patched, inked)));
  koiMat.colorNode = Fn(() => {
    const p = positionGeometry, breed = instanceIndex.mod(BREEDS.length), amount = amounts.element(breed), f = attribute('fin', 'vec2');
    const at = vec3(p.x.mul(13), p.y.mul(6), p.z.mul(17)).add(float(instanceIndex).mul(7.31));
    const blot = noise(at).add(noise(at.mul(2.7)).mul(0.28));
    const ink = noise(at.mul(1.7).add(31)), back = smoothstep(-0.024, 0.004, p.y);
    const skin = mix(vec3(0.86, 0.84, 0.80), skins.element(breed), back.mul(0.6).add(0.4)).toVar();
    skin.assign(mix(skin, marks.element(breed), smoothstep(0, 0.05, blot.sub(amount.x)).mul(back)));
    skin.assign(mix(skin, vec3(0.014, 0.016, 0.022), smoothstep(0, 0.05, ink.sub(amount.y)).mul(back)));
    skin.mulAssign(float(1).sub(smoothstep(0.0062, 0.0042, length(vec3(p.x.abs().sub(0.034), p.y.sub(0.009), p.z.sub(0.172)))).mul(0.95)));
    // fins: rays, thinning to the colour of the water at the edge
    const rays = sin(f.y.mul(62)).mul(0.5).add(0.5).mul(0.22).add(0.78);
    const web = mix(skins.element(breed), vec3(0.42, 0.66, 0.62), f.x.mul(0.45)).mul(rays);
    return mix(skin, web, step(0.01, f.x)).mul(shine);
  })();
  koiMat.positionNode = Fn(() => {
    // the swimming wave: nothing at the head, widest at the tail
    const back = clamp(positionGeometry.z.sub(0.16).div(-0.45), 0, 1);
    const sway = sin(koiTime.mul(6.4).add(float(instanceIndex).mul(2.1)).sub(back.mul(4.2))).mul(back.mul(back)).mul(0.065);
    const yaw = attribute('yaw', 'float');
    return positionLocal.add(vec3(cos(yaw), 0, sin(yaw).negate()).mul(sway));
  })();
  const koiMesh = new THREE.InstancedMesh(buildKoiGeo(), koiMat, KOI_COUNT);
  const koiYaw = new THREE.InstancedBufferAttribute(new Float32Array(KOI_COUNT), 1).setUsage(THREE.DynamicDrawUsage);
  koiMesh.geometry.setAttribute('yaw', koiYaw);
  koiMesh.name = 'PoolKoi'; koiMesh.castShadow = true;
  koiMesh.frustumCulled = false;
  group.add(koiMesh);
  const koiSpecs = Array.from({ length: KOI_COUNT }, (_, i) => ({
    cx: 1.5 + (i % 3) * 3.4,
    cz: -1.6 + Math.floor(i / 3) * 2.2,
    rx: 1.8 + (i % 2) * 0.9,
    rz: 1.2 + ((i + 1) % 2) * 0.7,
    speed: 0.24 + i * 0.035,
    phase: i * 1.15,
    scale: 1.02 + (i % 3) * 0.18,
  }));

  // 5. Living Sanctuary Ecosystem — 4 Gliding Coastal Seagulls Circling Over the Bay
  const GULL_COUNT = 4;
  const gullMat = new MeshStandardNodeMaterial({ name: 'M_Gull', vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  gullMat.positionNode = Fn(() => {
    // a few slow beats, then a long glide: the arm lifts and the hand follows late
    const t = koiTime.mul(0.9).add(float(instanceIndex).mul(3.7)), out = positionGeometry.x.abs();
    const beat = smoothstep(0.55, 0.9, sin(t.mul(0.55))), phase = t.mul(7.5);
    const lift = sin(phase).mul(out).mul(0.42).add(sin(phase.sub(1.1)).mul(max(out.sub(0.35), 0)).mul(0.5));
    return positionLocal.add(attribute('up', 'vec3').mul(mix(out.mul(0.10), lift, beat)));
  })();
  const gullMesh = new THREE.InstancedMesh(buildSeagullGeo(), gullMat, GULL_COUNT);
  const gullUp = new THREE.InstancedBufferAttribute(new Float32Array(GULL_COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage);
  gullMesh.geometry.setAttribute('up', gullUp);
  gullMesh.name = 'CoastalSeagulls';
  gullMesh.frustumCulled = false;
  group.add(gullMesh);
  const gullSpecs = Array.from({ length: GULL_COUNT }, (_, i) => ({
    rad: 26 + i * 8.5,
    alt: 10.5 + i * 2.8,
    speed: 0.14 + i * 0.025,
    phase: i * 1.62,
    scale: 0.95 + (i % 2) * 0.22,
  }));

  // 5b. Interactive Floating Onsen Yuzu Citrus Pool Toys (1 instanced draw call; ducks gather around them!)
  const MAX_YUZU = 6;
  const yuzuMesh = makeYuzu(MAX_YUZU);
  group.add(yuzuMesh);
  const yuzuSlots = Array.from({ length: MAX_YUZU }, () => ({
    active: false, x: 0, y: -0.10, z: 0, age: 0, life: 16.0, phase: 0,
  }));
  let yuzuCursor = 0;

  function spawnYuzu(x, y, z) {
    const sl = yuzuSlots[yuzuCursor % MAX_YUZU];
    yuzuCursor++;
    sl.active = true;
    sl.x = x;
    sl.y = y;
    sl.z = z;
    sl.age = 0;
    sl.life = 16.0;
    sl.phase = rng() * Math.PI * 2;
    emitBurst(x, y + 0.12, z, 0xffd858, 10, 1.35);
    return sl;
  }

  function getActiveYuzus() {
    return yuzuSlots.filter((s) => s.active);
  }

  // 7. What the ducks say, in soap bubbles
  const EMOTE_MAX = 10;
  const emoteTextures = createEmoteTextureMap();
  const emotePool = Array.from({ length: EMOTE_MAX }, () => {
    const mat = new THREE.SpriteMaterial({
      map: emoteTextures.star || null,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.renderOrder = 8; // read over water and steam alike
    sp.scale.setScalar(0.55);
    group.add(sp);
    return { sprite: sp, mat, age: 0, life: 1.25, active: false, baseY: 0 };
  });
  let emoteCursor = 0;

  function emitEmote(x, y, z, kind = 'star') {
    const tex = emoteTextures[kind] || emoteTextures.star;
    if (!tex) return;
    const e = emotePool[emoteCursor % EMOTE_MAX];
    emoteCursor++;
    e.active = true;
    e.age = 0;
    e.life = 1.20;
    e.baseY = y + 0.44;
    e.mat.map = tex;
    e.mat.opacity = 1.0;
    e.mat.needsUpdate = true;
    e.sprite.position.set(x, e.baseY, z);
    e.sprite.scale.setScalar(0.14);
    e.sprite.visible = true;
  }

  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  const _col = new THREE.Color();
  const _rodTipWorld = new THREE.Vector3();
  // the line's own motion: the float and the rod's tip are weights on springs
  const CAST_TIME = 1.35, castArc = (u) => 3.3 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(u, 0.18, 1)) * (1 - 0.25 * u), castFrom = new THREE.Vector3(), bob = { y: 0, v: 0 }, bend = { y: 0, v: 0 };
  let lastPhase = 'idle', castT = CAST_TIME, nextTug = 0, tugT = 9, tugSide = 0, slack = 0.46;
  let steamTimer = 0;
  let beaconTimer = 0;

  function update(dt, t, { duckEntries = [], fishingPhase = 'idle', fishingTension = 0.25, fishingProgress = 0, fishingLeft = 9, onFloat = null, focusMode = null, night = 0.5, eye = null } = {}) {
    steamTimer += dt;
    beaconTimer += dt;

    // 1. Thermal steam above hearth ducks + sparkles above magnet / snow-globe ducks
    if (steamTimer >= 0.14) {
      steamTimer = 0;
      for (const d of duckEntries) {
        if (!d.obj.visible || !d.physPose) continue;
        if (d.physPose.emitSteam && rng() < 0.58) {
          emitMote({
            x: d.obj.position.x + (rng() - 0.5) * 0.12,
            y: d.obj.position.y + 0.34,
            z: d.obj.position.z + (rng() - 0.5) * 0.12,
            vx: (rng() - 0.5) * 0.08,
            vy: 0.36 + rng() * 0.18,
            vz: (rng() - 0.5) * 0.08,
            hex: 0x453f39, // a wisp, not a bead: wide and faint
            life: 1.6,
            size0: 1.0,
            size1: 4.2,
            gravity: 0.08,
          });
        } else if (d.physPose.trait === 'magnet' && rng() < 0.35) {
          emitMote({
            x: d.obj.position.x + (rng() - 0.5) * 0.25,
            y: d.obj.position.y + 0.22,
            z: d.obj.position.z + (rng() - 0.5) * 0.25,
            vx: 0, vy: 0.25, vz: 0,
            hex: 0xff6b7a,
            life: 0.65,
            size0: 0.42,
            size1: 0.05,
          });
        } else if (d.designId === '22-snow-globe' && rng() < 0.32) {
          emitMote({
            x: d.obj.position.x + (rng() - 0.5) * 0.22,
            y: d.obj.position.y + 0.45,
            z: d.obj.position.z + (rng() - 0.5) * 0.22,
            vx: (rng() - 0.5) * 0.08,
            vy: -0.18,
            vz: (rng() - 0.5) * 0.08,
            hex: 0xe6f8ff,
            life: 0.95,
            size0: 0.36,
            size1: 0.12,
          });
        }
      }
    }

    // 2. Zero-UI station fireflies + evening grotto fireflies
    if (!focusMode && beaconTimer >= 0.30) {
      beaconTimer = 0;
      const b = STATION_BEACONS[Math.floor(rng() * STATION_BEACONS.length)];
      emitMote({
        x: b.pos.x + (rng() - 0.5) * 0.55,
        y: b.pos.y + (rng() - 0.5) * 0.22,
        z: b.pos.z + (rng() - 0.5) * 0.55,
        vx: (rng() - 0.5) * 0.09,
        vy: 0.22 + rng() * 0.14,
        vz: (rng() - 0.5) * 0.09,
        hex: b.color,
        life: 1.85,
        size0: 0.48,
        size1: 0.04,
      });
      if (night > 0.38) {
        // Warm golden fireflies dancing over the Lower Grotto ferns at twilight/night
        const fa = rng() * Math.PI * 2;
        const fr = 4.3 + rng() * 1.4;
        emitMote({
          x: 0.2 + Math.cos(fa) * fr,
          y: -1.4 + rng() * 1.1,
          z: 13.2 + Math.sin(fa) * fr,
          vx: (rng() - 0.5) * 0.24,
          vy: 0.12 + (rng() - 0.5) * 0.16,
          vz: (rng() - 0.5) * 0.24,
          hex: 0xffe474,
          life: 2.2,
          size0: 0.52,
          size1: 0.05,
        });
      }
    }

    // Update instanced motes
    for (let i = 0; i < MAX_MOTES; i++) {
      const m = motes[i];
      if (!m.alive) {
        _m4.makeScale(0, 0, 0);
        moteMesh.setMatrixAt(i, _m4);
        continue;
      }
      m.age += dt;
      if (m.age >= m.life) {
        m.alive = false;
        _m4.makeScale(0, 0, 0);
        moteMesh.setMatrixAt(i, _m4);
        continue;
      }
      const u = m.age / m.life;
      m.v.y += m.gravity * dt;
      m.p.addScaledVector(m.v, dt);
      const s = THREE.MathUtils.lerp(m.size0, m.size1, u) * Math.sin(Math.min(1, u * 4) * Math.PI * 0.5);
      _scale.setScalar(Math.max(0.001, s));
      _quat.identity();
      _m4.compose(m.p, _quat, _scale);
      moteMesh.setMatrixAt(i, _m4);
      const fade = 1 - u * u;
      _col.copy(m.color).multiplyScalar(fade);
      moteMesh.setColorAt(i, _col);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
    if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;

    // 3. Nocturnal & Magnet/Crown Signature Halos on water
    let hIdx = 0;
    for (const d of duckEntries) {
      if (hIdx >= MAX_HALOS) break;
      if (!d.obj.visible || !d.physPose) continue;
      const isMagnet = d.physPose.trait === 'magnet';
      const isCrown = d.physPose.trait === 'crown';
      const glow = d.physPose.glowStrength || 0;
      if (glow <= 0.08 && !isMagnet && !isCrown) continue;
      if (!/pool|grotto|channel/.test(d.physPose.stage)) continue; // the glow lies on water: none in the slide or the tube

      const pulse = 0.88 + 0.16 * Math.sin(t * (isMagnet ? 5.2 : 2.8) + d.phase);
      const g = isMagnet ? 0.65 * pulse : isCrown ? 0.42 * pulse : Math.min(1, glow) * pulse;
      _pos.set(d.obj.position.x, d.obj.position.y + 0.035, d.obj.position.z);
      _scale.setScalar((isMagnet ? 1.15 : 0.88) + 0.42 * g);
      _quat.identity();
      _m4.compose(_pos, _quat, _scale);
      haloMesh.setMatrixAt(hIdx, _m4);
      const tintHex = isMagnet ? 0xff647a
        : isCrown ? 0xffd252
        : d.designId === '24-lantern' ? 0xffd27a
        : d.designId === '19-moon' ? 0xa6c8ff
        : 0x8ef7ff;
      _col.setHex(tintHex).multiplyScalar(0.10 + 0.22 * g);
      haloMesh.setColorAt(hIdx, _col);
      hIdx++;
    }
    for (let i = hIdx; i < MAX_HALOS; i++) {
      _m4.makeScale(0, 0, 0);
      haloMesh.setMatrixAt(i, _m4);
    }
    haloMesh.instanceMatrix.needsUpdate = true;
    if (haloMesh.instanceColor) haloMesh.instanceColor.needsUpdate = true;
    haloMesh.visible = hIdx > 0 && focusMode !== 'campfire';

    // 4. Underwater Koi gliding gently beneath Upper Emerald Pool
    const showEco = focusMode !== 'campfire' && focusMode !== 'onsen';
    koiMesh.visible = showEco;
    if (showEco) {
      for (let i = 0; i < KOI_COUNT; i++) {
        const k = koiSpecs[i];
        const a = t * k.speed + k.phase;
        const x = k.cx + Math.cos(a) * k.rx;
        const z = k.cz + Math.sin(a * 2.0) * 0.5 * k.rz;
        const dx = -Math.sin(a) * k.rx * k.speed;
        const dz = Math.cos(a * 2.0) * k.rz * k.speed;
        const yaw = Math.atan2(dx, dz) + Math.sin(t * 6.4 + k.phase) * 0.05;
        _pos.set(x, -0.74 + Math.sin(t * 1.4 + k.phase) * 0.04, z);
        _euler.set(0, yaw, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(k.scale);
        _m4.compose(_pos, _quat, _scale);
        koiMesh.setMatrixAt(i, _m4);
        koiYaw.setX(i, yaw);
      }
      koiMesh.instanceMatrix.needsUpdate = true;
      koiYaw.needsUpdate = true;
      koiTime.value = t;
    }

    // 5. Gliding Coastal Seagulls above the bay
    const showGulls = showEco && night < 0.72;
    gullMesh.visible = showGulls;
    if (showGulls) {
      for (let i = 0; i < GULL_COUNT; i++) {
        const g = gullSpecs[i];
        const a = t * g.speed + g.phase;
        const x = Math.cos(a) * g.rad;
        const z = Math.sin(a) * g.rad + 4.0;
        const y = g.alt + Math.sin(t * 0.4 + g.phase) * 0.7;
        const yaw = Math.atan2(-Math.sin(a), Math.cos(a));
        const bank = 0.24 + Math.sin(t * 0.7 + g.phase) * 0.08;
        _pos.set(x, y, z);
        _euler.set(0, yaw, bank);
        _quat.setFromEuler(_euler);
        _scale.setScalar(g.scale * (eye ? THREE.MathUtils.clamp((eye.distanceTo(_pos) - 9) / 4, 0, 1) : 1)); // none brushes past the lens
        _m4.compose(_pos, _quat, _scale);
        gullMesh.setMatrixAt(i, _m4);
        gullUp.setXYZ(i, _m4.elements[4], _m4.elements[5], _m4.elements[6]);
      }
      gullMesh.instanceMatrix.needsUpdate = true;
      gullUp.needsUpdate = true;
    }

    // 5b. Floating Yuzu Citrus Toys (bobbing & emitting fragrant citrus steam motes)
    let anyYuzu = false;
    for (let i = 0; i < MAX_YUZU; i++) {
      const yz = yuzuSlots[i];
      if (!yz.active) {
        _m4.makeScale(0, 0, 0);
        yuzuMesh.setMatrixAt(i, _m4);
        continue;
      }
      yz.age += dt;
      if (yz.age >= yz.life) {
        yz.active = false;
        _m4.makeScale(0, 0, 0);
        yuzuMesh.setMatrixAt(i, _m4);
        continue;
      }
      anyYuzu = true;
      const u = yz.age / yz.life;
      const dropIn = Math.min(1, yz.age / 0.25);
      const fadeOut = u > 0.88 ? Math.max(0, 1 - (u - 0.88) / 0.12) : 1;
      const bob = Math.sin(t * 2.6 + yz.phase) * 0.025 + (1 - dropIn) * 0.45;
      _pos.set(yz.x, yz.y + bob, yz.z);
      _euler.set(Math.sin(t * 1.5 + yz.phase) * 0.18, t * 0.55 + yz.phase, Math.cos(t * 1.3 + yz.phase) * 0.16);
      _quat.setFromEuler(_euler);
      _scale.setScalar(Math.max(0.01, fadeOut));
      _m4.compose(_pos, _quat, _scale);
      yuzuMesh.setMatrixAt(i, _m4);
      if (steamTimer === 0 && rng() < 0.4) {
        emitMote({ x: yz.x, y: yz.y + 0.18, z: yz.z, vy: 0.28, hex: 0xffe274, life: 0.9, size0: 0.4, size1: 0.05 });
      }
    }
    yuzuMesh.visible = anyYuzu && focusMode !== 'campfire' && focusMode !== 'onsen';
    if (anyYuzu) yuzuMesh.instanceMatrix.needsUpdate = true;

    // 7. World-Space Diegetic Emote Pops
    for (let i = 0; i < EMOTE_MAX; i++) {
      const e = emotePool[i];
      if (!e.active) continue;
      e.age += dt;
      if (e.age >= e.life) {
        e.active = false;
        e.sprite.visible = false;
        continue;
      }
      const u = e.age / e.life;
      const pop = u < 0.16 ? Math.sin((u / 0.16) * Math.PI * 0.5) * 1.08 : 1.0 - (u - 0.16) * 0.12;
      e.sprite.position.y = e.baseY + u * 0.38;
      e.sprite.scale.setScalar(0.25 * pop);
      e.mat.opacity = u < 0.7 ? 0.8 : (1.0 - (u - 0.7) / 0.3) * 0.8;
    }

    // 8. 3D Coastal Pier Bamboo Rod, Smooth 16-Segment Catenary Line, Tactile Reeling & 3D Catch Reveal
    const isBiting = fishingPhase === 'biting';
    const isReeling = fishingPhase === 'reeling';
    const isActiveHook = isBiting || isReeling;
    const pullLerp = isReeling ? THREE.MathUtils.clamp(fishingProgress, 0, 1) * 0.36 : 0;
    const targetBob = fishingPhase === 'idle'
      ? BOBBER_REST_POS
      : _pos.lerpVectors(BOBBER_CAST_POS, BOBBER_REST_POS, pullLerp);
    // what has just happened on the line: thrown out, taken, let go
    if (fishingPhase !== lastPhase) {
      if (lastPhase === 'idle' && fishingPhase === 'waiting') { castT = 0; castFrom.copy(bobberGroup.position); }
      if (isBiting) { onFloat?.(1.5, 'bite'); nextTug = 0.55; }
      if (lastPhase === 'biting' && fishingPhase === 'waiting') { bob.v = 1.5; bend.v = -5; onFloat?.(0.9, 'gone'); }
      lastPhase = fishingPhase;
    }
    const flying = castT < CAST_TIME && fishingPhase === 'waiting';
    if (flying) {
      castT += dt; const u = Math.min(1, castT / CAST_TIME), out = THREE.MathUtils.smoothstep(u, 0.22, 1); // held back a moment, then away
      bobberGroup.position.lerpVectors(castFrom, BOBBER_CAST_POS, out);
      if (u >= 1) { bob.y = -0.10; bob.v = -0.6; onFloat?.(1.2, 'land'); }
    } else bobberGroup.position.lerp(targetBob, 1 - Math.exp(-dt * (isReeling ? 8.5 : 5.5)));
    // a fish takes it down in pulls, no two alike; before that it may mouth the bait
    tugT += dt; if (isActiveHook && (nextTug -= dt) <= 0) { nextTug = isReeling ? 0.28 + rng() * 0.30 : 0.45 + rng() * 0.55; tugT = 0; tugSide = rng() - 0.5; onFloat?.(isReeling ? 0.9 : 0.7, 'tug'); }
    const tug = isActiveHook ? Math.exp(-tugT * 4.5) : 0, nibble = !flying && fishingPhase === 'waiting' && fishingLeft < 1.3 ? Math.max(0, Math.sin(fishingLeft * 9.7)) ** 6 : 0;
    const settle = (q, target, stiff, damp) => { for (let k = 0; k < 2; k++) { q.v += ((target - q.y) * stiff - q.v * damp) * dt * 0.5; q.y += q.v * dt * 0.5; } return q.y; };
    settle(bob, isBiting ? -0.17 - 0.10 * tug : isReeling ? -0.08 - 0.12 * tug : -0.05 * nibble, 130, 7);
    bobberGroup.position.x += isActiveHook ? tugSide * tug * dt * 3 : 0;
    const { x: bx, z: bz } = bobberGroup.position, sea = bobberGroup.userData.sea = seaLevel(bx, bz, t);
    bobberGroup.position.y = sea + 0.015 + bob.y + Math.sin(t * 2.2) * (isActiveHook ? 0 : 0.03) + (flying ? castArc(castT / CAST_TIME) : 0);
    for (const ring of [bobRing, bobRingOuter]) { ring.position.y = sea + 0.02 - bobberGroup.position.y; ring.rotation.set(Math.atan(seaLevel(bx, bz + 1, t) - sea), 0, -Math.atan(seaLevel(bx + 1, bz, t) - sea)); ring.visible = !flying; } // the rings stay on the water, and lean with it
    bobberMesh.rotation.z = flying ? Math.sin(castT * 9) * 0.8 : isActiveHook ? tugSide * (0.5 + tug * 1.1) : Math.sin(t * 1.8) * 0.08 + nibble * 0.25;

    // the fish itself: it noses up to the bait before it bites, then hauls off, now one way and now the other
    const near = isActiveHook ? 1 : nibble > 0 || (fishingPhase === 'waiting' && !flying && fishingLeft < 3) ? 0.75 : 0;
    fishSeen.value += (near * 0.62 - fishSeen.value) * (1 - Math.exp(-dt * 2.2)); fish.visible = fishSeen.value > 0.01;
    if (fish.visible) {
      fishAt.value += dt * (isActiveHook ? 13 : 5);
      const round = Math.sin(t * (isActiveHook ? 1.25 : 0.5)) * (isActiveHook ? 0.9 : 2.2) + 1.2, off = isActiveHook ? 0.62 : 0.95;
      fish.position.set(bx + Math.cos(round) * off, sea + 0.03, bz + Math.sin(round) * off); // (its head to the line, or away with it)
      fish.rotation.set(0, -round + (isActiveHook ? 0 : Math.PI), 0);
    }

    // plain rings on the water: slow round a float at rest, quick round one that is being pulled about
    const stir = isActiveHook ? 1 : nibble, ringPhase = (t * (isReeling ? 1.7 : isBiting ? 1.4 : 0.55)) % 1;
    bobRing.material.color.setHex(0xe4f4f4).multiplyScalar(1 - 0.72 * night); bobRingOuter.material.color.copy(bobRing.material.color);
    for (const [ring, u] of [[bobRing, ringPhase], [bobRingOuter, (ringPhase + 0.5) % 1]]) { ring.scale.setScalar(0.20 + u * (0.45 + 0.45 * stir)); ring.material.opacity = (1 - u) ** 2 * (0.30 + 0.55 * stir); }

    const whip = flying ? (castT < 0.2 ? -0.5 * (castT / 0.2) : 0.55 * Math.exp(-(castT - 0.2) * 7)) : 0;
    const rodBend = settle(bend, isReeling ? 0.22 + 0.22 * fishingTension + 0.20 * tug : isBiting ? 0.13 + 0.26 * tug : whip + nibble * 0.06 + Math.sin(t * 1.3) * 0.012, 70, 9);
    tackle.rod.rotation.x = 1.14 + rodBend * 0.35;
    tackle.pull(0.10 + rodBend * 1.3);
    if (isReeling) tackle.turn(-dt * 9);
    fishingRig.updateMatrixWorld(true);
    tackle.tip.getWorldPosition(_rodTipWorld);

    // Smooth catenary curve from rod tip to bobber eyelet
    const posAttr = lineGeo.attributes.position;
    slack += ((isReeling ? 0.02 : isBiting ? 0.05 : flying ? 0.16 : 0.46 + 0.05 * Math.sin(t * 0.9)) - slack) * (1 - Math.exp(-dt * (isActiveHook ? 16 : 3.2)));
    const sag = slack;
    for (let i = 0; i <= LINE_SEGS; i++) {
      const u = i / LINE_SEGS;
      const lx = THREE.MathUtils.lerp(_rodTipWorld.x, bobberGroup.position.x, u) + Math.sin(u * Math.PI) * sag * 0.22 * Math.sin(t * 0.7 + u * 2);
      const ly = THREE.MathUtils.lerp(_rodTipWorld.y, bobberGroup.position.y + 0.24, u) - Math.sin(u * Math.PI) * sag;
      const lz = THREE.MathUtils.lerp(_rodTipWorld.z, bobberGroup.position.z, u);
      posAttr.setXYZ(i, lx, ly, lz);
    }
    posAttr.needsUpdate = true;

    // 3D Catch Reveal arc rising out of the ocean toward the pier
    if (catchRevealT > 0) {
      catchRevealT += dt * 0.78;
      if (catchRevealT >= 1) {
        catchRevealT = 0;
        catchMesh.visible = false;
      } else {
        const u = catchRevealT;
        const arcY = Math.sin(u * Math.PI) * 2.6;
        catchMesh.position.set(
          THREE.MathUtils.lerp(BOBBER_CAST_POS.x, PIER_POS.x, u),
          THREE.MathUtils.lerp(BOBBER_CAST_POS.y, PIER_POS.y + 0.65, u) + arcY,
          THREE.MathUtils.lerp(BOBBER_CAST_POS.z, PIER_POS.z, u)
        );
        catchMesh.rotation.y = u * Math.PI * 5;
        catchMesh.rotation.z = Math.sin(u * Math.PI * 2) * 0.35;
        catchMesh.scale.setScalar(1.35 * Math.sin(Math.min(1, u * 4) * Math.PI * 0.5));
      }
    }

    fishingRig.visible = focusMode !== 'campfire' && focusMode !== 'onsen';
    bobberGroup.visible = fishingRig.visible;
    fishingLine.visible = fishingRig.visible;
  }

  function emitWaterJet(x, y, z, yaw = 0, power = 1.0) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const count = Math.round(12 + power * 10);
    for (let i = 0; i < count; i++) {
      const spd = (2.4 + rng() * 2.6) * (0.65 + power * 0.55);
      const spreadX = (rng() - 0.5) * 0.55;
      const spreadZ = (rng() - 0.5) * 0.55;
      emitMote(
        x + fx * 0.16,
        y + 0.14,
        z + fz * 0.16,
        fx * spd + spreadX,
        0.95 + rng() * 1.15,
        fz * spd + spreadZ,
        i % 3 === 0 ? 0xffffff : 0x76e8ff,
        0.55 + rng() * 0.35,
      );
    }
  }

  return {
    group,
    fishingRig,
    bobberGroup,
    emitBurst,
    emitMote,
    emitEmote,
    emitWaterJet,
    spawnYuzu,
    getActiveYuzus,
    triggerCatchReveal,
    update,
  };
}
