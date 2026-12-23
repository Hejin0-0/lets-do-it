// The open-air hearth, drawn from its reference sheet: a crane of two logs lashed with straw rope, an iron kettle inlaid with
// gold waves, a heap of charcoal glowing from within, and the flame on it.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, cameraPosition, dot, exp, float, fract, length, max, min, mix, normalize, positionWorld, pow, screenCoordinate, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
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
  lathe(lot.brass, [[0.090, 0], [0.101, 0.004], [0.103, 0.018], [0.103, 0.085], [0.098, 0.100], [0.080, 0.110], [0, 0.114]], { seg: 32, m: place(px, head - 0.05, z) });
  const end = V(kx + 0.20, arm + 0.045, kz + (kz - z) * 0.1), at = (t) => V(px - 0.16 + (end.x - px + 0.16) * t, arm + 0.045 - 0.055 * Math.sin(t * Math.PI) - 0.02 * Math.sin(t * 7), z + (end.z - z) * t);
  pipe(lot.oak, Array.from({ length: 22 }, (_, i) => at(i / 21)), (t) => 0.064 - 0.006 * t + 0.004 * Math.sin(t * 13), { seg: 18 });
  for (const [t, s] of [[1, 1], [0, -1]]) lathe(lot.brass, [[0.060, -0.075], [0.071, -0.072], [0.074, -0.05], [0.074, 0.018], [0.066, 0.030], [0, 0.033]], { seg: 28, m: along(at(t), V(s, 0, 0)) });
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

const TALL = 0.74, WIDE = 0.33;
/** Where the tongues of the fire stand (x, z from the middle), how wide they are, and how tall next to the first. */
const TONGUES = [[0.01, 0.01, 0.120, 1.0], [-0.135, 0.050, 0.085, 0.66], [0.120, 0.085, 0.080, 0.58], [0.065, -0.135, 0.085, 0.74], [-0.090, -0.115, 0.070, 0.50], [0.020, 0.175, 0.065, 0.42], [-0.215, -0.030, 0.062, 0.44], [0.190, -0.045, 0.066, 0.50]];
/** The flame: burning gas in thin sheets that rise, neck and tear, seen through one another. */
export function hearthFlame() {
  const uTime = uniform(0), uFireSize = uniform(1), uStoke = uniform(0), uPop = uniform(0), uGust = uniform(new THREE.Vector2());
  const tall = uFireSize.mul(0.62).add(0.38).add(uStoke.mul(0.45)).add(uPop.mul(0.2)).mul(TALL).toVar('flameTall');
  let reach; // how high each tongue stands just now
  /** Light given off at `q` (metres from the middle of the ash), per metre. */
  const burning = Fn(([q, high]) => {
    const h = q.y.div(high), t = uTime, sway = vec2(noise(vec3(t.mul(0.8), h.mul(1.1), 3)), noise(vec3(7, h.mul(1.1), t.mul(0.8)))).mul(h.mul(0.20)).add(uGust.mul(h.mul(h)).mul(0.22));
    const c = q.xz.sub(sway).toVar(), f = float(-2).toVar(), up = float(1).toVar(), out = vec4(0).toVar();
    // each tongue stands on its own coal: broad at the foot, drawn out to a point, leaning in to the middle as it climbs
    TONGUES.forEach(([x, z, wide, tall], i) => {
      const g = h.div(reach[i].mul(tall)).toVar(), lean = float(1).sub(smoothstep(0, 1.2, g).mul(0.55));
      const one = float(1).sub(length(c.sub(vec2(x, z).mul(lean))).div(float(wide).mul(pow(g.add(0.10).max(0.001), 0.30)).mul(pow(float(1.06).sub(g).max(0.001), 0.85)).max(0.004)));
      const here = min(one, float(1.05).sub(g).mul(4)); up.assign(select(here.greaterThan(f), g, up)); f.assign(max(f, here));
    });
    If(f.greaterThan(-1.1), () => {
      const slow = noise(vec3(c.x.mul(6.5), q.y.mul(2.9).sub(t.mul(3.1)), c.y.mul(6.5))), quick = noise(vec3(c.x.mul(17), q.y.mul(6.4).sub(t.mul(7.4)), c.y.mul(17)));
      f.addAssign(slow.mul(up.mul(1.15).add(0.45)).add(quick.mul(up.mul(0.70).add(0.22))));
      // it burns where gas meets air: a bright skin, and thinner light inside it; blue and all but clear at the foot
      const skin = smoothstep(0.0, 0.13, f).mul(float(1).sub(smoothstep(0.18, 0.60, f).mul(0.70))).mul(smoothstep(0.01, 0.20, h));
      const hot = smoothstep(0.02, 0.42, f).mul(float(1).sub(up.mul(0.50)));
      out.assign(vec4(mix(vec3(1.0, 0.105, 0.005), vec3(1.0, 0.400, 0.070), hot).mul(hot.mul(float(44).mul(float(1).sub(up.mul(0.62)))).add(15)), 19).mul(skin));
    });
    return out;
  });
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Hearth_Flame', transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.BackSide, fog: false });
  const STEPS = 88;
  const glow = Fn(() => {
    reach = TONGUES.map((_, i) => noise(vec3(uTime.mul(1.25 + i * 0.17), i * 3.7, 1.5)).mul(0.62).add(0.86).toVar());
    const middle = vec3(HEARTH.x, HEARTH.ash, HEARTH.z), eye = cameraPosition.sub(middle).toVar(), ray = normalize(positionWorld.sub(cameraPosition)).toVar();
    const a = vec3(-WIDE, 0, -WIDE).sub(eye).div(ray), b = vec3(WIDE, tall.mul(1.45), WIDE).sub(eye).div(ray), lo = min(a, b), hi = max(a, b);
    const from = max(max(lo.x, lo.y), max(lo.z, 0)).toVar(), to = min(min(hi.x, hi.y), hi.z), dt = max(to.sub(from), 0).div(STEPS).toVar();
    from.addAssign(dt.mul(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189).add(uTime.mul(37.7)))));
    const light = vec4(0).toVar(), left = float(1).toVar();
    Loop({ start: 0, end: STEPS, name: 'at' }, () => { const here = burning(eye.add(ray.mul(from)), tall).toVar(); light.addAssign(here.mul(left).mul(dt)); left.mulAssign(exp(here.w.mul(dt).negate())); from.addAssign(dt); });
    return vec4(light.rgb, left.oneMinus());
  })().toVar();
  mat.colorNode = glow.rgb.div(max(glow.a, 1e-4)); mat.opacityNode = glow.a;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(WIDE * 2, TALL * 1.7, WIDE * 2), mat);
  mesh.position.set(HEARTH.x, HEARTH.ash + TALL * 0.85, HEARTH.z); mesh.name = 'Hearth_Flame'; mesh.renderOrder = 10; mesh.raycast = () => {}; mesh.userData.level = true;
  return { mesh, uniforms: { uTime, uFireSize, uStoke, uPop, uGust } };
}
