// Decals: what use and weather have left on the things of the garden. Each is a sheet a hair above the face it marks, drawn by
// `markings` in finishes.js: green that has run from brass down stone, a cup's ring, paint and ink, an ember's burn, the damp
// under a bucket, wood gone black round iron.
import * as THREE from 'three/webgpu';
import { markings } from './finishes.js';

export const MARK = { RUN: 0, RING: 1, BLOT: 2, BURN: 3, DAMP: 4 };
const { RING, BLOT, BURN, DAMP, RUN } = MARK, BLOOM = 0xc9a57c, INK = 0x0b1420, SOOT = 0x050302, WET = 0x080502;

/** On what lies flat: [kind, x, y, z, across, colour, strength, turn, long for its width]. */
const FLAT = [
  // the writing desk: a hot cup has clouded the varnish, twice in nearly one place, and a slip of the pen
  [RING, -8.775, 0.8060, 5.505, 0.084, BLOOM, 0.45], [RING, -8.757, 0.8062, 5.492, 0.084, BLOOM, 0.3, 2.1], [BLOT, -9.215, 0.8060, 5.405, 0.050, INK, 0.95, 0.7],
  // the painter's table and what has missed the paper
  [BLOT, 3.52, 0.7590, 5.485, 0.080, 0x2f7fa8, 0.8, 0.4], [BLOT, 3.60, 0.7590, 5.500, 0.034, 0x2f7fa8, 0.7, 1.9], [BLOT, 3.79, 0.7590, 5.490, 0.058, 0xb8402c, 0.8, 2.6], [BLOT, 4.03, 0.7590, 5.480, 0.066, 0xd39a35, 0.75, 4.0], [RING, 3.62, 0.7592, 5.165, 0.086, 0x9fb6b8, 0.55, 1.2], [RING, 3.90, 0.7592, 5.492, 0.080, 0x9fb6b8, 0.45, 2.7],
  // embers that jumped onto the hearth's kerb
  [BURN, -7.22, -1.8285, 13.52, 0.075, SOOT, 0.95], [BURN, -7.17, -1.8285, 13.66, 0.040, SOOT, 0.85, 1.3], [BURN, -7.21, -1.8285, 14.42, 0.055, SOOT, 0.9, 2.2], [BURN, -7.16, -1.8285, 14.86, 0.115, SOOT, 0.9, 4.4],
  // the pier: wet rope and bait buckets have stood by the cleat and the rod's rest
  [DAMP, -4.85, -1.3985, 21.70, 0.62, WET, 0.55, 0.3], [DAMP, -3.52, -1.3985, 22.18, 0.44, WET, 0.6, 1.1], [RING, -3.46, -1.3983, 21.86, 0.30, WET, 0.75, 0.9],
];

/** The marks as one mesh. `runs`: where brass is fixed to stone, as [matrix (facing +z), radius, how far down from its rim]. */
export function marks(runs = []) {
  const list = [
    ...FLAT.map(([kind, x, y, z, across, color, strength, turn = 0, long = 1]) => [kind, new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).setPosition(x, y, z).scale(new THREE.Vector3(across, across * long, 1)), color, strength, 1 / long]),
    ...runs.map(([m, r, down]) => [RUN, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -r * 1.06 - down / 2, 0.004)).scale(new THREE.Vector3(r * 1.7, down, 1)), 0x3c8a70, 0.65, (r * 1.7) / down]),
  ];
  const sheet = new THREE.PlaneGeometry(1, 1), mesh = new THREE.InstancedMesh(sheet, markings(), list.length), tint = new Float32Array(list.length * 3), mark = new Float32Array(list.length * 4), c = new THREE.Color();
  list.forEach(([kind, m, color, strength, wide], i) => { mesh.setMatrixAt(i, m); c.set(color).toArray(tint, i * 3); mark.set([kind, i * 1.618 + 0.3, strength, wide], i * 4); });
  sheet.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3)); sheet.setAttribute('mark', new THREE.InstancedBufferAttribute(mark, 4));
  mesh.name = 'Marks'; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.raycast = () => {};
  return mesh;
}
