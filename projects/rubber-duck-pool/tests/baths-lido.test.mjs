import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { adjoining } from '../src/baths/wing.js';
import { footprints, freeSpace, lido, move, clinic, spa } from '../src/baths/plan.js';
import { sculpture } from './baths-fixture.mjs';

const things = [];
const sections = adjoining(actor => things.push(actor), sculpture());
const [, pool] = sections;
const complex = new Group();
complex.add(...sections);
complex.updateMatrixWorld(true);
const solids = footprints(things);

function view(x, y, z, direction, far) {
  return new Raycaster(new Vector3(x, y, z), new Vector3(...direction), 0, far).intersectObject(pool);
}

for (const end of [lido.start, lido.end]) {
  const dir = end === lido.end ? -1 : 1;
  test('a swimmer and a walker see the garden through the Lido gable at ' + end, () => {
    for (const x of [-8.97, -6.22, -3.47, 3.47, 6.22, 8.97]) {
      for (const y of [0.89, 1.61, 2.37]) {
        const [first] = view(x, y, end - dir * 2, [0, 0, dir], 2.5);
        assert.equal(first?.object.material.name, 'glass', 'opaque at ' + [x, y, end]);
      }
      const [ground] = view(x, 1, end + dir * 1.25, [0, -1, 0], 1.7);
      assert.equal(ground?.object.material.name, 'grass', 'no ground beyond ' + [x, end]);
    }
    const [pane] = view(2.07, 4.34, end - dir * 2, [0, 0, dir], 2.2);
    const sash = things.find(({ root }) => root.getObjectById(pane.object.id));
    const closed = pane.object.getWorldPosition(new Vector3());
    sash.animate(1);
    assert.ok(dir * (closed.z - pane.object.getWorldPosition(new Vector3()).z) > 0.35);
    sash.animate(0);
    assert.ok(closed.distanceTo(pane.object.getWorldPosition(new Vector3())) < 0.001);
  });
}

test('the deck stays clear from both doors to the pool steps and slide', () => {
  let p = { x: 0, z: -33 };
  const walk = [[0,-36], [8,-36], [8,-47.54], [8.67,-47.54], [8,-47.54], [8,-36], [-8,-36],
    [-8,-60], [8,-60], [0,-60], [0,-63]];
  for (const [x, z] of [...walk, ...walk.reverse()]) {
    p = move(p, x - p.x, z - p.z, solids);
    assert.ok(Math.hypot(x - p.x, z - p.z) < 0.001, 'blocked on deck at ' + JSON.stringify(p));
  }
});

test('the rack and seating on the window side occupy real floor space', () => {
  for (const z of [-39.8, -49.3, -56.2]) {
    const [hit] = view(-8.05, 0.45, z, [-1, 0, 0], 2.23);
    assert.ok(hit, 'empty at ' + z);
    assert.equal(freeSpace(hit.point.x - 0.05, z, 0.23, solids), false);
  }
});

test('the trees and the neighboring bath buildings reach the courtyard lawn', () => {
  for (const [wall, back] of [[lido.end, spa.start], [lido.start, clinic.end]]) {
    const middle = (wall + back) * 0.5, dir = Math.sign(back - wall);
    for (const side of [-1, 1]) {
      const ray = new Raycaster(new Vector3(side * 3.89, -0.244, middle), new Vector3(0,0,dir), 0, Math.abs(back - middle) + 0.18);
      assert.ok(ray.intersectObject(complex).length, 'unsealed foundation at ' + back);
      ray.ray.origin.set(side * 2.53, -0.244, middle - dir * 0.3);
      ray.far = 0.6;
      assert.ok(ray.intersectObject(pool).length, 'floating tree by ' + wall);
    }
  }
});
