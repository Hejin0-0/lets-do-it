// Three designs' habits (src/pool/habits.js), read off the duck layer's instance data as scene.js writes it for the
// renderer: what is drawn, not what the world's bodies do. Each check fails with its habit gone. The page draws every
// frame; where a check is about how a habit changes from one moment to the next, it draws every tick (1/120 s) too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A } from '@lid/diorama/parts.js';
import { createWorld } from '../src/pool/world.js';
import { buildScene, poseScene } from '../src/pool/scene.js';
import { instFloats, HAT_FLOATS } from '../src/pool/renderer.js';
import { headTransform } from '../src/pool/ducks.js';
import { daylight } from '../src/pool/daylight.js';
import { P } from '../src/pool/layout.js';
import { COOLER_SITES } from '../src/pool/cooler-sites.js';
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
const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const near = (a, b, e = 1e-3) => Math.abs(turn(a, b)) < e;
const lightWay = (hour) => { const L = daylight(hour).dir; return Math.atan2(-L[2], L[0]); };
/** How far below its body a duck is drawn. */
const dy = (W, d) => drawn(W).get(d)[7] - bodyM(W, d)[7];
const ON_A_TICK = 0.002;   // a habit's share never jumps: at most 2 mm a tick (24 cm/s) up or down
const TURN_A_TICK = (Math.PI / 2) / 120;   // and the cow turns no faster than a quarter turn a second
function world(colours) {
  const W = createWorld({ seed: 14, ducks: colours.length, arrivals: false });
  W.ducks.forEach((d, i) => { d.colour = colours[i]; d.hat = 0; });
  W.setCurrent(0);   // the ducks stay afloat where they are (no current takes them to the slide)
  W.step(240);
  return W;
}
/** On to the bottom of the citrus's next breath. */
const toBottom = (W) => { while (Math.abs((W.time % BREATH) - BREATH / 2) > 1 / 200) W.step(1); };

test('the cow faces the light that casts the shadows (the sun, the moon at night), however its body is turned', () => {
  const W = world([COW, 0]), cow = W.ducks[0], other = W.ducks[1];
  W.setDayRun(false);
  for (const hour of [8, 12, 15, 17.75, 23]) {
    W.setHour(hour); W.step(600);   // the hour moved on at once: drawn 5 s later, the cow has come round to the light
    const to = lightWay(hour);
    for (const a of [0, 1.1, 2.5, -2, 3.1]) {
      cow.body.q = yawQ(a, 0.15); other.body.q = yawQ(a, 0.15);
      const D = drawn(W), m = D.get(cow);
      assert.ok(near(heading(m), to), `${hour}h, body yaw ${a}: the cow's beak points ${heading(m).toFixed(3)}, the light ${to.toFixed(3)}`);
      for (const k of [3, 7, 11]) assert.ok(Math.abs(m[k] - bodyM(W, cow)[k]) < 1e-5, 'it turns where it is');
      assert.deepEqual(D.get(other), bodyM(W, other), 'a classic duck is drawn as its body is');
    }
  }
});

test('at dusk and at dawn, as the light that casts the shadows goes from the sun to the moon and back, the cow turns round to it at a duck\'s pace', () => {
  for (const [from, after] of [[17.99, 'moon'], [5.92, 'sun']]) {
    const W = world([COW, CITRUS]), [cow, citrus] = W.ducks;
    W.setHour(from); W.step(240);   // the clock runs: a little over 1/75 of an hour a second
    let was = heading(drawn(W).get(cow)), light = lightWay(W.day.hour), fastest = 0, swing = 0;
    for (let i = 0; i < 120 * 12; i++) {
      W.step(1);
      const h = heading(drawn(W).get(cow)), l = lightWay(W.day.hour);
      fastest = Math.max(fastest, Math.abs(turn(h, was))); swing = Math.max(swing, Math.abs(turn(l, light)));
      was = h; light = l;
    }
    assert.ok(swing > 2.5, `the light went over to the ${after} in this while (${swing.toFixed(2)} rad at once)`);
    assert.ok(fastest <= TURN_A_TICK, `the cow turned ${fastest.toFixed(4)} rad in a tick (at most ${TURN_A_TICK.toFixed(4)})`);
    assert.ok(near(was, light, 0.01), `and it faces the ${after} now (${was.toFixed(3)}, the light ${light.toFixed(3)})`);
    citrus.colour = COW;   // a duck given the design (the panel, a mix-up) is a cow at once, facing the light
    assert.ok(near(heading(drawn(W).get(citrus)), light, 0.01), 'a duck made a cow faces the light from the first');
  }
});

test('the cow faces the light down the slide too, where every other duck faces the way it slides', () => {
  const W = world([COW, 0]);
  W.setDayRun(false); W.setHour(15);
  const to = lightWay(15);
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
  const turnGlass = () => { assert.ok(W.turnGlass()); W.step(84); const half = up(); W.step(120); return half; };
  const half = turnGlass();
  assert.ok(Math.abs(half[0]) < 0.5 && half[1] > 0.99, `half over as the hourglass is half over (${half[0].toFixed(2)})`);
  assert.equal(W.glass.turns, 1);
  assert.ok(up()[0] < -0.99 && up()[1] > 0.99, 'upside down after one turn, the classic duck upright');
  W.step(120 * 10);
  assert.ok(up()[0] < -0.99, 'and it stays so while the sand runs');
  turnGlass();
  assert.ok(up()[0] > 0.99, 'upright again after the second');
  turnGlass();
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
  const ys = [], os = [];
  for (let i = 0; i < 2 * BREATH * 4; i++) { W.step(30); ys.push(dy(W, citrus)); os.push(dy(W, other)); }
  const lo = Math.min(...ys), hi = Math.max(...ys);
  assert.ok(lo < -0.95 * DEEP && hi > -0.05 * DEEP, `it goes ${lo.toFixed(3)} under and back to ${hi.toFixed(3)}`);
  for (let i = 0; i < BREATH * 4; i++) assert.ok(Math.abs(ys[i] - ys[i + BREATH * 4]) < 2e-3, 'a breath every BREATH seconds');
  assert.ok(os.every((v) => v === 0), 'the classic duck floats as its body does');
  W.hand.grab(citrus.body); W.step(120);
  assert.equal(dy(W, citrus), 0, 'held a second, it is drawn where the hand has it');
});

test('the citrus breathes only afloat: set on the stone, the lawn, a cooler or the ledge under 4 cm of water by the pool chair, or falling, it is drawn where its body is', () => {
  const cooler = COOLER_SITES[0].at, chair = P.SEATS[1];
  for (const [where, at] of [['the stone', [3.8, P.TER + 0.15, 2.0]], ['the lawn', [chair.at[0] + 0.3, P.LAWN + 0.3, chair.at[1] + 0.3]], ['a cooler', [cooler[0], cooler[1] + 0.6, cooler[2]]], ['the ledge', [-1.6, P.LU + 0.1, -2.2]]]) {
    const W = world([CITRUS]), citrus = W.ducks[0];
    toBottom(W); drawn(W);
    W.hand.grab(citrus.body);
    for (let i = 0; i < 120; i++) { W.hand.hold(citrus.body, at); W.step(1); drawn(W); }   // taken up and carried there; its breath goes out
    W.hand.throw(citrus.body, [0, 0, 0]);   // let go: it drops and lies there for two breaths, sunk into it never more than a hair
    for (let i = 0; i < 120 * 2 * BREATH; i++) {
      W.step(1);
      const v = dy(W, citrus);
      if (Math.abs(v) > 1e-3) assert.fail(`on ${where} (${citrus.state}, ${citrus.body.state}, in the water ${citrus.body.submerged.toFixed(5)} m³) it is drawn ${v.toFixed(4)} below its body`);
    }
    assert.ok(citrus.state === 'float' && citrus.body.state === 'free' && (where === 'the ledge' ? citrus.body.submerged > 0 : citrus.body.submerged === 0), `it lies free on ${where}, ${where === 'the ledge' ? 'the water round it' : 'out of the water'}`);
  }
  // held high over the pool and let go, it is drawn as it falls, and breathes again once it is afloat
  const W = world([CITRUS]), citrus = W.ducks[0], over = citrus.body.p.slice();
  W.hand.grab(citrus.body);
  for (let i = 0; i < 120; i++) { W.hand.hold(citrus.body, [over[0], over[1] + 0.6, over[2]]); W.step(1); drawn(W); }
  W.hand.throw(citrus.body, [0, 0, 0]);
  let falling = 0;
  for (W.step(1); citrus.body.submerged === 0; W.step(1)) { assert.equal(dy(W, citrus), 0, 'falling'); falling++; }
  assert.ok(falling > 20, `it fell for ${falling} ticks`);
  const ys = [];
  for (let i = 0; i < 120 * BREATH; i++) { W.step(1); ys.push(dy(W, citrus)); }
  assert.ok(Math.min(...ys) < -0.9 * DEEP, 'afloat, it breathes again');
});

test('the citrus\'s breath fades out and in as it is taken up, let go in the water, and goes down the slide: it never jumps', () => {
  const W = world([CITRUS]), citrus = W.ducks[0];
  toBottom(W);
  let was = dy(W, citrus), jump = 0;
  assert.ok(was < -0.99 * DEEP, 'at the bottom of a breath');
  const run = (ticks, each = () => {}) => { for (let i = 0; i < ticks; i++) { each(); W.step(1); const v = dy(W, citrus); jump = Math.max(jump, Math.abs(v - was)); was = v; } };
  W.hand.grab(citrus.body);   // taken up, as low in the water as it goes
  run(120);
  assert.ok(jump <= ON_A_TICK, `taken up, it rose ${(jump * 1000).toFixed(1)} mm in a tick (at most ${ON_A_TICK * 1000} mm)`);
  assert.equal(was, 0, 'held a second, it is drawn where the hand has it');
  W.hand.throw(citrus.body, [0, 0, 0]);   // let go where it was taken up
  run(240); while (Math.abs((W.time % BREATH) - BREATH / 2) > 1 / 200) run(1);
  assert.ok(was < -0.99 * DEEP, 'afloat again, it breathes again');
  W.floaters.grab(citrus.body); citrus.state = 'slide'; citrus.s = 0.5; citrus.vs = 0;   // onto the slide at the bottom of a breath
  run(1);
  assert.ok(citrus.state === 'slide' && was < -0.95 * DEEP, 'on the slide, its breath has not gone at once');
  run(120 * 12);   // down the slide, into the pool, afloat
  assert.ok(citrus.state === 'float', 'down the slide and afloat');
  assert.ok(jump <= ON_A_TICK, `its share moved ${(jump * 1000).toFixed(1)} mm in a tick (at most ${ON_A_TICK * 1000} mm)`);
});

test('a hat sits on the duck as it is drawn: on the snow globe it turns over with it, on the citrus it goes down with it and comes up with it, never at once', () => {
  const W = world([GLOBE, CITRUS]), [globe, citrus] = W.ducks;
  globe.hat = 2; citrus.hat = 3;   // the hats' instances go by hat: the globe's first, the citrus's second
  const hats = () => { poseScene(buf, parts, W); return [0, 1].map((i) => Array.from(buf.subarray(parts.hatBase + HAT_FLOATS * i, parts.hatBase + HAT_FLOATS * i + 12))); };
  const onHead = (hat, d) => { const m = drawn(W).get(d), h = headTransform(m); hat.forEach((v, k) => assert.ok(Math.abs(v - h[k]) < 1e-5, `the hat on ${d.id}'s head as drawn`)); };
  assert.ok(W.turnGlass()); W.step(84 + 120);
  globe.body.q = yawQ(0.7);
  let [g] = hats();
  onHead(g, globe);
  assert.ok(g[5] / Math.hypot(g[1], g[5], g[9]) < -0.99, 'the globe upside down: its hat on its head, upside down too');
  toBottom(W);
  const bodyHat = () => headTransform(bodyM(W, citrus))[7];
  let c = hats()[1];
  onHead(c, citrus);
  assert.ok(c[7] - bodyHat() < -0.99 * DEEP, 'the citrus at the bottom of a breath: its hat went down with it');
  W.hand.grab(citrus.body);
  let was = c[7] - bodyHat(), jump = 0;
  for (let i = 0; i < 120; i++) { W.step(1); c = hats()[1]; const v = c[7] - bodyHat(); jump = Math.max(jump, Math.abs(v - was)); was = v; }
  onHead(c, citrus);
  assert.ok(Math.abs(was) < 1e-5, 'held a second, the hat is where the hand has the duck');
  assert.ok(jump <= ON_A_TICK, `the hat came up ${(jump * 1000).toFixed(1)} mm in a tick at most (at most ${ON_A_TICK * 1000} mm)`);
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
