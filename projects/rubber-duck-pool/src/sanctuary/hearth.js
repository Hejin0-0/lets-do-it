// The open-air hearth, drawn from its reference sheet: a crane of two logs lashed with straw rope, an iron kettle inlaid with
// gold waves, a heap of charcoal glowing from within, and the flame on it.
import * as THREE from 'three/webgpu';
import { Fn, If, cameraPosition, cross, dot, exp, float, fract, length, max, mix, normalize, positionGeometry, positionWorld, pow, screenCoordinate, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { plainNoise as noise } from './noise.js';
import { V, TAU, own, place, lathe, block, pipe, ball, along, boulder } from './shapes.js';
import { LOWER } from './grounds.js';
import { ENAMEL } from './finishes.js';

/** The middle of the fire: its ash lies at y `ash`; `kettle` is the lowest point of the kettle's belly. */
export const HEARTH = { x: -8.6, z: 14.2, ash: LOWER + 0.075, kettle: [-8.66, LOWER + 0.60, 14.16] };
const turn = (m, x, y, z) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));

/** Charcoal: broken sticks, hot in the middle, cold and half sunk in the ash round them, crumbs between. */
function coals(lot) {
  const { x, z, ash } = HEARTH;
  const lump = (k, a, out, r, y, detail) => {
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler((own(k, 1) - 0.5) * 1.1, own(k, 2) * TAU, (own(k, 3) - 0.5) * 0.9, 'YXZ'));
    boulder(lot.coal, k % 29, { detail, edge: 0.018, m: new THREE.Matrix4().compose(V(x + Math.cos(a) * out, y, z + Math.sin(a) * out), tilt, V(r * (1.15 + own(k, 0) * 0.75), r * (0.62 + own(k, 5) * 0.20), r * (0.66 + own(k, 6) * 0.22))) });
  };
  let k = 1;
  for (const [n, from, to, small, big, up] of [[7, 0.03, 0.12, 0.070, 0.095, 0.110], [12, 0.13, 0.25, 0.070, 0.105, 0.060], [16, 0.25, 0.38, 0.060, 0.105, 0.030], [13, 0.38, 0.52, 0.040, 0.085, 0.012]])
    for (let i = 0; i < n; i++, k++) lump(k, ((i + own(k, 4) * 0.7) / n) * TAU, from + (to - from) * own(k, 6), small + (big - small) * own(k, 7), HEARTH.ash + up + own(k, 3) * 0.02, 4);
  for (let i = 0; i < 190; i++, k++) { const far = own(k, 6) ** 1.9; lump(k, own(k, 4) * TAU, 0.22 + 0.62 * far, 0.005 + 0.022 * own(k, 7) ** 3 * (1 - 0.6 * far), ash + 0.022 * (1 - far) - 0.002, 1); }
}

/** The kettle on its chain. */
function kettle(lot) {
  const [x, y, z] = HEARTH.kettle, m = place(x, y, z, 0.5);
  lathe(lot.kettle, [[0, 0], [0.095, 0.002], [0.165, 0.018], [0.222, 0.055], [0.260, 0.110], [0.271, 0.160], [0.262, 0.214], [0.236, 0.260], [0.206, 0.284], [0.190, 0.294], [0.200, 0.300], [0.203, 0.312], [0.197, 0.320], [0.184, 0.322], [0.180, 0.316]], { seg: 72, m });
  lathe(lot.kettle, [[0.186, 0.324], [0.184, 0.332], [0.150, 0.350], [0.095, 0.366], [0.040, 0.373], [0, 0.374]], { seg: 56, m });
  lathe(lot.brass, [[0.030, 0.370], [0.032, 0.378], [0.016, 0.386], [0.014, 0.396], [0.028, 0.406], [0.034, 0.422], [0.029, 0.438], [0.014, 0.447], [0, 0.449]], { seg: 24, m });
  for (const s of [-1, 1]) { block(lot.kettle, [0.05, 0.055, 0.045], { m: turn(m, s * 0.236, 0.276, 0), r: 0.012, soft: 2 }); pipe(lot.kettle, Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return V(s * (0.262 + Math.cos(a) * 0.024), 0.300 + Math.sin(a) * 0.024, 0); }), 0.0085, { seg: 7, closed: true, m }); }
  pipe(lot.kettle, Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return V(Math.cos(a) * 0.270, 0.292 + Math.sin(a) ** 0.8 * 0.270, 0); }), 0.0125, { seg: 9, m });
  // links that grow no thinner than a thumb, each a quarter turned from the last
  let top = y + 0.562; const link = 0.108, bar = 0.0125;
  for (let i = 0; i < 4; i++, top += link - bar * 3.4) { const f = place(x, top + link / 2 - bar * 1.6, z, 0.5 + (i % 2 ? 0 : Math.PI / 2)); pipe(lot.kettle, Array.from({ length: 18 }, (_, k) => { const a = (k / 18) * TAU, c = Math.cos(a), q = Math.sin(a); return V(c * 0.030, q * 0.030 + Math.sign(q) * (link / 2 - 0.030), 0); }), bar * 0.8, { seg: 7, closed: true, m: f }); }
  return top;
}

/** The crane: a post on the kerb, an arm out over the fire, rope, a banner with the sign of a hot spring. */
function crane(lot, hook) {
  const { x, z } = HEARTH, [kx, , kz] = HEARTH.kettle, px = x - 1.375, foot = LOWER + 0.30, head = hook + 0.34, arm = hook + 0.075;
  block(lot.oak, [0.30, 0.13, 0.30], { m: place(px, foot + 0.065, z), r: 0.018, soft: 2 });
  lathe(lot.honey, [[0.092, 0], [0.090, 0.3], [0.087, 0.8], [0.084, head - foot - 0.16]], { seg: 28, m: place(px, foot + 0.12, z) });
  lathe(lot.brass, [[0.090, 0], [0.101, 0.004], [0.103, 0.018], [0.103, 0.085], [0.098, 0.100], [0.082, 0.115], [0.056, 0.128], [0.028, 0.136], [0, 0.138]], { seg: 32, m: place(px, head - 0.05, z) });
  const end = V(kx + 0.20, arm + 0.045, kz + (kz - z) * 0.1), at = (t) => V(px - 0.16 + (end.x - px + 0.16) * t, arm + 0.045 - 0.055 * Math.sin(t * Math.PI) - 0.02 * Math.sin(t * 7), z + (end.z - z) * t);
  pipe(lot.oak, Array.from({ length: 22 }, (_, i) => at(i / 21)), (t) => 0.064 - 0.006 * t + 0.004 * Math.sin(t * 13), { seg: 18 });
  for (const [t, s] of [[1, 1], [0, -1]]) lathe(lot.brass, [[0.060, -0.075], [0.071, -0.072], [0.074, -0.05], [0.074, 0.018], [0.070, 0.028], [0.058, 0.040], [0.040, 0.050], [0.020, 0.056], [0, 0.058]], { seg: 28, m: along(at(t), V(s, 0, 0)) });
  // what the chain hangs from
  pipe(lot.kettle, Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU; return V(kx, arm + Math.cos(a) * 0.078, kz + Math.sin(a) * 0.074); }), 0.012, { seg: 8, closed: true });
  // rope: turns round the post under and over the arm, two foot lashings, and the crossings that hold the arm
  const wind = (y0, turns, r) => pipe(lot.straw, Array.from({ length: turns * 14 + 1 }, (_, i) => { const a = (i / 14) * TAU; return V(px + Math.cos(a) * r, y0 + (i / 14) * 0.0245, z + Math.sin(a) * r); }), 0.0138, { seg: 7 });
  wind(arm - 0.155, 3, 0.100); wind(arm + 0.115, 2, 0.099); wind(foot + 0.15, 4, 0.104);
  for (const s of [-1, 1]) for (const d of [0, 0.026]) pipe(lot.straw, Array.from({ length: 29 }, (_, i) => { const a = (i / 28) * TAU, c = Math.cos(a), q = Math.sin(a); return V(px + s * c * 0.098 + d, arm + 0.03 + c * 0.112, z + q * 0.108 + Math.sign(q) * 0.012 * (1 - Math.abs(c))); }), 0.0138, { seg: 7 });
  // the banner
  const bx = px + 0.40, by = arm - 0.115; pipe(lot.honey, [V(px + 0.05, by, z + 0.02), V(bx + 0.18, by, z + 0.02)], 0.0135, { seg: 9 }); ball(lot.brass, place(bx + 0.18, by, z + 0.02, 0, 0.020), 10);
  pipe(lot.kettle, [V(bx + 0.05, by, z + 0.02), V(bx + 0.05, arm - 0.03, z + 0.01)], 0.006, { seg: 6 });
  const hang = (u, v) => 0.012 * Math.sin(u * 9 + v * 5) * v * 2.2, W = 0.25;
  for (const s of [-1, 1]) block(lot.cloth, [W / 2 - 0.002, 0.36, 0.004], { m: place(bx + s * W / 4 - 0.02, by - 0.175, z + 0.02), r: 0.0015, cut: [4, 8, 1], bend: (a, b, c) => [a, b, c + hang(a + s * W / 4, 0.18 - b)] });
  for (const f of [-1, 1]) { const on = (u, v) => V(bx - 0.02 + u, by - v, z + 0.02 + hang(u, v) + f * 0.0035), flat = { seg: 5, id: ENAMEL.IVORY };
    pipe(lot.enamel, Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (1.06 + (0.88 * i) / 14) * 1; return on(Math.cos(a) * 0.062, 0.205 - Math.sin(a) * 0.030 - 0.012); }), 0.0042, flat);
    for (const c of [-0.028, 0, 0.028]) pipe(lot.enamel, Array.from({ length: 9 }, (_, i) => on(c + Math.sin(i * 0.8) * 0.007, 0.120 + i * 0.0105 - (c ? 0 : 0.012))), 0.0036, flat); }
}

/** Puts it all on the ash bed that garden.js lays inside its kerb. */
export function raiseHearth(lot) { coals(lot); crane(lot, kettle(lot)); }

/** Where the tongues of the fire stand (x, z from the middle: over the gaps in the coals), how wide they are, how tall (m). */
const TONGUES = [[0.015, 0.030, 0.082, 0.66], [-0.150, 0.075, 0.062, 0.45], [0.140, 0.115, 0.058, 0.40], [0.105, -0.140, 0.064, 0.50], [-0.110, -0.120, 0.056, 0.38], [0.020, 0.205, 0.046, 0.27], [-0.235, -0.030, 0.044, 0.25], [0.225, -0.015, 0.046, 0.29]];
/** The kettle's belly as the gas meets it: a ball (x, y, z from the middle of the ash; radius). */
const BELLY = [HEARTH.kettle[0] - HEARTH.x, HEARTH.kettle[1] - HEARTH.ash + 0.185, HEARTH.kettle[2] - HEARTH.z, 0.262];
const SLICES = 60, HALF = 0.36, HIGH = 0.98;
/** The flame: burning gas in thin sheets that rise, neck and tear, and part round the kettle. It is drawn as slices that face
 * the eye, from the far side to the near one, so the coals, the kettle and the skewers stand in it. */
export function hearthFlame() {
  const uTime = uniform(0), uFireSize = uniform(1), uStoke = uniform(0), uPop = uniform(0), uGust = uniform(new THREE.Vector2()), uDay = uniform(0);
  const size = uFireSize.mul(0.62).add(0.38).add(uStoke.mul(0.45)).add(uPop.mul(0.2)).toVar('flameSize');
  const middle = vec3(HEARTH.x, HEARTH.ash, HEARTH.z), t = uTime;
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Hearth_Flame', transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: false });
  const toEye = normalize(cameraPosition.sub(middle.add(vec3(0, HIGH / 2, 0)))), across = normalize(cross(vec3(0, 1, 0), toEye)), step = (2 * HALF) / SLICES;
  mat.positionNode = middle.add(vec3(0, HIGH / 2, 0)).add(across.mul(positionGeometry.x.mul(HALF * 1.25))).add(cross(toEye, across).mul(positionGeometry.y.mul(HIGH * 0.62))).add(toEye.mul(positionGeometry.z.mul(HALF)));
  const glow = Fn(() => {
    const ray = normalize(positionWorld.sub(cameraPosition)).toVar(), dt = float(step).div(max(dot(ray, toEye).negate(), 0.3)).toVar();
    const q = positionWorld.sub(middle).add(ray.mul(dt.mul(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189).add(positionGeometry.z.mul(SLICES / 2 * 0.618034)).add(t.mul(37.7))).sub(0.5)))).toVar();
    // round a ball the gas keeps to lines that were nearer its axis below: look up where this line came from
    const off = q.sub(vec3(...BELLY)).toVar(), squeeze = pow(max(float(1).sub(pow(float(BELLY[3]).div(max(length(off), 0.01)), 3)), 0), 0.5).toVar();
    const from = vec2(BELLY[0], BELLY[2]).add(off.xz.mul(squeeze)).toVar(), h = q.y.div(size).toVar(), out = vec4(0).toVar();
    If(q.y.greaterThan(0).and(squeeze.greaterThan(0.02)), () => {
      const f = float(-2).toVar(), up = float(1).toVar(), thick = float(0).toVar();
      TONGUES.forEach(([x, z, wide, tall], i) => {
        // each stands on its own gap, sways by itself, and leans in to the middle as it climbs
        const reach = noise(vec3(t.mul(1.35 + i * 0.13), i * 3.7, 1.5)).mul(0.38).add(noise(vec3(t.mul(3.9), i * 5.1, 8.5)).mul(0.20)).add(0.92);
        const g = h.div(reach.mul(tall)).toVar(), sway = vec2(noise(vec3(i * 9.1, h.mul(3.2).sub(t.mul(2.3)), 3)), noise(vec3(7, h.mul(3.2).sub(t.mul(2.3)), i * 9.1))).mul(g.mul(0.075)).add(uGust.mul(h.mul(h)).mul(0.5));
        const c = from.sub(sway).sub(vec2(x, z).mul(float(1).sub(smoothstep(0.1, 1.3, g).mul(0.42))));
        // broad low down, drawn out to a point
        const girth = float(wide).mul(pow(g.add(0.06), 0.35)).mul(pow(max(float(1.12).sub(g), 0.001), 0.9)).mul(1.35);
        const here = float(1).sub(length(c).div(max(girth, 0.004)));
        up.assign(select(here.greaterThan(f), g, up)); thick.assign(select(here.greaterThan(f), girth, thick)); f.assign(max(f, here));
      });
      If(f.greaterThan(-1.3), () => {
        // the gas rolls as it rises: slow folds, and quick ones that tear the tips off
        const slow = noise(vec3(from.x.mul(9), h.mul(4.2).sub(t.mul(3.4)), from.y.mul(9))), quick = noise(vec3(from.x.mul(23), h.mul(8.5).sub(t.mul(7.2)), from.y.mul(23)));
        f.addAssign(slow.mul(up.mul(1.25).add(0.35)).add(quick.mul(up.mul(0.85).add(0.16))).sub(up.mul(0.12)));
        const foot = smoothstep(0.02, 0.16, h), skin = smoothstep(0.02, 0.34, f).mul(float(1).sub(smoothstep(0.35, 0.95, f).mul(0.45))).mul(smoothstep(0.006, 0.020, thick)); // (a thread finer than the slices stand apart would be drawn as a net)
        const cool = smoothstep(0.25, 1.15, up).toVar(), hot = smoothstep(0.05, 0.62, f).mul(float(1).sub(cool.mul(0.75))).toVar();
        const soot = mix(vec3(1.0, 0.085, 0.004), vec3(1.0, 0.36, 0.055), hot).mul(hot.mul(46).add(6)).mul(float(1).sub(cool.mul(0.45))).mul(foot);
        const blue = vec3(0.05, 0.16, 0.75).mul(float(1).sub(foot)).mul(1.6); // gas burning clean, before there is soot in it to shine
        out.assign(vec4(soot.add(blue), float(5).mul(foot).add(0.4)).mul(skin));
      });
    });
    return vec4(out.rgb.mul(dt).mul(mix(1.0, 0.55, uDay)), float(1).sub(exp(out.w.mul(dt).negate())));
  })().toVar();
  mat.colorNode = glow.rgb.div(max(glow.a, 1e-4)); mat.opacityNode = glow.a;
  const at = [], tris = [];
  for (let i = 0; i < SLICES; i++) { const z = (2 * (i + 0.5)) / SLICES - 1; at.push(-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z); tris.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shape.setIndex(tris);
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(HEARTH.x, HEARTH.ash + HIGH / 2, HEARTH.z), 0.8);
  const mesh = new THREE.Mesh(shape, mat);
  mesh.name = 'Hearth_Flame'; mesh.renderOrder = 10; mesh.raycast = () => {}; mesh.userData.level = true;
  return { mesh, uniforms: { uTime, uFireSize, uStoke, uPop, uGust, uDay } };
}
