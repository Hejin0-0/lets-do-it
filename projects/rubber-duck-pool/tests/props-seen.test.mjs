// What the camera cannot see is not drawn: seenRuns keeps every placement whose ball reaches into the view, and only those.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { seenRuns, PROP_FLOATS, OWN, lighten, decodeProps, loadProps } from '../src/pool/props.js';
import { RESORT_SHAPES } from '../src/pool/resort-shapes.js';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// a camera at the origin looking along -z, 90 degrees across (columns): x and y over w = -z
const VP = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.1, 0];
const place = (list) => {
  const inst = new Float32Array(list.length * PROP_FLOATS);
  list.forEach(([x, y, z, s = 1], i) => inst.set([s, 0, 0, x, 0, s, 0, y, 0, 0, s, z], i * PROP_FLOATS));
  return [list.map((_, i) => ({ at: [0, 0, 0], r: 1, lods: [[i * 30, 30], [600 + i * 9, 9], [900 + i * 6, 6]] })), inst];
};

test('a placement ahead is drawn, one behind, far to the side or hidden is not, and neighbours go in one draw', () => {
  const [runs, inst] = place([[0, 0, -10], [3, 0, -10], [0, 0, 10], [30, 0, -10], [0, 0, -5, 0], [0, 9, -10]]);
  assert.deepEqual([...seenRuns(runs, inst, 0, VP, 0, I, 0, 1e5)], [0, 60, 150, 30]);
});

test('one whose middle is outside but whose ball reaches in is drawn', () => {
  const [runs, inst] = place([[11, 0, -10], [11.6, 0, -10], [0, 0, 0.9]]);
  assert.deepEqual([...seenRuns(runs, inst, 0, VP, 0, I, 0, 1e5)], [0, 30, 60, 30]);
});

test('one so far that its lighter mesh looks the same is drawn with that; the sun\'s map takes the shapes only', () => {
  const [runs, inst] = place([[0, 0, -3], [0, 0, -9], [0, 0, -9, 3]]);   // 2000 px tall, 90 degrees: 6 mm is 0.7 px from 4.3 units on
  assert.deepEqual([...seenRuns(runs, inst, 0, VP, 0, I, 0, 2000)], [0, 30, 609, 9, 60, 30]);
  assert.deepEqual([...seenRuns(runs, inst, 0, VP, 0, I, 0)], [900, 18]);
});

test('the lighter meshes: far fewer triangles, on the same vertices, and never farther off than they may be', async () => {
  await MeshoptSimplifier.ready;
  const file = new Uint8Array(readFileSync(new URL('../public/props/resort.bin', import.meta.url))), m = RESORT_SHAPES.models.lantern;
  const { V, I } = decodeProps(file.buffer, RESORT_SHAPES), l = lighten({ ...m, V, I }, MeshoptSimplifier);
  assert.equal(l.near.length + l.glass.length, m.indices);
  assert.ok(l.far.length < l.near.length * 0.8 && l.shade.length <= l.far.length, `${l.near.length} near, ${l.far.length} far, ${l.shade.length} in shade`);
  for (const k of ['far', 'shade']) for (const ax of [0, 1, 2]) {   // its extent holds
    const ends = (ix) => { let lo = Infinity, hi = -Infinity; for (const q of ix) { assert.ok(q < m.vertices); const u = V[(m.vertex + q) * 10 + ax]; lo = Math.min(lo, u); hi = Math.max(hi, u); } return [lo, hi]; };
    const a = ends(l.near), b = ends(l[k]);
    assert.ok(Math.abs(a[0] - b[0]) < 0.0031 && Math.abs(a[1] - b[1]) < 0.0031, `${k}: ${a} became ${b}`);
  }
});

test('each triangle is drawn once, by the shader of its own kind: near, far, and whatever is in view', async () => {
  globalThis.document ??= { baseURI: new URL('../public/', import.meta.url).href };
  const was = globalThis.fetch; globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  let props; try { props = await loadProps(); } finally { globalThis.fetch = was; }
  const { vert, index, runs } = props, inst = new Float32Array(runs.length * PROP_FLOATS);
  runs.forEach((_, i) => inst.set([1, 0, 0, i % 3 ? 0 : 1e4, 0, 1, 0, 0, 0, 0, 1, -40], i * PROP_FLOATS));   // every third out of view
  for (const tall of [1e6, 1]) {
    const drawn = (own) => { const s = seenRuns(runs, inst, 0, VP, 0, I, 0, tall, own), out = []; for (let i = 0; i < s.length; i += 2) for (let k = s[i]; k < s[i] + s[i + 1]; k += 3) out.push(k); return out; };
    const each = [...OWN, null].map((kind, own) => {
      const tris = drawn(own); assert.ok(tris.length > 1000, `${kind}: ${tris.length} triangles`);
      for (const k of tris) { const is = Math.floor(vert[index[k] * 11 + 9]); assert.ok(kind === null ? !OWN.includes(is) : is === kind, `a triangle of kind ${is} among those of ${kind ?? 'the others'}`); }
      return tris;
    });
    assert.deepEqual(each.flat().sort((a, b) => a - b), drawn().sort((a, b) => a - b));
  }
});
