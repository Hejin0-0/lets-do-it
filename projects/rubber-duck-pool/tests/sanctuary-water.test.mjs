import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createWaterSplash, splashSize } from '../src/sanctuary/water-splash.js';
import { makeWay } from '../src/sanctuary/floats.js';

const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('a heavy landing throws up a wall of water, a jet and one drop that falls back; a light one only drops', () => {
  const plops = [], water = createWaterSplash(new THREE.Scene(), { rand: seeded(), onPlop: (...at) => plops.push(at) });
  assert.ok(splashSize(0.5) < splashSize(2.6) && splashSize(99) <= 1.6);
  water.splash(1, -0.14, 2, 0.9);
  assert.equal(water.live.crowns, 0);
  assert.ok(water.live.drops > 0 && water.live.rings === 1);
  for (let i = 0; i < 240; i++) water.update(1 / 60);
  assert.deepEqual([water.live, plops.length], [{ crowns: 0, rings: 0, drops: 0 }, 0]);
  water.splash(1, -0.14, 2, 2.6);
  assert.equal(water.live.crowns, 1);
  for (let i = 0; i < 300; i++) water.update(1 / 60);
  assert.equal(plops.length, 1);
  assert.equal(plops[0][1], -0.14);
  assert.deepEqual(water.live, { crowns: 0, rings: 0, drops: 0 });
});

test('a floating lantern makes way for a duck and drifts back to its place', () => {
  for (const speed of [0.35, 1.4]) {
  const lantern = { userData: { float: { at: [5, 0, -2] } } }, duck = { obj: { position: { x: 3.8, y: 0, z: -1.95 } } };
  let nearest = Infinity, furthest = 0;
  for (let i = 0; i < 480; i++) {
    duck.obj.position.x += speed / 60;
    const { x, z } = makeWay(lantern, [duck], 1 / 60);
    nearest = Math.min(nearest, Math.hypot(5 + x - duck.obj.position.x, z - 2 - duck.obj.position.z));
    furthest = Math.max(furthest, Math.hypot(x, z));
  }
  assert.ok(nearest > 0.39, `the duck came within ${nearest} m`);
  assert.ok(furthest > 0.1 && furthest < 3);
  for (let i = 0; i < 1200; i++) makeWay(lantern, [], 1 / 60);
  assert.ok(Math.hypot(lantern.userData.pushed.x, lantern.userData.pushed.z) < 0.01);
  }
});
