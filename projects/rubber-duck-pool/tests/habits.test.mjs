// Three designs' habits (src/pool/habits.js), read off the duck layer's instance data as scene.js writes it for the
// renderer: what is drawn, not what the world's bodies do. Each check fails with its habit gone. The page draws every
// frame; where a check is about how a habit changes from one moment to the next, it draws every tick (1/120 s) too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A } from '@lid/diorama/parts.js';
import { createWorld } from '../src/pool/world.js';
import { buildScene, poseScene } from '../src/pool/scene.js';
import { instFloats, HAT_FLOATS } from '../src/pool/renderer.js';
import { headTransform } from '../src/pool/hats.js';
import { daylight } from '../src/pool/daylight.js';
import { P } from '../src/pool/layout.js';
import { COOLER_SITES } from '../src/pool/cooler-sites.js';
import { STARLIGHT, BOTTLE, YUZU, BREATH, DEEP, given } from '../src/pool/habits.js';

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
/** The hour between a and b at which the light that casts the shadows goes over from the sun to the moon, or back. */
const over = (a, b) => { for (let h = a; h < b; h += 0.01) if (Math.abs(turn(lightWay(h + 0.01), lightWay(h))) > 0.2) return h; };
const ON_A_TICK = 0.002;   // a habit's share never jumps: at most 2 mm a tick (24 cm/s) up or down
const TURN_A_TICK = (Math.PI / 2) / 120;   // and the starlight turns no faster than a quarter turn a second
/** A pool with these designs, afloat where they are; their bounce (give) is left out unless asked for: a habit is measured by itself. */
function world(colours, bounce = false) {
  const W = createWorld({ seed: 14, ducks: colours.length, arrivals: false });
  W.ducks.forEach((d, i) => { d.colour = colours[i]; d.hat = 0; if (!bounce) Object.defineProperty(d, 'give', { get: () => ({ x: 0, v: 0, was: [0, 0, 0] }), set() {} }); });
  W.setCurrent(0);   // the ducks stay afloat where they are (no current takes them to the slide)
  W.step(240);
  return W;
}
/** On to the bottom of the yuzu's next breath. */
const toBottom = (W) => { while (Math.abs((W.time % BREATH) - BREATH / 2) > 1 / 200) W.step(1); };

test('the starlight faces the light that casts the shadows (the sun, the moon at night), however its body is turned', () => {
  const W = world([STARLIGHT, 0]), star = W.ducks[0], other = W.ducks[1];
  W.setDayRun(false);
  for (const hour of [8, 12, 15, 17.75, 23]) {
    W.setHour(hour); W.step(600);   // the hour moved on at once: drawn 5 s later, the starlight has come round to the light
    const to = lightWay(hour);
    for (const a of [0, 1.1, 2.5, -2, 3.1]) {
      star.body.q = yawQ(a, 0.15); other.body.q = yawQ(a, 0.15);
      const D = drawn(W), m = D.get(star);
      assert.ok(near(heading(m), to), `${hour}h, body yaw ${a}: the starlight's beak points ${heading(m).toFixed(3)}, the light ${to.toFixed(3)}`);
      for (const k of [3, 7, 11]) assert.ok(Math.abs(m[k] - bodyM(W, star)[k]) < 1e-5, 'it turns where it is');
      assert.deepEqual(D.get(other), bodyM(W, other), 'a classic duck is drawn as its body is');
    }
  }
});

test('at dusk and at dawn, as the light that casts the shadows goes from the sun to the moon and back, the starlight turns round to it at a duck\'s pace', () => {
  for (const [from, after] of [[over(17, 21) - 0.04, 'moon'], [over(4, 8) - 0.04, 'sun']]) {
    const W = world([STARLIGHT, YUZU]), [star, yuzu] = W.ducks;
    W.setHour(from); W.step(240);   // the clock runs: a little over 1/75 of an hour a second
    let was = heading(drawn(W).get(star)), light = lightWay(W.day.hour), fastest = 0, swing = 0;
    for (let i = 0; i < 120 * 12; i++) {
      W.step(1);
      const h = heading(drawn(W).get(star)), l = lightWay(W.day.hour);
      fastest = Math.max(fastest, Math.abs(turn(h, was))); swing = Math.max(swing, Math.abs(turn(l, light)));
      was = h; light = l;
    }
    assert.ok(swing > 0.25, `the light went over to the ${after} in this while (${swing.toFixed(2)} rad at once)`);
    assert.ok(fastest <= TURN_A_TICK, `the starlight turned ${fastest.toFixed(4)} rad in a tick (at most ${TURN_A_TICK.toFixed(4)})`);
    assert.ok(near(was, light, 0.01), `and it faces the ${after} now (${was.toFixed(3)}, the light ${light.toFixed(3)})`);
    yuzu.colour = STARLIGHT;   // a duck given the design (the panel, a mix-up) is a starlight at once, facing the light
    assert.ok(near(heading(drawn(W).get(yuzu)), light, 0.01), 'a duck made a starlight faces the light from the first');
  }
});

test('the starlight faces the light down the slide too, where every other duck faces the way it slides', () => {
  const W = world([STARLIGHT, 0]);
  W.setDayRun(false); W.setHour(15);
  const to = lightWay(15);
  for (const d of W.ducks) { W.floaters.grab(d.body); d.state = 'slide'; d.s = 0.5; d.vs = 0; }
  W.step(30);
  const D = drawn(W);
  assert.ok(near(heading(D.get(W.ducks[0])), to), 'the starlight on the slide');
  assert.ok(!near(heading(D.get(W.ducks[1])), to, 0.2), 'the classic on the slide faces down it');
});

test('the bottle is upside down after every other turn of the hourglass, and turns over as it turns', () => {
  const W = world([BOTTLE, 0]), bottle = W.ducks[0], other = W.ducks[1];
  const up = () => { for (const d of W.ducks) d.body.q = yawQ(0.7); const D = drawn(W); return [D.get(bottle)[5], D.get(other)[5]]; };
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
  const m = drawn(W).get(bottle), b = bodyM(W, bottle), mid = (x) => A.apply(x, [0, 0.0875, 0]);
  mid(m).forEach((v, k) => assert.ok(Math.abs(v - mid(b)[k]) < 1e-5));
});

test('the hourglass turning by itself turns the bottle over too', () => {
  const W = world([BOTTLE]);
  W.step(120 * 50);   // the sand (a third run down at the start) runs out at about 39 s, and 4 s later it turns over
  assert.equal(W.glass.turns, 1);
  W.ducks[0].body.q = yawQ(0);
  assert.ok(drawn(W).get(W.ducks[0])[5] < -0.99);
});

test('the yuzu sinks to its chin and comes up again every BREATH seconds, out of time with the water; held, it does not', () => {
  const W = world([YUZU, 0]), yuzu = W.ducks[0], other = W.ducks[1];
  const ys = [], os = [];
  for (let i = 0; i < 2 * BREATH * 4; i++) { W.step(30); ys.push(dy(W, yuzu)); os.push(dy(W, other)); }
  const lo = Math.min(...ys), hi = Math.max(...ys);
  assert.ok(lo < -0.95 * DEEP && hi > -0.05 * DEEP, `it goes ${lo.toFixed(3)} under and back to ${hi.toFixed(3)}`);
  for (let i = 0; i < BREATH * 4; i++) assert.ok(Math.abs(ys[i] - ys[i + BREATH * 4]) < 2e-3, 'a breath every BREATH seconds');
  assert.ok(os.every((v) => v === 0), 'the classic duck floats as its body does');
  W.hand.grab(yuzu.body); W.step(120);
  assert.equal(dy(W, yuzu), 0, 'held a second, it is drawn where the hand has it');
});

test('the yuzu breathes only afloat: set on the stone, the lawn or a cooler, or falling, it is drawn where its body is', () => {
  const cooler = COOLER_SITES[0].at, chair = P.SEATS[1];
  for (const [where, at] of [['the stone', [3.8, P.TER + 0.15, 2.0]], ['the lawn', [chair.at[0] + 0.3, P.LAWN + 0.3, chair.at[1] + 0.3]], ['a cooler', [cooler[0], cooler[1] + 0.6, cooler[2]]]]) {
    const W = world([YUZU]), yuzu = W.ducks[0];
    toBottom(W); drawn(W);
    W.hand.grab(yuzu.body);
    for (let i = 0; i < 120; i++) { W.hand.hold(yuzu.body, at); W.step(1); drawn(W); }   // taken up and carried there; its breath goes out
    W.hand.throw(yuzu.body, [0, 0, 0]);   // let go: it drops and lies there for two breaths, sunk into it never more than a hair
    for (let i = 0; i < 120 * 2 * BREATH; i++) {
      W.step(1);
      const v = dy(W, yuzu);
      if (Math.abs(v) > 1e-3) assert.fail(`on ${where} (${yuzu.state}, ${yuzu.body.state}, in the water ${yuzu.body.submerged.toFixed(5)} m³) it is drawn ${v.toFixed(4)} below its body`);
    }
    assert.ok(yuzu.state === 'float' && yuzu.body.state === 'free' && yuzu.body.submerged === 0, `it lies free on ${where}, out of the water`);
  }
  // held high over the pool and let go, it is drawn as it falls, and breathes again once it is afloat
  const W = world([YUZU]), yuzu = W.ducks[0], over = yuzu.body.p.slice();
  W.hand.grab(yuzu.body);
  for (let i = 0; i < 120; i++) { W.hand.hold(yuzu.body, [over[0], over[1] + 0.6, over[2]]); W.step(1); drawn(W); }
  W.hand.throw(yuzu.body, [0, 0, 0]);
  let falling = 0;
  for (W.step(1); yuzu.body.submerged === 0; W.step(1)) { assert.equal(dy(W, yuzu), 0, 'falling'); falling++; }
  assert.ok(falling > 20, `it fell for ${falling} ticks`);
  const ys = [];
  for (let i = 0; i < 120 * BREATH; i++) { W.step(1); ys.push(dy(W, yuzu)); }
  assert.ok(Math.min(...ys) < -0.9 * DEEP, 'afloat, it breathes again');
});

test('the yuzu\'s breath fades out and in as it is taken up, let go in the water, and goes down the slide: it never jumps', () => {
  const W = world([YUZU]), yuzu = W.ducks[0];
  toBottom(W);
  let was = dy(W, yuzu), jump = 0;
  assert.ok(was < -0.99 * DEEP, 'at the bottom of a breath');
  const run = (ticks, each = () => {}) => { for (let i = 0; i < ticks; i++) { each(); W.step(1); const v = dy(W, yuzu); jump = Math.max(jump, Math.abs(v - was)); was = v; } };
  W.hand.grab(yuzu.body);   // taken up, as low in the water as it goes
  run(120);
  assert.ok(jump <= ON_A_TICK, `taken up, it rose ${(jump * 1000).toFixed(1)} mm in a tick (at most ${ON_A_TICK * 1000} mm)`);
  assert.equal(was, 0, 'held a second, it is drawn where the hand has it');
  W.hand.throw(yuzu.body, [0, 0, 0]);   // let go where it was taken up
  run(240); while (Math.abs((W.time % BREATH) - BREATH / 2) > 1 / 200) run(1);
  assert.ok(was < -0.99 * DEEP, 'afloat again, it breathes again');
  W.floaters.grab(yuzu.body); yuzu.state = 'slide'; yuzu.s = 0.5; yuzu.vs = 0;   // onto the slide at the bottom of a breath
  run(1);
  assert.ok(yuzu.state === 'slide' && was < -0.95 * DEEP, 'on the slide, its breath has not gone at once');
  run(120 * 12);   // down the slide, into the pool, afloat
  assert.ok(yuzu.state === 'float', 'down the slide and afloat');
  assert.ok(jump <= ON_A_TICK, `its share moved ${(jump * 1000).toFixed(1)} mm in a tick (at most ${ON_A_TICK * 1000} mm)`);
});

test('a hat sits on the duck as it is drawn: on the bottle it turns over with it, on the yuzu it goes down with it and comes up with it, never at once', () => {
  const W = world([BOTTLE, YUZU]), [bottle, yuzu] = W.ducks;
  bottle.hat = 2; yuzu.hat = 3;   // the hats' instances go by hat: the bottle's first, the yuzu's second
  const hats = () => { poseScene(buf, parts, W); return [0, 1].map((i) => Array.from(buf.subarray(parts.hatBase + HAT_FLOATS * i, parts.hatBase + HAT_FLOATS * i + 12))); };
  const onHead = (hat, d) => { const m = drawn(W).get(d), h = headTransform(m, d.colour); hat.forEach((v, k) => assert.ok(Math.abs(v - h[k]) < 1e-5, `the hat on ${d.id}'s head as drawn`)); };
  assert.ok(W.turnGlass()); W.step(84 + 120);
  bottle.body.q = yawQ(0.7);
  let [g] = hats();
  onHead(g, bottle);
  assert.ok(g[5] / Math.hypot(g[1], g[5], g[9]) < -0.99, 'the bottle upside down: its hat on its head, upside down too');
  toBottom(W);
  const bodyHat = () => headTransform(bodyM(W, yuzu), yuzu.colour)[7];
  let c = hats()[1];
  onHead(c, yuzu);
  assert.ok(c[7] - bodyHat() < -0.99 * DEEP, 'the yuzu at the bottom of a breath: its hat went down with it');
  W.hand.grab(yuzu.body);
  let was = c[7] - bodyHat(), jump = 0;
  for (let i = 0; i < 120; i++) { W.step(1); c = hats()[1]; const v = c[7] - bodyHat(); jump = Math.max(jump, Math.abs(v - was)); was = v; }
  onHead(c, yuzu);
  assert.ok(Math.abs(was) < 1e-5, 'held a second, the hat is where the hand has the duck');
  assert.ok(jump <= ON_A_TICK, `the hat came up ${(jump * 1000).toFixed(1)} mm in a tick at most (at most ${ON_A_TICK * 1000} mm)`);
});

test('a duck gives when it is tapped and when it lands, springs back, keeps its size and is at rest afloat', () => {
  const W = world([1, 5], true), [glass, rubber] = W.ducks; W.step(240);
  assert.deepEqual([glass.give.x, rubber.give.x], [0, 0], 'at rest afloat');
  const least = (n) => { let lo = 0; for (let i = 0; i < n; i++) { W.step(1); lo = Math.min(lo, rubber.give.x); } return lo; };
  W.hand.tap(rubber.body);
  const tap = least(20);
  assert.ok(tap < -0.04 && tap >= -0.2, `a tap squeezes it (${tap})`);
  least(240); W.hand.grab(rubber.body); W.hand.hold(rubber.body, [rubber.body.p[0], 2.6, rubber.body.p[2]]); W.step(240);
  assert.ok(Math.abs(rubber.give.x + 0.06) < 0.005, 'in a hand it stays a little squeezed');
  W.hand.throw(rubber.body, [0, 0, 0]);
  assert.ok(least(200) < -0.08, 'and more by a fall');
  const vol = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
  const flat = given({ colour: 5, give: { x: -0.15 } }, A.t(0, 0, 0)), hard = given({ colour: 1, give: { x: -0.15 } }, A.t(0, 0, 0));
  assert.ok(Math.abs(vol(flat) - 1) < 1e-9 && flat[5] < hard[5] && hard[5] < 1, 'as much wider as it is shorter; tiles give less than rubber');
});

test('a duck on the slide is drawn nose down and leaning into the bend, its body upright, and comes level off it', () => {
  const W = world([0]), d = W.ducks[0];
  W.floaters.grab(d.body); d.state = 'slide'; d.s = 0.05; d.vs = 0.5;
  let down = 0, over = 0;
  for (let i = 0; i < 1200 && d.state === 'slide'; i++) {
    W.step(); if (d.state !== 'slide') break;
    down = Math.min(down, d.lean.up); over = Math.max(over, Math.abs(d.lean.roll));
    assert.ok(Math.abs(d.body.q[0]) + Math.abs(d.body.q[2]) < 1e-9);
  }
  assert.ok(down < -0.1 && over > 0.03, `${down} ${over}`);
  const m = drawn(W).get(d); assert.ok(m[5] < 0.999, 'still leaning as it leaves');
  W.step(120); assert.equal(d.lean, null);
});

test('a pool without the three is drawn as its bodies are, and drawing never moves the world', () => {
  const W = createWorld({ seed: 14, ducks: 12, arrivals: false }), V = createWorld({ seed: 14, ducks: 12, arrivals: false });
  for (const X of [W, V]) X.ducks.forEach((d, i) => { d.colour = [0, 1, 3, 4, 5, 7, 8, 9, 10, 11, 12, 14][i]; });   // every classic but the starlight, and the teapot
  for (let i = 0; i < 40; i++) {
    W.step(60); V.step(60);
    for (const [d, m] of drawn(W)) if (!d.lean) assert.deepEqual(m, Array.from(new Float32Array(given(d, A.q(d.body.q, W.floaters.origin(d.body, [0, 0, 0]), 1)))));
  }
  W.ducks.forEach((d, i) => assert.deepEqual(d.body.p, V.ducks[i].body.p));
  // and with them, drawing them each frame leaves the world as it would be undrawn
  const H = world([STARLIGHT, BOTTLE, YUZU]), U = world([STARLIGHT, BOTTLE, YUZU]);
  for (let i = 0; i < 200; i++) { H.step(12); U.step(12); drawn(H); }
  H.ducks.forEach((d, i) => assert.deepEqual(d.body.p, U.ducks[i].body.p));
  assert.equal(H.rand(), U.rand());
});
