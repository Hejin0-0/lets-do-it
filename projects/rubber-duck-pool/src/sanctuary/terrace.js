import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraViewMatrix, clamp, dot, float, floor, fract, fwidth, length, max, min, mix,
  normalWorldGeometry, normalize, positionWorld, pow, sin, smoothstep, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { noise } from './noise.js';
import { SLIDE_CURVES, evalCubic } from './circulation.js';

// The copper slide: where it runs, and its beaten, lapped sheets, drawn from the world so that they stay sharp close by.

const hash2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const pixelSize = () => length(fwidth(positionWorld));
/** 1 below `from`, 0 above `to`. */
export const fade = (from, to, x) => float(1).sub(smoothstep(from, to, x));

/** The slide's centre line as [x, y, z, metres run so far]. */
export function slideLine(steps = 120) {
  const line = [];
  for (const c of SLIDE_CURVES) for (let i = line.length ? 1 : 0; i <= steps; i++) line.push([...evalCubic(...c, i / steps), 0]);
  for (let i = 1; i < line.length; i++) line[i][3] = line[i - 1][3] + Math.hypot(...[0, 1, 2].map((k) => line[i][k] - line[i - 1][k]));
  return line;
}

/** For a point: metres down the slide, and metres to the side of its centre line. */
export function alongSlide(line, x, z) {
  let at = 0, best = Infinity;
  line.forEach((p, i) => { const d = (x - p[0]) ** 2 + (z - p[2]) ** 2; if (d < best) { best = d; at = i; } });
  const a = line[Math.max(0, at - 1)], b = line[Math.min(line.length - 1, at + 1)], tx = b[0] - a[0], tz = b[2] - a[2], n = Math.hypot(tx, tz);
  const dx = x - line[at][0], dz = z - line[at][2];
  return [line[at][3] + (dx * tx + dz * tz) / n, (dz * tx - dx * tz) / n];
}

const uFlow = uniform(0);
const LAP = 1.05; // metres from one copper sheet to the next

/** Beaten copper sheet, lapped and riveted: bright where water and ducks have polished it, brown toward the rims,
 * verdigris bleeding from the laps, a skin of running water down the middle. Colour (xyz), roughness (w). */
const copperLook = Fn(() => {
  const flow = attribute('flow', 'vec2'), s = flow.x, d = flow.y, pixel = pixelSize();
  const near = fade(0.004, 0.016, pixel);
  const p = vec2(s, d);
  const lap = fract(s.div(LAP)).mul(LAP), sheet = floor(s.div(LAP));
  const polish = fade(0.16, 0.46, abs(d).add(noise(vec2(s.mul(0.9), d.mul(5))).mul(0.10)));
  const cloud = noise(p.mul(vec2(2.1, 3.4))).mul(0.6).add(noise(p.mul(vec2(7, 11))).mul(0.4));
  const col = mix(vec3(0.42, 0.135, 0.055), vec3(0.94, 0.42, 0.235), clamp(polish.mul(0.8).add(cloud.mul(0.35)).add(0.18), 0, 1)).toVar();
  col.mulAssign(hash2(vec2(sheet, 3.1)).mul(0.22).add(0.88));
  // hair scratches down the run
  const scratch = pow(abs(noise(vec2(s.mul(1.3), d.mul(170)))), 0.5).mul(near);
  col.mulAssign(float(1.04).sub(scratch.mul(0.16)));
  // verdigris: in runs below each lap, and along the rims
  const runs = noise(vec2(s.mul(0.7).add(sheet.mul(9)), d.mul(13))).mul(0.5).add(0.5);
  const bleed = fade(0, 0.34, lap).mul(runs).mul(1.25).add(smoothstep(0.44, 0.64, abs(d)).mul(cloud.mul(0.6).add(0.55)));
  const crust = bleed.mul(0.92).add(cloud.mul(0.30)).add(noise(p.mul(vec2(19, 31))).mul(0.16)).add(noise(p.mul(83)).mul(0.10).mul(near)).toVar(); // it eats in from the edges, crumbling
  col.mulAssign(float(1).sub(smoothstep(0.44, 0.68, crust).mul(0.42)));
  const green = smoothstep(0.66, 0.92, crust.add(noise(p.mul(vec2(43, 57))).mul(0.14))).mul(float(1).sub(polish.mul(0.55))).toVar();
  col.assign(mix(col, mix(vec3(0.050, 0.120, 0.095), vec3(0.125, 0.265, 0.215), runs.mul(0.6).add(noise(p.mul(vec2(23, 29))).mul(0.4).add(0.2))), green.mul(0.80)));
  col.mulAssign(float(1).sub(fade(0, max(pixel, 0.004), min(lap, float(LAP).sub(lap))).mul(0.6)));
  const rough = mix(mix(0.46, 0.27, polish).add(scratch.mul(0.10)), 0.86, green);
  col.mulAssign(float(1).sub(fade(0.16, 0.36, abs(d)).mul(0.22)));
  return vec4(col, mix(rough, 0.24, fade(0.12, 0.34, abs(d)).mul(0.9)));
});

const copperNormal = Fn(() => {
  const flow = attribute('flow', 'vec2'), s = flow.x, d = flow.y, pixel = pixelSize();
  const near = fade(0.004, 0.02, pixel), mid = fade(0.02, 0.08, pixel);
  const lap = fract(s.div(LAP)).mul(LAP);
  const film = fade(0.10, 0.36, abs(d));
  // hammer marks: shallow round dints
  const dints = vec2(noise(vec2(s, d).mul(15)), noise(vec2(s, d).mul(15).add(30))).mul(0.055).mul(mid);
  // the running skin of water: long wrinkles hurrying down, a finer chatter over them
  const x = s.sub(uFlow.mul(1.5));
  const run = vec2(
    noise(vec2(x.mul(5), d.mul(9))).mul(0.10).add(noise(vec2(s.sub(uFlow.mul(2.3)).mul(17), d.mul(21))).mul(0.09).mul(near)),
    noise(vec2(x.mul(3.2).add(50), d.mul(26))).mul(0.12),
  ).mul(mid);
  const slope = dints.mul(float(1).sub(film.mul(0.7))).add(run.mul(film)).toVar();
  slope.x.addAssign(fade(0.010, 0.030, lap).mul(0.5).mul(mid)); // the lap's lip
  // rivets: a row below each lap
  const at = vec2(lap.sub(0.05), fract(d.div(0.095)).sub(0.5).mul(0.095)), r = length(at);
  slope.addAssign(at.div(max(r, 0.001)).mul(fade(0.008, 0.013, r)).mul(near).mul(smoothstep(0.002, 0.011, r)).mul(1.1));
  const N = normalize(normalWorldGeometry), down = attribute('heading', 'vec3'), side = normalize(down.cross(N));
  return normalize(cameraViewMatrix.mul(vec4(normalize(N.add(down.mul(slope.x)).add(side.mul(slope.y))), 0)).xyz);
});

/** Dresses the loaded chunk's slide. Call after it is weathered. */
export function dressSlide(root) {
  root.updateMatrixWorld(true);
  const slide = root.getObjectByName('L04_Copper_Aqueduct_Slide_1');
  if (!slide?.material.isNodeMaterial) return;
  measureSlide(slide, slideLine());
  slide.material = copper(slide.material);
}

/** Tells each of the slide's vertices how far down and across the run it is, and which way is down. */
function measureSlide(mesh, line) {
  const p = mesh.geometry.attributes.position, v = new THREE.Vector3(), flow = new Float32Array(p.count * 2), heading = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const [s, d] = alongSlide(line, v.x, v.z), next = line.findIndex((q) => q[3] >= s), at = next < 1 ? (next ? line.length - 1 : 1) : next;
    flow.set([s, d], i * 2);
    v.set(...[0, 1, 2].map((k) => line[at][k] - line[at - 1][k])).normalize().toArray(heading, i * 3);
  }
  mesh.geometry.setAttribute('flow', new THREE.BufferAttribute(flow, 2));
  mesh.geometry.setAttribute('heading', new THREE.BufferAttribute(heading, 3));
}

function copper(from) {
  const mat = new THREE.MeshStandardNodeMaterial({ name: 'M_Slide_Copper', metalness: 0.92, side: from.side });
  const look = copperLook();
  mat.colorNode = look.xyz;
  mat.roughnessNode = look.w;
  mat.normalNode = copperNormal();
  mat.envMapIntensity = 1.15;
  return mat;
}

/** Runs the water down the slide. */
export const flowSlide = (t) => { uFlow.value = t % 600; };
