// The pier's fishing tackle, after its reference sheet: a varnished cane that bends toward its tip, a brass reel with the
// house's duck on its plate and a crank that turns, a walnut grip in a swivelling brass holder, and a red and ivory float; and
// what else goes on the water by hand: the corked bottle that comes up on the hook, and the yuzu thrown into the pool.
// Along the rod is +y, its underside +z; it swings on pins at the origin (pier.js makes the fork they lie in).
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, float, fwidth, length, mix, normalView, positionGeometry, positionLocal, pow, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';
import { noise } from './noise.js';
import { V, TAU, heap, meshOf, pour, place, along, bendPart, ball, lathe, pipe, block, duckBoss } from './shapes.js';
import { glass } from './waterworks.js';

export const ROD = 2.84; // from the pins to the tip
const FREE = 0.42, CURVE = 2.2; // where the cane leaves its seat, and how much of the bend is at the tip
const NODES = [0.66, 1.00, 1.42, 1.72, 2.06, 2.38, 2.64], GUIDES = [0.86, 1.30, 1.84, 2.22, 2.54], FERRULES = [1.17, 1.95];
const cane = (y) => 0.0195 - 0.0140 * ((y - FREE) / (ROD - FREE)), sway = (y) => Math.max(0, (y - FREE) / (ROD - FREE)) ** CURVE;
const REEL = V(0, 0.27, 0.098), TILT = 1.14; // how the rod lies at rest: what is upright on the reel's plate goes by it
const [LINE, SILK, CREAM, SCARLET, IVORY, CORK, PAPER, PEEL, LEAF] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** [red, green, blue, roughness] of each. */
const TINTS = [[0.70, 0.71, 0.66, 0.42], [0.090, 0.100, 0.030, 0.62], [0.74, 0.60, 0.37, 0.34], [0.50, 0.014, 0.012, 0.24], [0.80, 0.68, 0.47, 0.30],
  [0.42, 0.235, 0.105, 0.90], [0.72, 0.60, 0.40, 0.85], [0.80, 0.430, 0.014, 0.40], [0.040, 0.105, 0.018, 0.44]];

/** Four finishes that stay on the piece as it moves. */
function finishes(bend = null) {
  const p = positionGeometry, s = attribute('stuff', 'vec4'), pixel = length(fwidth(p)), near = (d) => float(1).sub(smoothstep(d * 0.3, d, pixel));
  const make = (name, set, look) => {
    const m = new THREE.MeshPhysicalNodeMaterial({ name, ...set }); m.userData.weathered = true;
    if (bend) m.positionNode = positionLocal.add(vec3(0, 0, bend.mul(pow(clamp(positionLocal.y.sub(FREE).div(ROD - FREE), 0, 1), CURVE))));
    look(m); return m;
  };
  return {
    brass: make('M_Tackle_Brass', { metalness: 1 }, (m) => {
      const q = p.add(s.z.mul(0.37)), dull = smoothstep(-0.05, 0.55, noise(q.mul(14)).add(noise(q.mul(52)).mul(0.5)).sub(s.w.mul(0.5)));
      m.colorNode = mix(vec3(0.84, 0.59, 0.25), vec3(0.36, 0.205, 0.078), dull.mul(0.75)); m.roughnessNode = float(0.16).add(dull.mul(0.24)).add(noise(q.mul(230)).mul(near(0.004)).mul(0.05));
    }),
    cane: make('M_Tackle_Cane', { clearcoat: 0.7, clearcoatRoughness: 0.14 }, (m) => {
      const fibre = noise(vec3(p.x.mul(520), p.y.mul(7), p.z.mul(520))).mul(near(0.004)), knot = NODES.map((y) => abs(p.y.sub(y))).reduce((a, b) => a.min(b));
      m.colorNode = Fn(() => {
        const broad = noise(vec3(p.x.mul(60), p.y.mul(3.1), p.z.mul(60))), c = mix(vec3(0.60, 0.330, 0.085), vec3(0.42, 0.190, 0.042), smoothstep(-0.35, 0.55, broad)).toVar();
        c.assign(mix(c, vec3(0.30, 0.125, 0.030), float(1).sub(smoothstep(0.002, 0.030, knot)).mul(0.55))); c.mulAssign(float(1).sub(float(1).sub(smoothstep(0.0012, 0.0030, knot)).mul(0.65))); c.mulAssign(fibre.mul(0.26).add(1));
        const seam = float(1).sub(smoothstep(0.0006, 0.0014, abs(p.z.add(p.x.mul(0.35))))).mul(smoothstep(0.045, 0.060, knot)).mul(near(0.004)); // where the split strips were glued
        return mix(c, vec3(0.055, 0.022, 0.008), seam.mul(0.8));
      })();
      m.roughnessNode = float(0.42).add(fibre.mul(0.1)); m.normalNode = normalView.add(vec3(fibre, fibre, 0).mul(0.05)).normalize();
    }),
    wood: make('M_Tackle_Walnut', { clearcoat: 0.25, clearcoatRoughness: 0.35 }, (m) => {
      const grain = noise(vec3(s.x.mul(210), s.y.mul(9), s.z)).mul(0.6).add(noise(vec3(s.x.mul(620), s.y.mul(17), s.z)).mul(0.4)).mul(near(0.006)), broad = noise(vec3(s.x.mul(38), s.y.mul(6), s.z.add(5)));
      m.colorNode = mix(vec3(0.200, 0.074, 0.032), vec3(0.085, 0.030, 0.014), smoothstep(-0.3, 0.6, broad.add(grain.mul(0.7)))).mul(grain.mul(0.30).add(1));
      m.roughnessNode = float(0.46).add(grain.mul(0.12)); m.normalNode = normalView.add(vec3(grain, 0, 0).mul(0.09)).normalize();
    }),
    plain: make('M_Tackle_Lacquer', { clearcoatRoughness: 0.10 }, (m) => {
      const look = TINTS.slice(1).reduce((a, t, k) => mix(a, vec4(...t), step(k + 0.5, s.z)), vec4(...TINTS[0])), glossy = step(CREAM - 0.5, s.z).sub(step(IVORY + 0.5, s.z)), worn = smoothstep(0.25, 0.75, noise(p.mul(31)).add(noise(p.mul(90)).mul(0.4)));
      m.colorNode = look.xyz.mul(float(1).sub(worn.mul(0.14))).mul(mix(clamp(s.w, -1, 0).mul(0.55).add(1), float(1), glossy)); m.roughnessNode = look.w.add(worn.mul(0.12)); m.clearcoatNode = glossy.mul(0.8);
      const peel = step(PEEL - 0.5, s.z).sub(step(PEEL + 0.5, s.z)), cork = step(CORK - 0.5, s.z).sub(step(CORK + 0.5, s.z)), pit = (k) => noise(p.mul(230).add(k)).mul(near(0.004)).mul(peel).mul(0.24).add(noise(p.mul(420).add(k)).mul(near(0.003)).mul(cork).mul(0.5));
      m.normalNode = normalView.add(vec3(pit(0), pit(7), 0)).normalize();
    }),
  };
}

/** Thread wound close round a rod of radius `r`, from `y` for `long` metres. */
function winding(h, r, y, long, thread, id, m = null) {
  const n = Math.round(long / thread), out = [[r * 0.9, y]]; for (let k = 0; k < n; k++) for (const [d, up] of [[0, 0.02], [0.42, 0.25], [0.5, 0.5], [0.42, 0.75]]) out.push([r + d * thread, y + (k + up) * thread]);
  out.push([r * 0.9, y + long]); lathe(h, out, { seg: 28, id, m });
}
const hoop = (h, r, wire, m) => pipe(h, Array.from({ length: 28 }, (_, k) => V(Math.cos((k / 28) * TAU) * r, 0, Math.sin((k / 28) * TAU) * r)), wire, { seg: 10, closed: true, m });
const lots = () => ({ brass: heap(), cane: heap(), wood: heap(), plain: heap() });

function shapeRod(lot) {
  const under = place(0, 0, 0, -Math.PI / 2); // a turned piece's joint goes underneath
  // the grip in its holder: two bands, two straps, two pins
  lathe(lot.wood, [[0.0270, -0.176], [0.0300, -0.170], [0.0325, -0.12], [0.0345, -0.06], [0.0340, 0.00], [0.0310, 0.07], [0.0272, 0.13], [0.0260, 0.176]], { seg: 40, m: under });
  lathe(lot.brass, [[0, -0.214], [0.018, -0.213], [0.027, -0.209], [0.0305, -0.202], [0.0310, -0.182], [0.0300, -0.176], [0.0290, -0.176]], { seg: 40, m: under });
  for (const y of [-0.052, 0.040]) lathe(lot.brass, [[0.033, y], [0.0385, y], [0.0395, y + 0.002], [0.0395, y + 0.010], [0.0385, y + 0.012], [0.033, y + 0.012]], { seg: 40, m: under });
  for (const e of [-1, 1]) { block(lot.brass, [0.005, 0.104, 0.018], { m: place(e * 0.0400, 0, 0), r: 0.002 }); lathe(lot.brass, [[0.013, 0], [0.013, 0.005], [0.0068, 0.007], [0.0068, 0.030]], { seg: 20, m: along(V(e * 0.0405, 0, 0), V(e, 0, 0)) }); }
  // the reel's seat: a collar at each end, the cane's socket at the top
  for (const [y, k] of [[0.172, 1], [0.338, 0.94]]) lathe(lot.brass, [[0.024, 0], [0.0295, 0], [0.0312, 0.003], [0.0312, 0.012], [0.0290, 0.016], [0.0290, 0.020], [0.0312, 0.024], [0.0312, 0.031], [0.0295, 0.034], [0.022, 0.034]].map(([r, q]) => [r * k, y + q]), { seg: 40, m: under });
  lathe(lot.brass, [[0.0215, 0.20], [0.0225, 0.27], [0.0215, 0.34]], { seg: 32, m: under });
  lathe(lot.brass, [[0.0265, 0.372], [0.0245, 0.392], [0.0230, 0.420], [0.0238, 0.424], [0.0238, 0.434], [0.0205, 0.438], [0.0190, 0.438]], { seg: 36, m: under });
  // the cane, swollen at every joint
  const n = 420, high = (f) => 0.40 + f * (ROD - 0.40);
  pipe(lot.cane, Array.from({ length: n + 1 }, (_, k) => V(0, high(k / n), 0)), (f) => { const y = high(f); let r = cane(y); for (const q of NODES) r += (r * 0.13 + 0.0006) * Math.exp(-(((y - q) / 0.006) ** 2)) - 0.0007 * Math.exp(-(((y - q - 0.013) / 0.006) ** 2)); return r; }, { seg: 18 });
  for (const y of FERRULES) { const r = cane(y); lathe(lot.brass, [[r, y - 0.030], [r + 0.0022, y - 0.029], [r + 0.0026, y - 0.004], [r + 0.0045, y - 0.002], [r + 0.0045, y + 0.004], [r + 0.0022, y + 0.006], [r + 0.0018, y + 0.030], [r * 0.9, y + 0.031]], { seg: 28, m: under }); }
  // guides hung under it, bound on with silk
  for (const y of GUIDES) {
    const r = cane(y), k = 1 - 0.5 * ((y - GUIDES[0]) / (GUIDES.at(-1) - GUIDES[0])), z = r + 0.006 + 0.019 * k;
    hoop(lot.brass, 0.0165 * k, 0.0031 * k, place(0, y, z)); lathe(lot.brass, [[0.0115 * k, -0.0022], [0.0140 * k, -0.0026], [0.0140 * k, 0.0026], [0.0115 * k, 0.0022], [0.0108 * k, 0]], { seg: 26, m: place(0, y, z) });
    for (const e of [-1, 1]) pipe(lot.brass, [V(0, y + e * 0.036, r + 0.0006), V(0, y + e * 0.016, r + 0.0015), V(0, y + e * 0.006, r + 0.0045), V(0, y, z - 0.0165 * k)], (f) => 0.0019 * k + 0.0006 * f, { seg: 8 });
    for (const e of [-1, 1]) winding(lot.plain, r + 0.0012, y + e * 0.027 - 0.012, 0.024, 0.0016, SILK, under);
  }
  winding(lot.plain, cane(ROD) + 0.0008, ROD - 0.052, 0.046, 0.0016, SILK, under); hoop(lot.brass, 0.0105, 0.0024, place(0, ROD + 0.004, 0.0125).multiply(new THREE.Matrix4().makeRotationX(0.5)));
  // the reel, its spool across the rod
  const on = (x, y = 0, z = 0) => along(V(REEL.x + x, REEL.y + y, REEL.z + z), V(1, 0, 0));
  block(lot.brass, [0.046, 0.118, 0.010], { m: place(0, REEL.y, 0.0255), r: 0.004, soft: 2 }); block(lot.brass, [0.030, 0.050, 0.030], { m: place(0, REEL.y, 0.036), r: 0.006, soft: 2 });
  for (const e of [-1, 1]) {
    const ring = (profile) => lathe(lot.brass, e > 0 ? profile : profile.map(([r, y]) => [r, -y]).reverse(), { seg: 64, m: on(e * 0.041) });
    ring([[0.058, -0.004], [0.0765, -0.004], [0.0790, -0.001], [0.0790, 0.003], [0.0765, 0.006], [0.0765, 0.009], [0.0800, 0.011], [0.0800, 0.018], [0.0775, 0.021], [0.0700, 0.021], [0.0685, 0.019], [0.0680, 0.015]]);
    ring([[0.026, -0.012], [0.060, -0.011], [0.060, -0.007], [0.026, -0.006]]);
  }
  for (const a of [0.2, 2.2, 3.6, 5.0]) pipe(lot.brass, [V(-0.040, REEL.y + Math.cos(a) * 0.0675, REEL.z + Math.sin(a) * 0.0675), V(0.040, REEL.y + Math.cos(a) * 0.0675, REEL.z + Math.sin(a) * 0.0675)], 0.0048, { seg: 12 });
  winding(lot.plain, 0.0500, -0.0295, 0.059, 0.0021, LINE, on(0));
  // its plates: cream enamel with the duck over three waves; upright as the rod lies
  const U = V(0, Math.cos(TILT), -Math.sin(TILT));
  for (const e of [-1, 1]) {
    lathe(lot.plain, e > 0 ? [[0.0688, 0.0150], [0.045, 0.0168], [0, 0.0175]] : [[0, -0.0175], [0.045, -0.0168], [0.0688, -0.0150]], { seg: 56, id: CREAM, m: on(e * 0.041) });
    const N = V(e, 0, 0), T = V().crossVectors(U, N), face = new THREE.Matrix4().makeBasis(T, U, N).setPosition(REEL.x + e * 0.0578, REEL.y, REEL.z), put = (x, y, k, deep) => face.clone().multiply(new THREE.Matrix4().compose(V(x, y, 0), new THREE.Quaternion(), V(k, k, deep)));
    duckBoss(lot.brass, put(0, 0.016, 0.062, 0.016), 16);
    for (const [y, w] of [[-0.018, 0.034], [-0.026, 0.026], [-0.034, 0.016]]) pipe(lot.brass, Array.from({ length: 33 }, (_, k) => V((k / 16 - 1) * w, y + Math.sin((k / 16 - 1) * w * 270) * 0.0022, 0.0006)), (f) => 0.0015 * Math.sin(f * Math.PI) ** 0.4 + 0.0002, { seg: 8, m: put(0, 0, 1, 1) });
  }
}

/** The crank, turning about x at its own origin. */
function shapeCrank(lot) {
  const out = V(1, 0, 0), arm = 0.060;
  lathe(lot.brass, [[0.0135, -0.004], [0.0140, 0.004], [0.0120, 0.009], [0.0070, 0.010], [0.0065, 0.014], [0, 0.015]], { seg: 28, m: along(V(0, 0, 0), out) });
  pipe(lot.brass, [V(0.003, 0.004, 0), V(0.004, -0.012, 0), V(0.009, -0.030, 0), V(0.016, -0.046, 0), V(0.018, -arm, 0)], (f) => 0.0068 - 0.0012 * Math.sin(f * Math.PI), { seg: 14 });
  lathe(lot.brass, [[0, 0.010], [0.0095, 0.011], [0.0110, 0.014], [0.0110, 0.020], [0.0085, 0.024], [0.0130, 0.027], [0.0135, 0.031], [0.0120, 0.034]], { seg: 28, m: along(V(0, -arm, 0), out) });
  lathe(lot.wood, [[0.0115, 0.034], [0.0145, 0.040], [0.0175, 0.052], [0.0185, 0.066], [0.0170, 0.080], [0.0140, 0.089], [0.0115, 0.091]], { seg: 32, m: along(V(0, -arm, 0), out) });
  lathe(lot.brass, [[0.0125, 0.090], [0.0125, 0.0935], [0.0095, 0.0965], [0, 0.0975]], { seg: 28, m: along(V(0, -arm, 0), out) });
}

/** The float: it lies in the water to its seam; the line is made fast at y = 0.24. */
function shapeFloat(lot) {
  const R = 0.098, half = (up) => Array.from({ length: 15 }, (_, k) => { const a = 0.018 + (k / 14) * (Math.PI / 2 - 0.018 - 0.16); return [Math.cos(a) * R, up * Math.sin(a) * R]; });
  lathe(lot.plain, [[R * 0.982, 0], ...half(1), [0.012, R * 0.990]], { seg: 48, id: SCARLET }); lathe(lot.plain, [[0.012, -R * 0.990], ...half(-1).reverse(), [R * 0.982, 0]], { seg: 48, id: IVORY });
  lathe(lot.brass, [[0.0260, 0.0925], [0.0265, 0.098], [0.0230, 0.103], [0.0200, 0.106], [0.0200, 0.124], [0.0180, 0.128], [0.0115, 0.130], [0.0110, 0.205], [0.0135, 0.208], [0.0135, 0.214], [0.0110, 0.220], [0.0100, 0.232], [0.0060, 0.239], [0, 0.240]], { seg: 28 });
  lathe(lot.brass, [[0, -0.128], [0.0130, -0.127], [0.0165, -0.122], [0.0170, -0.104], [0.0230, -0.101], [0.0245, -0.093]], { seg: 28 });
}

/** The rod and the float as groups. `pull(bend)`: how far (metres) the tip is drawn under; `turn(by)`: winds the crank; `tip`:
 * where the line leaves the rod. */
export function makeTackle() {
  const bend = uniform(0.1), looks = finishes(bend);
  const build = (shape, name) => {
    const lot = lots(), group = new THREE.Group(); group.name = name; shape(lot);
    for (const [k, h] of Object.entries(lot)) if (h.i.length) { const mesh = new THREE.Mesh(meshOf(h), looks[k]); mesh.name = `${name}_${k}`; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); }
    return group;
  };
  const rod = build(shapeRod, 'BambooFishingRod'), crank = build(shapeCrank, 'BambooFishingRod_Crank'), float_ = build(shapeFloat, 'CoastalFishingFloat'), tip = new THREE.Object3D();
  // the crank turns on the plate's lower rim
  crank.position.set(REEL.x + 0.0605, REEL.y - Math.cos(TILT) * 0.046, REEL.z + Math.sin(TILT) * 0.046); crank.rotation.x = -TILT + 0.7;
  const string = new THREE.LineBasicNodeMaterial({ color: 0xe6faf6, transparent: true, opacity: 0.62 }); string.positionNode = looks.cane.positionNode;
  const run = [V(0, REEL.y + 0.02, REEL.z - 0.045), ...GUIDES.map((y) => { const k = 1 - 0.5 * ((y - GUIDES[0]) / (GUIDES.at(-1) - GUIDES[0])); return V(0, y, cane(y) + 0.006 + 0.019 * k); }), V(0, ROD + 0.004, 0.0125)];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(run.flatMap((a, i) => (i ? Array.from({ length: 8 }, (_, k) => run[i - 1].clone().lerp(a, (k + 1) / 8)) : [a]))), string);
  line.name = 'BambooFishingRod_Line'; line.frustumCulled = false; rod.add(crank, line, tip);
  return { rod, float: float_, tip, turn: (by) => { crank.rotation.x += by; }, pull: (b) => { bend.value = b; tip.position.set(0, ROD + 0.004, 0.0125 + b * sway(ROD)); } };
}

/** The bottle that comes up on the hook, a letter rolled in it, its cork under wax. `seal(hex)` colours the wax. */
export function makeCatch() {
  const looks = finishes(), lot = lots(), shell = heap(), wax = heap(), group = new THREE.Group();
  lathe(shell, [[0, -0.098], [0.030, -0.101], [0.052, -0.110], [0.070, -0.108], [0.078, -0.098], [0.079, -0.080], [0.079, 0.045], [0.074, 0.075], [0.058, 0.103], [0.038, 0.122], [0.030, 0.142], [0.0285, 0.182], [0.035, 0.185], [0.036, 0.197], [0.033, 0.203], [0.026, 0.203]], { seg: 48 });
  lathe(lot.plain, [[0.0255, 0.165], [0.0265, 0.205], [0.0290, 0.228], [0.0275, 0.232], [0, 0.233]], { seg: 28, id: CORK });
  // the letter, wound on itself, and the ribbon round it
  const leaf = place(0, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(0.16)), roll = Array.from({ length: 70 }, (_, k) => { const a = (k / 69) * 3.4 * TAU, q = 0.018 + (k / 69) * 0.017; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const sheet = heap(), h = 0.076; roll.forEach(([x, z], k) => { const [ax, az] = roll[Math.max(0, k - 1)], [bx, bz] = roll[Math.min(69, k + 1)], l = Math.hypot(bx - ax, bz - az), n = [(bz - az) / l, 0, -(bx - ax) / l]; for (const y of [-h, h]) { sheet.p.push(x, y, z); sheet.n.push(...n); sheet.s.push(k * 0.003, y, PAPER, 0); } if (k) { const b = k * 2; sheet.i.push(b - 2, b, b - 1, b - 1, b, b + 1, b - 2, b - 1, b, b - 1, b + 1, b); } });
  pour(lot.plain, sheet, leaf); lathe(wax, [[0.0355, -0.009], [0.0372, -0.008], [0.0372, 0.008], [0.0355, 0.009]], { seg: 36, m: leaf });
  // wax over the cork, run down the neck in drips
  lathe(wax, [[0.0372, 0.196], [0.0385, 0.206], [0.0350, 0.214], [0.0318, 0.224], [0.0305, 0.234], [0.0240, 0.2385], [0, 0.2395]], { seg: 32 });
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + (k % 3) * 0.2, long = 0.018 + ((k * 5) % 7) * 0.006, c = Math.cos(a), q = Math.sin(a); pipe(wax, [V(c * 0.0365, 0.202, q * 0.0365), V(c * 0.0375, 0.194, q * 0.0375), V(c * 0.0325, 0.180, q * 0.0325), V(c * 0.0320, 0.194 - long, q * 0.0320)], (f) => 0.0040 + 0.0022 * f ** 3, { seg: 8 }); }
  const red = new THREE.MeshPhysicalNodeMaterial({ name: 'M_Sealing_Wax', roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.2 }); red.userData.weathered = true;
  const outside = new THREE.Mesh(meshOf(shell), glass({ name: 'M_Bottle_Glass', side: THREE.DoubleSide }));
  outside.renderOrder = 3; group.add(new THREE.Mesh(meshOf(lot.plain), looks.plain), new THREE.Mesh(meshOf(wax), red), outside); group.name = 'CoastalCatchReveal';
  return { group, seal: (hex) => red.color.setHex(hex).multiplyScalar(0.6) };
}

/** `count` yuzu for the pool: pitted peel, a dimple at the stalk, one leaf left on. */
export function makeYuzu(count) {
  const lot = lots(), R = 0.125, skin = [[0, -0.90], [0.10, -0.92], [0.30, -0.93], [0.62, -0.80], [0.88, -0.47], [1, 0], [0.92, 0.42], [0.68, 0.74], [0.40, 0.88], [0.20, 0.87], [0.09, 0.82], [0, 0.80]];
  const curve = new THREE.CatmullRomCurve3(skin.map(([r, y]) => V(r, y, 0)), false, 'centripetal').getPoints(34).map(({ x, y }) => [Math.max(0, x) * R * 1.05, y * R * 0.92]);
  lathe(lot.plain, curve, { seg: 40, id: PEEL });
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; ball(lot.plain, new THREE.Matrix4().compose(V(Math.cos(a) * 0.012, 0.0975, Math.sin(a) * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, -0.35)), V(0.013, 0.0035, 0.007)), 8, LEAF); }
  pipe(lot.plain, [V(0, 0.092, 0), V(0.002, 0.112, 0.001), V(0.008, 0.128, 0.002)], (f) => 0.0052 - 0.0012 * f, { seg: 10, id: LEAF });
  const leaf = heap(); ball(leaf, new THREE.Matrix4().makeScale(1, 1, 1), 20, LEAF); // drawn out to a point at each end, folded along the middle, drooping
  bendPart(leaf, (x, y, z) => { const w = z * Math.sqrt(Math.max(0, 1 - x * x)) * 0.034 * 1.15, u = (x + 1) / 2; return [0.008 + u * 0.125, 0.126 + 0.030 * Math.sin(u * 2.4) - 0.050 * u * u + Math.abs(w) * 0.35 + y * 0.0016, 0.002 + w + 0.018 * u * u]; });
  pour(lot.plain, leaf);
  const mesh = new THREE.InstancedMesh(meshOf(lot.plain), finishes().plain, count); mesh.name = 'FloatingYuzuToys'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
