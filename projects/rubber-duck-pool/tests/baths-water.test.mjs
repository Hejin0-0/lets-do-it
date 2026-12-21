import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { bath, playPool, main } from '../src/baths/plan.js';
import { toysInMotion } from '../src/baths/motion.js';
import { waves } from '../src/baths/water.js';

function peak(surface, x, z, radius = 0.16) {
  const { data, width, height } = surface.texture.image;
  const { half, end, start } = surface.bounds;
  let slope = 0, contact = 0;
  for (let j = 0; j < height; j++) {
    const dz = end + (j + 0.5) / height * (start - end) - z;
    if (Math.abs(dz) > radius) continue;
    for (let i = 0; i < width; i++) {
      const dx = (2 * (i + 0.5) / width - 1) * half - x;
      if (dx * dx + dz * dz > radius * radius) continue;
      const p = 4 * (j * width + i);
      slope = Math.max(slope, Math.hypot(data[p] - 128, data[p + 1] - 128) / 512);
      contact = Math.max(contact, data[p + 2] / 255);
    }
  }
  return { slope, contact };
}

function elapse(surface, time, hz = 60, bodies = []) {
  for (let i = 0; i < Math.round(time * hz); i++) surface.update(1 / hz, bodies);
}

test('a second splash keeps the first travelling and both settle', () => {
  const water = waves(playPool);
  water.disturb(-2, -42, 1);
  elapse(water, 0.2);
  water.disturb(2, -42, 1);
  elapse(water, 0.2);
  assert.ok(peak(water, -2.57, -42).slope > 0.007, 'the older wake disappeared');
  assert.ok(peak(water, 2.28, -42).slope > 0.012, 'the second wake is missing');
  assert.equal(peak(water, -3.6, -42).slope, 0);
  elapse(water, 6);
  assert.ok(peak(water, 0, -46, 16).slope < 0.003);
});

test('the same impact travels the same distance at 30 and 120 Hz in each basin', () => {
  for (const pool of [main, playPool, bath]) {
    function measure(hz) {
      const water = waves(pool);
      water.disturb(0, pool.end + 2, 1.2);
      elapse(water, 0.5, hz);
      return peak(water, 0, pool.end + 2.72).slope;
    }
    const slower = measure(30);
    assert.ok(slower > 0.007);
    assert.ok(Math.abs(slower - measure(120)) < 0.002);
  }
});

test('displaced water and contact shade follow a swimming toy and lifting removes the shade', () => {
  const water = waves(playPool);
  const root = new Group();
  const duck = { root, grip: 'duck', radius: 0.31, velocity: new Vector3(1.6, 0, 0), floating: true };
  root.position.set(0, playPool.level, -45);
  water.update(1 / 60, [duck]);
  assert.ok(peak(water, 0, -45).contact > 0.6);
  for (let i = 0; i < 30; i++) {
    root.position.addScaledVector(duck.velocity, 1 / 60);
    water.update(1 / 60, [duck]);
  }
  assert.equal(peak(water, 0, -45).contact, 0);
  assert.ok(peak(water, 0.8, -45).contact > 0.6);
  assert.ok(peak(water, 0.32, -45.3).slope > 0.004, 'no trailing wake');
  toysInMotion([duck], { play() {} }, water.disturb).take(duck);
  water.update(1 / 60, [duck]);
  assert.equal(peak(water, 0.8, -45).contact, 0);
});
