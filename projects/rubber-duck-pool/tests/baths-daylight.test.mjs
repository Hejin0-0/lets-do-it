import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { drained } from '../src/baths/building.js';
import { hall, main } from '../src/baths/plan.js';
import { sunlight } from '../src/baths/transport.js';

test('low sun reaches the wet deep-end wall but leaves the high opposite wall in shade', () => {
  const room = new Group();
  drained(room, item => item.animate?.(Number(item.open ?? false)));
  room.updateMatrixWorld(true);
  const opaque = [];
  room.traverse(node => {
    if (node.isMesh && !['glass', 'tag', 'print', 'grass'].includes(node.material.name)) opaque.push(node);
  });
  function inSun(x, y, z) {
    const ray = new Raycaster(new Vector3(x, y, z), sunlight, 0, 32);
    return ray.intersectObjects(opaque, false).length === 0;
  }
  let lit = 0, shaded = 0;
  for (let x = -5.7; x < 5.7; x += 0.45) {
    for (let y = -2.1; y < -0.2; y += 0.33) {
      if (inSun(x, y, main.end + 0.06)) lit++;
      else shaded++;
    }
  }
  assert.ok(lit > 10 && shaded > 10, 'expected both sun and shade, got ' + lit + ' lit and ' + shaded + ' shaded samples');
  for (const z of [-3.1, 6.36]) {
    for (const y of [2.6, 3, 3.4]) {
      assert.ok(!inSun(hall.half - 0.4, y, z), 'direct sun on the indirect light study at ' + [y, z]);
    }
  }
});
