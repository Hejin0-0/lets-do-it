import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/pool/world.js';
import { poseScene } from '../src/pool/scene.js';
import { DUCK_SHAPE } from '../src/pool/duck-shape.js';
import { P } from '../src/pool/layout.js';
import { duckAt } from './pool-kit.mjs';

const TICK = 1 / 120, FIFTH = 0.167 / 5, HAT_BASE = 4000;
const buf = new Float32Array(2 * HAT_BASE);

/** How far the two ducks of `W` stand in one another as they are drawn. */
function inside(W) {
  poseScene(buf, { duckBase: 0, hatBase: HAT_BASE }, W);
  const [A, B] = [0, 16].map((o) => DUCK_SHAPE.spheres.map(([x, y, z, r]) => [...[0, 4, 8].map((k) => buf[o + k] * x + buf[o + k + 1] * y + buf[o + k + 2] * z + buf[o + k + 3]), r]));
  return Math.max(...A.flatMap((a) => B.map((b) => a[3] + b[3] - Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))));
}

test('a thrown duck is never drawn more than a fifth inside the one it lands on for longer than 0.15 s', () => {
  const worst = { long: 0 };
  for (let k = 0; k < 60; k++) {
    const R = P.rng(900 + k), W = createWorld({ seed: 100 + k, ducks: 0, arrivals: false }), at = [P.ROUND[0] + R() * 0.3, P.ROUND[1] + R() * 0.3];
    const a = duckAt(W, [at[0], W.water.surface(...at) + 0.03, at[1]]); W.step(120);
    const b = duckAt(W, [at[0] + 2, a.body.p[1] + 1, at[1]]); W.hand.grab(b.body);
    const T = 0.3 + 0.5 * R(), way = R() * Math.PI * 2, fast = 1.2 + 2.2 * R(), v = [Math.cos(way) * fast, 0, Math.sin(way) * fast];
    W.hand.hold(b.body, [a.body.p[0] - v[0] * T, a.body.p[1] + 0.5 * R(), a.body.p[2] - v[2] * T]);
    v[1] = (a.body.p[1] + 0.05 - b.body.p[1]) / T + 0.5 * P.G * T; W.hand.throw(b.body, v);
    for (let t = 0, run = 0; t < 240; t++) { W.step(1); run = inside(W) > FIFTH ? run + TICK : 0; if (run > worst.long) Object.assign(worst, { long: run, k }); }
  }
  assert.ok(worst.long <= 0.15, `throw ${worst.k}: ${worst.long.toFixed(2)} s`);
});

test('a duck put on the slide by hand goes in where there is room, and riders keep a duck\'s length apart', () => {
  for (const gap of [-0.12, 0, 0.1, 0.35, 0.5]) {
    const W = createWorld({ seed: 9, ducks: 0, arrivals: false }), a = duckAt(W, [P.MOUTH[0], P.LU, P.MOUTH[1]]);
    W.floaters.grab(a.body); Object.assign(a, { state: 'slide', s: 0.8, vs: 0.9 }); W.step(1);
    const q = P.slide.at(a.s + gap), b = duckAt(W, [q[0], q[1] + 0.05, q[2]]);
    W.hand.grab(b.body); W.hand.hold(b.body, [q[0], q[1] + 0.05, q[2]]); W.hand.throw(b.body, [0, 0, 0]);
    assert.equal(b.state, 'slide');
    for (let t = 0; t < 1200 && a.state === 'slide' && b.state === 'slide'; t++) { assert.ok(Math.abs(a.s - b.s) > 0.2, `put ${gap} ahead: ${Math.abs(a.s - b.s).toFixed(3)} apart`); W.step(1); }
    W.step(600); assert.deepEqual([a.state, b.state], ['float', 'float'], 'both come down');
  }
});
