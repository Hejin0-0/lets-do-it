// Three versions of whatever is dear to draw: the fine one for an eye close by, one a few millimetres out for the view from
// far off, and a coarse one, a centimetre or so out, for the mirrors and the shadows. What runs all over the terraces is also
// cut by area for an eye that is among it, so that only what is in sight is drawn at all, and only what is near is drawn finely.
import * as THREE from 'three/webgpu';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { EYE_ONLY, FAR, SHADE, UNMIRRORED } from './surroundings.js';

const AREA = 11, MANY = 30000; // metres an area is wide; how many triangles a mesh may have before it is cut
const NEAR = 12, NEARISH = 20, DISTANT = 25; // metres to a piece at which the eye changes over: where there is a middle version, where there is not, and to the coarse one
/** What the eye is shown of each thing: every piece, `fine` when near and `rest` when not; but `whole` once no piece is near,
 * and `distant` once they are all a long way off. */
const sets = [];

export const simplifierReady = MeshoptSimplifier.ready;

/** Sorts `count` things into the areas they lie in; `spot(i)` gives [x, z]. */
export function byArea(count, spot) {
  const bins = new Map();
  for (let i = 0; i < count; i++) { const [x, z] = spot(i), k = Math.floor(x / AREA) * 1000 + Math.floor(z / AREA); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); }
  return [...bins.values()];
}

/** The triangles of `geometry` that are left when nothing may move by more than `error` metres. */
export function fewer(geometry, error, rules = []) {
  const at = geometry.attributes.position, index = geometry.index, all = new Uint32Array(index ? index.count : at.count), short = new Int32Array(at.count).fill(-1), long = [];
  for (let i = 0; i < all.length; i++) { const v = index ? index.getX(i) : i; if (short[v] < 0) short[v] = long.push(v) - 1; all[i] = short[v]; }
  const points = new Float32Array(long.length * 3); long.forEach((v, i) => { points[i * 3] = at.getX(v); points[i * 3 + 1] = at.getY(v); points[i * 3 + 2] = at.getZ(v); });
  return MeshoptSimplifier.simplify(all, points, 3, 0, error, ['ErrorAbsolute', 'Prune', 'Permissive', ...rules])[0].map((v) => long[v]);
}

const over = (geometry, index) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(index, 1)); return g; };

/** The same points in fewer triangles. */
export function coarseOf(geometry, error, rules) {
  const g = over(geometry, fewer(geometry, error, rules)); g.boundingSphere = geometry.boundingSphere;
  return g;
}

/** A geometry cut by area: pieces over the same points, each with its own triangles. */
export function cutByArea(geometry) {
  const at = geometry.attributes.position, index = geometry.index, corner = (i) => (index ? index.getX(i) : i), box = new THREE.Box3(), p = new THREE.Vector3();
  return byArea((index ? index.count : at.count) / 3, (t) => [0, 1, 2].reduce((m, k) => { const v = corner(t * 3 + k); m[0] += at.getX(v) / 3; m[1] += at.getZ(v) / 3; return m; }, [0, 0])).map((tris) => {
    const mine = new Uint32Array(tris.length * 3); tris.forEach((t, i) => { for (let k = 0; k < 3; k++) mine[i * 3 + k] = corner(t * 3 + k); });
    const g = over(geometry, mine); box.makeEmpty(); for (const v of mine) box.expandByPoint(p.fromBufferAttribute(at, v)); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}
/** Makes a still mesh that runs all over the place into one for each area; gives them all. */
function split(mesh) {
  const g = mesh.geometry; if ((g.index ? g.index.count : g.attributes.position.count) / 3 < MANY) return [mesh];
  return cutByArea(g).map((part, i) => { if (!i) { mesh.geometry = part; return mesh; } const m = new THREE.Mesh(part, mesh.material); m.copy(mesh, false); m.geometry = part; m.raycast = mesh.raycast; mesh.parent?.add(m); return m; });
}

/** From now on `far` stands in for `fine` in the mirrors and in the shadows. */
function mirrored(fine, far) {
  const shade = fine.userData.level !== true && fine.castShadow !== false;
  far.name = `Far_${fine.name}`; far.raycast = () => {}; far.castShadow = shade; far.receiveShadow = fine.receiveShadow; far.userData.level = !shade; far.userData.mirrored = true;
  far.layers.set(UNMIRRORED.test(fine.name) ? SHADE : FAR); eyeOnly(fine); fine.parent?.add(far);
}
function eyeOnly(mesh) { mesh.layers.set(EYE_ONLY); mesh.castShadow = false; mesh.userData.level = true; return mesh; }
/** From now on `far` stands in for `fine` in the mirrors, in the shadows and from a distance. */
export function pair(fine, far) { mirrored(fine, far); sets.push({ whole: null, pieces: [{ fine, rest: far }] }); }
/** The same for what is cut: `pieces` are [fine, from a distance], `whole` is all of it from a distance. */
export function pairCut(pieces, whole, far) {
  mirrored(pieces[0][0], far); eyeOnly(whole); for (const piece of pieces) piece.forEach(eyeOnly);
  sets.push({ whole, pieces: pieces.map(([fine, rest]) => ({ fine, rest })) });
}

/** Gives a still mesh its coarser versions: `error` metres out from a distance, `rough` in the mirrors and the shadows. */
export function coarsen(mesh, error = 0.007, rough = 0.015) {
  const less = (from, e, rules) => { const m = new THREE.Mesh(coarseOf(from.geometry, e, rules), mesh.material); m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); return m; };
  const middle = (from, rules) => { const m = eyeOnly(less(from, error, rules)); m.name = `Mid_${mesh.name}`; m.raycast = () => {}; m.receiveShadow = mesh.receiveShadow; mesh.parent?.add(m); return m; };
  mesh.castShadow = !mesh.userData.level; const whole = middle(mesh), distant = less(whole, rough - error); mirrored(mesh, distant);
  const parts = split(mesh); // cut edges stay put, or gaps would open between a fine piece and its coarse neighbour
  sets.push(parts.length > 1 ? { whole, distant, pieces: parts.map((fine) => ({ fine, rest: middle(fine, ['LockBorder']) })) } : { whole: null, pieces: [{ fine: mesh, rest: whole }] });
}

/** Too small to be missed from a distance. */
export const onlyNear = (mesh) => { sets.push({ whole: null, pieces: (mesh.isInstancedMesh ? [mesh] : split(mesh)).map((fine) => ({ fine, rest: null })) }); };

let all = false;
/** While `on`, every version of everything is shown at once (to have them all made ready). */
export const showEveryDetail = (on) => { all = on; };
const ball = new THREE.Sphere(), see = (mesh, wanted) => { const on = wanted || all; if (!mesh.userData.mirrored) mesh.visible = on; else if (on) mesh.layers.enable(EYE_ONLY); else mesh.layers.disable(EYE_ONLY); };
/** Shows the eye the version for how far each thing is from it. */
export function chooseDetail(eye) {
  for (const { whole, distant, pieces } of sets) {
    let least = Infinity;
    for (const piece of pieces) {
      const { fine, rest } = piece, s = fine.isInstancedMesh ? fine.boundingSphere : fine.geometry.boundingSphere ?? (fine.geometry.computeBoundingSphere(), fine.geometry.boundingSphere);
      const away = ball.copy(s).applyMatrix4(fine.matrixWorld).distanceToPoint(eye); least = Math.min(least, away);
      piece.far = away > (piece.reach ??= rest && (rest.isInstancedMesh || rest.userData.mirrored) ? NEARISH : NEAR) - (piece.far ? 0.6 : 0); // and back a little nearer, so it does not flutter
    }
    const uncut = !!whole && pieces.every((p) => p.far), off = !!distant && uncut && least > DISTANT; if (distant) see(distant, off); if (whole) see(whole, uncut && !off);
    for (const { fine, rest, far } of pieces) { see(fine, !far); if (rest) see(rest, far && !uncut); }
  }
}
