import test from 'node:test';
import assert from 'node:assert/strict';
import { move, floorAt } from '../src/afterhours/walk.js';

test('the shallow steps lead down to standing water and back to the deck', () => {
  let p = { x: 0, z: 13 };
  for (const direction of [-1, 1]) {
    for (let i = 0; i < 230; i++) {
      const q = move(p, 0, direction * 0.1);
      assert.ok(Math.abs(floorAt(p) - floorAt(q)) < 0.22);
      p = q;
    }
    assert.ok(direction < 0 ? floorAt(p) < -2.1 : floorAt(p) === 0);
  }
});

test('the lip stops a fall and the basin wall blocks climbing out through tile', () => {
  const walk = (p, dx) => {
    for (let i = 0; i < 100; i++) p = move(p, dx, 0);
    return p.x;
  };
  assert.ok(walk({ x: 8, z: -6 }, -0.1) >= 6);
  assert.ok(walk({ x: 0, z: -6 }, 0.1) < 6);
  assert.ok(walk({ x: 8, z: -6 }, 0.1) < 10);
});

test('the starting platforms and ladder rails have a solid footprint', () => {
  function approach(x, z, dx, dz) {
    let p = { x, z };
    for (let i = 0; i < 20; i++) p = move(p, dx, dz);
    return p;
  }
  assert.ok(approach(1.5, -13, 0, 0.09).z < -11.8);
  assert.ok(approach(7.6, 7.3, -0.09, 0).x > 6.4);
  assert.ok(approach(-4.6, -6.6, -0.09, 0).x > -5.75);
});
