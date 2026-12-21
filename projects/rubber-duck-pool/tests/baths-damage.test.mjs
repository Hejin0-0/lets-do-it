import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { basin, hall, main } from '../src/baths/plan.js';
import { vessel } from '../src/baths/masonry.js';

const pool = new Group();
vessel(pool, () => {}, hall, main);
pool.updateMatrixWorld(true);
function checkLining(ray, start, end, origin) {
  let bare = 0, intact = 0;
  const probe = new Raycaster(new Vector3(), new Vector3(...ray), 0, 0.18);
  for (let i = start; i <= end; i += 0.051) {
    for (let j = -0.37; j < 0.37; j += 0.087) {
      probe.ray.origin.set(...origin(i, j));
      const [hit] = probe.intersectObject(pool);
      assert.ok(hit, 'daylight through lining near ' + [i, j]);
      if (hit.distance > 0.115) {
        assert.ok(hit.distance < 0.14, 'missing substrate');
        bare++;
      }
      if (Math.abs(hit.distance - 0.1) < 0.001) intact++;
    }
  }
  assert.ok(bare > 8, 'no spalled ceramic edges, all samples flush');
  assert.ok(intact > bare * 3, 'most of the lining should still be there');
}

test('a broken strip in the sloping pool floor reveals recessed mortar', () => {
  checkLining([0,-1,0], -4.9, 3.6, (z,x) => [x, basin(z)+0.1, z]);
});

test('the deep end below the lifeguard platform has chipped tile with backing still in place', () => {
  checkLining([0,0,-1], -5.42,5.42, (x,y) => [x, -1.13+y, main.end+.1]);
});

test('the long walls keep a continuous substrate below the broken glaze', () => {
  for (const s of [-1, 1]) checkLining([s,0,0], -10.3,2.7, (z,y) => [s*(main.half-.1), -.61+y, z]);
});

test('loose chips rest on the slope and stay passive underfoot', async () => {
  const { litter } = await import('../src/baths/remains.js');
  const remains = new Group(), items = [];
  vessel(remains, () => {}, hall, main);
  litter(remains, item => items.push(item));
  remains.updateMatrixWorld(true);
  const fragments = items.filter(item => Math.abs(item.root.position.x) < 5 && Math.abs(item.root.position.z) < 3);
  assert.ok(fragments.length >= 2, 'the sloping bed is bare');
  for (const { root, kind } of fragments) {
    assert.equal(kind, 'scenery');
    const center = new Vector3();
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.getWorldPosition(center);
      const eye = new Vector3(center.x, basin(center.z) + .1, center.z);
      const [surface] = new Raycaster(eye, new Vector3(0,-1,0), 0,.15).intersectObject(pool);
      assert.ok(Math.abs(center.y - surface.point.y) < .007, 'levitating chip at ' + center.toArray());
    });
  }
});
