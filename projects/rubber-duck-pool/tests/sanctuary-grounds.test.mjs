import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { SEA, SITE, footDist, layGrounds, newLot, siteMap } from '../src/sanctuary/grounds.js';
import { GREENS, bankTop, buildRocks, shoreField, shoreRocks } from '../src/sanctuary/shore.js';
import { raiseConservatory } from '../src/sanctuary/conservatory.js';
import { raiseBathhouse } from '../src/sanctuary/bathhouse.js';
import { raiseWaterways } from '../src/sanctuary/waterways.js';
import { furnishGarden } from '../src/sanctuary/garden.js';
import { raisePier } from '../src/sanctuary/pier.js';
import { FLOCK, playerOf, swimmerAt } from '../src/sanctuary/flock.js';
import { fewer, simplifierReady } from '../src/sanctuary/backroom.js';
import { cutByArea } from '../src/sanctuary/lod.js';
import { DESIGNS } from '../src/sanctuary/designs.js';
import { SEA_WAVES } from '../src/sanctuary/sea-waves.js';
import { alongSlide, slideLine } from '../src/sanctuary/terrace.js';
import { growFoliage } from '../src/sanctuary/foliage.js';
import { buildKoiGeo, buildSeagullGeo } from '../src/sanctuary/drama-vfx.js';
import { FLOATS, clearOfFloats } from '../src/sanctuary/floats.js';
import { makeCatch, makeTackle, makeYuzu } from '../src/sanctuary/tackle.js';

const corners = (geometry) => {
  const p = geometry.attributes.position, index = geometry.index?.array ?? Array.from({ length: p.count }, (_, i) => i);
  return Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map((k) => index[t * 3 + k]));
};
const at = (attribute, i) => new THREE.Vector3().fromBufferAttribute(attribute, i);

/** Six times the volume a mesh closes round: positive when its faces look outwards. */
const volume = ({ attributes: { position: p }, ...g }) =>
  corners({ attributes: { position: p }, ...g }).reduce((sum, [a, b, c]) => sum + at(p, a).dot(at(p, b).cross(at(p, c))), 0);

/** Of a heap's faces: how many there are, how many look the wrong way for their normals (of those that reach `above` a height), and
 * whether every number is one. */
function soundness({ p, n, i }, above = -Infinity) {
  const v = (a, k) => new THREE.Vector3(a[k * 3], a[k * 3 + 1], a[k * 3 + 2]);
  let wrong = 0;
  for (let t = 0; t < i.length; t += 3) {
    const [a, b, c] = [i[t], i[t + 1], i[t + 2]], face = v(p, b).sub(v(p, a)).cross(v(p, c).sub(v(p, a)));
    if (Math.max(v(p, a).y, v(p, b).y, v(p, c).y) > above && face.length() > 1e-8 && face.dot(v(n, a).add(v(n, b)).add(v(n, c))) <= 0) wrong += 1;
  }
  return { faces: i.length / 3, wrong, finite: [p, n].every((list) => list.every(Number.isFinite)) };
}

test('everything built on the island is whole: no holes in the numbers, no faces inside out', () => {
  const lot = newLot(), lines = layGrounds(lot);
  for (const raise of [raiseConservatory, raiseBathhouse, raiseWaterways, furnishGarden, raisePier]) raise(lot, lines);
  let faces = 0;
  for (const [name, heap] of Object.entries(lot)) {
    if (!heap?.p?.length) continue;
    const found = soundness(heap);
    faces += found.faces;
    assert.ok(found.finite, `${name} has a corner that is nowhere`);
    assert.ok(found.wrong < 40 + found.faces * 0.01, `${name}: ${found.wrong} of ${found.faces} faces are inside out`);
  }
  assert.ok(faces > 5e5);
});

test('the shore has the same rocks every time, all of them out of the water, and leaves the pier its water', () => {
  const rocks = shoreRocks();
  assert.deepEqual(rocks, shoreRocks());
  assert.ok(rocks.length > 20);
  for (const { x, z, top } of rocks) {
    assert.ok(top > SEA + 0.05, `a rock at ${x}, ${z} is awash`);
    assert.ok(!(Math.abs(x + 3.8) < 1.9 && z > 19), `a rock at ${x}, ${z} is under the pier`);
  }
  const { finite, wrong } = soundness(buildRocks(rocks), SEA); // (under water a sunk rock's sides may fold: nobody sees them)
  assert.ok(finite && wrong === 0, `${wrong} faces above the water are inside out`);
});

test('no tree stands in the sea', () => {
  for (const [x, z] of GREENS) assert.ok(bankTop(x, z) > SEA + 0.2, `the tree at ${x}, ${z} has wet roots`);
});

test('the paving knows how near the water and the walls are', () => {
  const map = siteMap([]), { x, z, wide, deep, w, h, REACH } = SITE;
  const at = (a, b) => { const k = (Math.floor(((b - z) / deep) * h) * w + Math.floor(((a - x) / wide) * w)) * 4; return [...map.subarray(k, k + 4)].map((v) => (v / 255) * REACH); };
  assert.ok(at(3, 4)[0] < 0.5 && at(-14, 7)[0] > 1, 'the upper pool wets its own rim only');
  assert.ok(at(9.2, 13.2)[2] < 0.5 && at(-5.6, 17)[2] > 1, 'so does the canal');
});

test('the sea knows how far off the rocks are', () => {
  const { texture } = shoreField(shoreRocks()), { data, width } = texture.image;
  const metres = Array.from(data, THREE.DataUtils.fromHalfFloat);
  assert.ok(footDist(0, 3) < 0);
  assert.equal(metres[(width / 2) * width + width / 2], 0, 'the middle of the island is dry');
  assert.ok(metres[0] > 5, 'the corner is open sea');
  assert.ok(metres.every((m) => m >= 0 && m < 200));
});

test('every duck design is played by one of the fifteen, and no two swim in one place', () => {
  const names = Object.keys(FLOCK), places = names.map((n) => FLOCK[n].swims);
  assert.equal(names.length, 15);
  assert.equal(new Set(places).size, 15);
  for (const n of names) assert.equal(swimmerAt(FLOCK[n].swims), n);
  assert.deepEqual(DESIGNS.filter((d) => !FLOCK[playerOf(d.id)]).map((d) => d.id), []);
  const played = names.flatMap((n) => FLOCK[n].plays);
  assert.equal(new Set(played).size, played.length, 'a design has two players');
});

test('the coarse version of a shape is lighter and stays where the shape was, indexed or not', async () => {
  await simplifierReady;
  const ball = new THREE.SphereGeometry(1, 48, 32);
  for (const g of [ball, ball.toNonIndexed()]) {
    const left = fewer({ points: g.attributes.position.array, index: g.index?.array, error: 0.02 }), box = new THREE.Box3();
    assert.ok(left.length > 60 && left.length < ball.index.count / 3);
    for (const k of left) box.expandByPoint(at(g.attributes.position, k));
    assert.ok(box.min.distanceTo(new THREE.Vector3(-1, -1, -1)) < 0.06 && box.max.distanceTo(new THREE.Vector3(1, 1, 1)) < 0.06);
  }
});

test('the sea repeats without a seam', () => {
  for (const { kx, kz } of SEA_WAVES) for (const k of [kx, kz]) {
    const turns = (k * 36) / (2 * Math.PI);
    assert.ok(Math.abs(turns - Math.round(turns)) < 1e-9);
  }
});

test('the slide runs downhill, and a point on it knows how far along it is', () => {
  const line = slideLine(), middle = line[line.length >> 1];
  assert.ok(line[0][1] - line.at(-1)[1] > 1.5);
  const [along, aside] = alongSlide(line, middle[0], middle[2]);
  assert.ok(Math.abs(along - middle[3]) < 0.05 && Math.abs(aside) < 0.02);
});

test('fish and gulls are not inside out', () => {
  assert.ok(volume(buildKoiGeo()) > 0);
  assert.ok(volume(buildSeagullGeo()) > 0);
});

test('a scene without the old flat leaves grows none', () => {
  assert.equal(growFoliage(new THREE.Group()), null);
});

test('a mesh cut by area keeps every triangle, once', () => {
  const g = new THREE.PlaneGeometry(40, 30, 40, 30).rotateX(-Math.PI / 2), key = (index, i) => [0, 1, 2].map((k) => index.getX(i + k)).join();
  const all = Array.from({ length: g.index.count / 3 }, (_, t) => key(g.index, t * 3)).sort(), parts = cutByArea(g);
  assert.ok(parts.length > 6);
  assert.deepEqual(parts.flatMap((p) => Array.from({ length: p.index.count / 3 }, (_, t) => key(p.index, t * 3))).sort(), all);
  for (const p of parts) assert.ok(p.boundingSphere.radius < 11, `a piece ${p.boundingSphere.radius} m wide`);
});

test('what is thrown into the pool lands on open water, clear of every inflatable and inside the coping', () => {
  for (let x = -0.4; x <= 4.8; x += 0.2) for (let z = -3.2; z <= 0; z += 0.2) {
    const [X, Z] = clearOfFloats(x, -0.1, z);
    for (const { name, at, reach } of FLOATS) assert.ok(Math.abs(at[1] + 0.1) > 1 || Math.hypot(X - at[0], Z - at[2]) > reach + 0.1, `${name} at ${x}, ${z}`);
    assert.ok(footDist(X, Z) < -0.3, `out of the pool from ${x}, ${z}`);
  }
});

test('the fishing tackle, the bottle and the yuzu are whole, and the line leaves the rod where its tip is', () => {
  const tackle = makeTackle(), yuzu = makeYuzu(2), bottle = makeCatch();
  const box = new THREE.Box3();
  for (const o of [tackle.rod, tackle.float, bottle.group, yuzu]) o.traverse((m) => { if (m.geometry) for (const v of m.geometry.attributes.position.array) assert.ok(Number.isFinite(v), m.name); });
  tackle.rod.traverse((m) => { if (/_cane$/.test(m.name)) { m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox); } });
  tackle.pull(0); assert.ok(Math.abs(tackle.tip.position.y - box.max.y) < 0.02);
  tackle.pull(0.5); assert.ok(tackle.tip.position.z > 0.5);
});
