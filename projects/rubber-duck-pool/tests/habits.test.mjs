// Three designs' habits (src/pool/habits.js), read off the duck layer's instance data as scene.js writes it for the
// renderer: what is drawn, not what the world's bodies do. Each check fails with its habit gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A } from '@lid/diorama/parts.js';
import { createWorld } from '../src/pool/world.js';
import { buildScene, poseScene } from '../src/pool/scene.js';
import { instFloats } from '../src/pool/renderer.js';
import { daylight } from '../src/pool/daylight.js';
import { COW, GLOBE, CITRUS, BREATH, DEEP } from '../src/pool/habits.js';

const { mesh, parts } = buildScene();
const buf = new Float32Array(instFloats(mesh));
/** The 12 floats drawn for each duck (poseScene orders them by design). */
function drawn(W) {
  poseScene(buf, parts, W);
  const order = W.ducks.slice().sort((a, b) => a.colour - b.colour);
  return new Map(order.map((d, i) => [d, Array.from(buf.subarray(parts.duckBase + 16 * i, parts.duckBase + 16 * i + 12))]));
}
const bodyM = (W, d) => Array.from(new Float32Array(A.q(d.body.q, W.floaters.origin(d.body, [0, 0, 0]), 1)));
const yawQ = (a, tilt = 0) => { const y = [0, Math.sin(a / 2), 0, Math.cos(a / 2)], t = [Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)];
  return [y[3] * t[0] + y[0] * t[3] + y[1] * t[2] - y[2] * t[1], y[3] * t[1] - y[0] * t[2] + y[1] * t[3] + y[2] * t[0], y[3] * t[2] + y[0] * t[1] - y[1] * t[0] + y[2] * t[3], y[3] * t[3] - y[0] * t[0] - y[1] * t[1] - y[2] * t[2]]; };
const heading = (m) => Math.atan2(-m[8], m[0]);   // where the model's +x (its beak) points, about the upright
const near = (a, b, e = 1e-3) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < e;
function world(colours) {
  const W = createWorld({ seed: 14, ducks: colours.length, arrivals: false });
  W.ducks.forEach((d, i) => { d.colour = colours[i]; d.hat = 0; });
  W.setCurrent(0);   // the ducks stay afloat where they are (no current takes them to the slide)
  W.step(240);
  return W;
}

test('the cow faces the light that casts the shadows (the sun, the moon at night), however its body is turned', () => {
  const W = world([COW, 0]), cow = W.ducks[0], other = W.ducks[1];
  W.setDayRun(false);
  for (const hour of [8, 12, 15, 17.75, 23]) {
    W.setHour(hour);
    const L = daylight(hour).dir, to = Math.atan2(-L[2], L[0]);
    for (const a of [0, 1.1, 2.5, -2, 3.1]) {
      cow.body.q = yawQ(a, 0.15); other.body.q = yawQ(a, 0.15);
      const D = drawn(W), m = D.get(cow);
      assert.ok(near(heading(m), to), `${hour}h, body yaw ${a}: the cow's beak points ${heading(m).toFixed(3)}, the light ${to.toFixed(3)}`);
      for (const k of [3, 7, 11]) assert.ok(Math.abs(m[k] - bodyM(W, cow)[k]) < 1e-5, 'it turns where it is');
      assert.deepEqual(D.get(other), bodyM(W, other), 'a classic duck is drawn as its body is');
    }
  }
});

test('the cow faces the light down the slide too, where every other duck faces the way it slides', () => {
  const W = world([COW, 0]);
  W.setDayRun(false); W.setHour(15);
  const L = daylight(15).dir, to = Math.atan2(-L[2], L[0]);
  for (const d of W.ducks) { W.floaters.grab(d.body); d.state = 'slide'; d.s = 0.5; d.vs = 0; }
  W.step(30);
  const D = drawn(W);
  assert.ok(near(heading(D.get(W.ducks[0])), to), 'the cow on the slide');
  assert.ok(!near(heading(D.get(W.ducks[1])), to, 0.2), 'the classic on the slide faces down it');
});

test('the snow globe is upside down after every other turn of the hourglass, and turns over as it turns', () => {
  const W = world([GLOBE, 0]), globe = W.ducks[0], other = W.ducks[1];
  const up = () => { for (const d of W.ducks) d.body.q = yawQ(0.7); const D = drawn(W); return [D.get(globe)[5], D.get(other)[5]]; };
  assert.equal(W.glass.turns, 0);
  assert.ok(up()[0] > 0.99, 'upright before the hourglass has turned');
  const turn = () => { assert.ok(W.turnGlass()); W.step(84); const half = up(); W.step(120); return half; };
  const half = turn();
  assert.ok(Math.abs(half[0]) < 0.5 && half[1] > 0.99, `half over as the hourglass is half over (${half[0].toFixed(2)})`);
  assert.equal(W.glass.turns, 1);
  assert.ok(up()[0] < -0.99 && up()[1] > 0.99, 'upside down after one turn, the classic duck upright');
  W.step(120 * 10);
  assert.ok(up()[0] < -0.99, 'and it stays so while the sand runs');
  turn();
  assert.ok(up()[0] > 0.99, 'upright again after the second');
  turn();
  assert.ok(up()[0] < -0.99, 'upside down after the third');
  // its middle stays where the body's is: turned over, it is no higher or lower in the water
  const m = drawn(W).get(globe), b = bodyM(W, globe), mid = (x) => A.apply(x, [0, 0.0875, 0]);
  mid(m).forEach((v, k) => assert.ok(Math.abs(v - mid(b)[k]) < 1e-5));
});

test('the hourglass turning by itself turns the snow globe over too', () => {
  const W = world([GLOBE]);
  W.step(120 * 50);   // the sand (a third run down at the start) runs out at about 39 s, and 4 s later it turns over
  assert.equal(W.glass.turns, 1);
  W.ducks[0].body.q = yawQ(0);
  assert.ok(drawn(W).get(W.ducks[0])[5] < -0.99);
});

test('the citrus sinks to its chin and comes up again every BREATH seconds, out of time with the water; held, it does not', () => {
  const W = world([CITRUS, 0]), citrus = W.ducks[0], other = W.ducks[1];
  const dy = (d) => { const D = drawn(W); return D.get(d)[7] - bodyM(W, d)[7]; };
  const ys = [], os = [];
  for (let i = 0; i < 2 * BREATH * 4; i++) { W.step(30); ys.push(dy(citrus)); os.push(dy(other)); }
  const lo = Math.min(...ys), hi = Math.max(...ys);
  assert.ok(lo < -0.95 * DEEP && hi > -0.05 * DEEP, `it goes ${lo.toFixed(3)} under and back to ${hi.toFixed(3)}`);
  for (let i = 0; i < BREATH * 4; i++) assert.ok(Math.abs(ys[i] - ys[i + BREATH * 4]) < 2e-3, 'a breath every BREATH seconds');
  assert.ok(os.every((v) => v === 0), 'the classic duck floats as its body does');
  W.hand.grab(citrus.body); W.step(30);
  assert.equal(dy(citrus), 0, 'held, it is drawn where the hand has it');
});

test('a pool without the three is drawn as its bodies are, and drawing never moves the world', () => {
  const W = createWorld({ seed: 14, ducks: 12, arrivals: false }), V = createWorld({ seed: 14, ducks: 12, arrivals: false });
  for (const X of [W, V]) X.ducks.forEach((d, i) => { d.colour = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12][i]; });   // every classic but the cow, and the teapot
  for (let i = 0; i < 40; i++) {
    W.step(60); V.step(60);
    for (const [d, m] of drawn(W)) assert.deepEqual(m, bodyM(W, d));
  }
  W.ducks.forEach((d, i) => assert.deepEqual(d.body.p, V.ducks[i].body.p));
  // and with them, drawing them each frame leaves the world as it would be undrawn
  const H = world([COW, GLOBE, CITRUS]), U = world([COW, GLOBE, CITRUS]);
  for (let i = 0; i < 200; i++) { H.step(12); U.step(12); drawn(H); }
  H.ducks.forEach((d, i) => assert.deepEqual(d.body.p, U.ducks[i].body.p));
  assert.equal(H.rand(), U.rand());
});
