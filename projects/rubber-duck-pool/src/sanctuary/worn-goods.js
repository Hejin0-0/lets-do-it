// The small furniture that comes as loaded models: desk, easel, board, bucket, lamps, cups. A model does not say how its
// boards run or which piece a point is on, so that is measured here, and then it takes the same finishes as the estate.
import * as THREE from 'three/webgpu';
import { agedBrass, blackIron, glazedWare, timber } from './finishes.js';

const V = () => new THREE.Vector3();

/** Gives a loaded shape its `stuff` (see shapes.js): metres along and across each piece, and the piece's number. A piece is
 * whatever hangs together; it runs the way it is longest, but tubs, and what is as tall as it is wide, stand upright. */
export function measurePieces(geometry, matrix) {
  const { position, normal } = geometry.attributes, index = geometry.index, n = position.count, turn = new THREE.Matrix3().getNormalMatrix(matrix);
  const P = Array.from({ length: n }, (_, i) => V().fromBufferAttribute(position, i).applyMatrix4(matrix)), N = P.map((_, i) => V().fromBufferAttribute(normal, i).applyMatrix3(turn).normalize());
  const seen = new Map(), up = P.map((p, i) => { const key = `${Math.round(p.x * 5e3)},${Math.round(p.y * 5e3)},${Math.round(p.z * 5e3)}`; if (!seen.has(key)) seen.set(key, i); return seen.get(key); });
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const corners = index ? [...index.array] : P.map((_, i) => i), faces = new Map();
  for (let k = 0; k < corners.length; k += 3) { const [a, b, c] = [0, 1, 2].map((q) => root(corners[k + q])); up[b] = a; up[root(c)] = a; }
  for (let k = 0; k < corners.length; k += 3) { const [a, b, c] = [0, 1, 2].map((q) => P[corners[k + q]]), r = root(corners[k]); if (!faces.has(r)) faces.set(r, []); faces.get(r).push(V().crossVectors(b.clone().sub(a), c.clone().sub(a))); }
  const pieces = new Map(); for (let i = 0; i < n; i++) { const r = root(i); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(i); }
  const stuff = new Float32Array(n * 4); let id = 0;
  for (const [r, list] of pieces) {
    const mid = list.reduce((s, i) => s.add(P[i]), V()).divideScalar(list.length), q = list.map((i) => P[i].clone().sub(mid)), span = (d) => { const t = q.map((v) => v.dot(d)); return Math.max(...t) - Math.min(...t); };
    const axes = [V().set(1, 0, 0), V().set(0, 1, 0), V().set(0, 0, 1)], run = axes.reduce((a, b) => (span(b) > span(a) ? b : a)).clone();
    for (let k = 0; k < 24; k++) { const next = V(); for (const v of q) next.addScaledVector(v, v.dot(run)); if (next.lengthSq() > 1e-18) run.copy(next.normalize()); }
    // its sides: the quarter turn that most of its surface agrees on (not its corners: those are mostly on the bevels). `even`:
    // how much it agrees, 0 for what was turned on a lathe
    const sides = (run) => {
      const u = V().crossVectors(run, Math.abs(run.y) < 0.9 ? axes[1] : axes[0]).normalize(), v = V().crossVectors(run, u); let c4 = 0, s4 = 0, all = 1e-12;
      for (const face of faces.get(r) ?? []) { const x = face.dot(u), y = face.dot(v), a = Math.atan2(y, x) * 4, w = Math.hypot(x, y); c4 += Math.cos(a) * w; s4 += Math.sin(a) * w; all += w; }
      const a = Math.atan2(s4, c4) / 4, e = u.multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); return { e, f: V().crossVectors(run, e), even: Math.hypot(c4, s4) / all };
    };
    const [wx, wy, wz] = axes.map(span), tub = Math.abs(wx - wz) < 0.08 * wx && sides(axes[1]).even < 0.4;
    if (tub || wy * 1.25 > span(run)) run.copy(axes[1]);
    const { e, f, even } = sides(run), at = q.map((p) => [p.dot(run), p.dot(e), p.dot(f)]), he = Math.max(...at.map((p) => Math.abs(p[1]))), hf = Math.max(...at.map((p) => Math.abs(p[2]))), sheet = Math.min(he, hf) < 0.03 * Math.max(he, hf); // (a face that came loose from its box)
    const wide = even < 0.4 ? at.reduce((t, p) => t + Math.hypot(p[1], p[2]), 0) / at.length : 0; id += 1;
    list.forEach((i, k) => {
      const [along, qe, qf] = at[k], ne = N[i].dot(e), nf = N[i].dot(f), end = Math.abs(N[i].dot(run)) > 0.8, lean = Math.abs(ne) - Math.abs(nf);
      // which side a point is on: its normal says, and on a softened corner, where that is of two minds, its place
      const onE = sheet ? he < hf : Math.abs(lean) > 0.25 ? lean > 0 : he - Math.abs(qe) < hf - Math.abs(qf), out = (d) => (sheet ? 1 : Math.sign(d));
      // round a corner the measure runs on without a jump: each side is read toward the next. What is turned (a post, a tub) is
      // measured by the angle, out from its front both ways, so that its grain draws together where it narrows.
      stuff.set(end ? [qe * 0.2, qf, id, 0] : [along, wide ? Math.abs(Math.atan2(qf, qe)) * wide : onE ? qf * out(qe) : qe * out(qf), id, 0], i * 4);
    });
  }
  return geometry.setAttribute('stuff', new THREE.BufferAttribute(stuff, 4));
}

const worn = { handled: true };
/** Which finish a loaded material takes, by how its name begins. */
const GOODS = [
  ['M_AAA_Hinoki_Warm', (wood) => timber(wood, [0.150, 0.056, 0.022], { ...worn, gloss: 0.62, name: 'M_Worn_Cedar' })],
  ['M_AAA_Keyaki_Dark', (wood) => timber(wood, [0.100, 0.036, 0.015], { ...worn, gloss: 0.70, name: 'M_Worn_Keyaki' })],
  ['M_AAA_Irori_Kamachi_Cedar', (wood) => timber(wood, [0.190, 0.078, 0.032], { ...worn, gloss: 0.35, name: 'M_Worn_Bucket' })],
  ['M_AAA_Easel_SmokedKeyaki', (wood) => timber(wood, [0.075, 0.031, 0.016], { ...worn, gloss: 0.60, name: 'M_Worn_Smoked' })],
  ['M_AAA_Easel_Keyaki', (wood) => timber(wood, [0.120, 0.043, 0.019], { ...worn, gloss: 0.50, name: 'M_Worn_Easel' })],
  ['M_AAA_Brass_Patinated', () => agedBrass([0.80, 0.545, 0.215], 'M_Worn_Brass', worn)],
  ['M_AAA_Forged_Iron', () => blackIron()], ['M_AAA_Cast_Iron', () => blackIron()], ['M_AAA_Tetsubin_SootIron', () => blackIron()],
  ['M_Linen_Cream', () => glazedWare('M_Worn_Cup', [0.560, 0.485, 0.370])], ['M_AAA_Porcelain_WarmIvory', () => glazedWare('M_Worn_Porcelain', [0.600, 0.545, 0.440], { specks: 0.12 })],
  ['M_AAA_Stoneware_Celadon', () => glazedWare('M_Worn_Celadon', [0.150, 0.235, 0.190])], ['M_Irori_Yunomi', () => glazedWare('M_Worn_Yunomi', [0.062, 0.052, 0.044])],
  ['M_AAA_Palette_EnamelOuter', () => glazedWare('M_Worn_Enamel', [0.045, 0.092, 0.076], { steel: true })],
  ['M_Kawara', () => glazedWare('M_Worn_Kawara', [0.012, 0.078, 0.054], { outdoors: true })],
];

const made = new Map(); // one material a finish, whichever chunk asks first
/** Lays the finishes on a loaded chunk. `wood`: the grain's scan. Returns how many meshes took one. */
export function wearGoods(root, wood) {
  let count = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const row = o.isMesh && GOODS.find(([name]) => o.material.name?.startsWith(name));
    if (!row || !(wood || row[1].length === 0)) return;
    if (!made.has(row[1])) made.set(row[1], row[1](wood));
    measurePieces(o.geometry, o.matrixWorld); o.material = made.get(row[1]); count += 1;
  });
  return count;
}
