// The pool house (house.js): each station's good end and its mishap, the duck always back in the pool, nothing lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/pool/world.js';
import { PLACEMENTS, PROP_FLOATS, poseProps } from '../src/pool/props.js';
import { KINDS, SHELF, housePose, HOUSE_PARTS, lookCode, houseLight } from '../src/pool/house.js';
import { P } from '../src/pool/layout.js';

const world = (o = {}) => { const W = createWorld({ seed: 5, visit: 1, arrivals: false, ducks: 6, ...o }); W.step(60); return W; };
const secs = (W, s, each = () => {}) => { for (let i = 0; i < s * 20; i++) { W.step(6); each(); } };
const come = (W, station) => { const H = W.house; H.shown = H.inside = true; H.open(true); assert.ok(H.invite()); secs(W, 1.2); H.visit(station); secs(W, 1); return H; };
const said = (W) => W.events.filter((e) => e.type === 'house').map((e) => e.what);
const floats = (W, d) => { for (let i = 0; i < 400 && d.state !== 'float'; i++) W.step(6); assert.equal(d.state, 'float'); assert.ok(d.body.p.every(Number.isFinite)); assert.equal(d.pose, null); assert.equal(d.body.ghost, false); };

test('a duck comes in, stands on the rug and goes back to the pool', () => {
  const W = world(), H = W.house; assert.ok(H.invite()); const d = H.guest.d; assert.equal(d.state, 'house'); secs(W, 1.2);
  assert.equal(H.guest.spot, 'room'); assert.ok(d.pose.every(Number.isFinite)); assert.equal(H.invite(), true, 'one at a time'); assert.equal(H.guest.d, d);
  assert.ok(H.out('home')); assert.equal(H.guest, null); floats(W, d);
  secs(W, 3); assert.ok(W.water.isWet(d.body.p[0], d.body.p[2]) || d.state !== 'float', 'it came down in the water');
});
test('the sunbed: too short leaves it pale, in the green bronzes it round the glasses, too long sends it smoking to the pool', () => {
  for (const [t, want, kind] of [[2, 'pale', undefined], [5, 'bronze', 1], [10, 'baked', 2]]) {
    const W = world(), H = come(W, 'tan'), d = H.guest.d; assert.ok(H.wear('shades')); assert.ok(d.hat); assert.ok(H.dial(t)); assert.equal(H.wear('sun'), false, 'not while the lid is down');
    secs(W, t + 1.4); assert.ok(said(W).includes(want), `${t} s: ${said(W)}`); assert.equal(d.look?.kind, kind);
    if (kind) assert.equal(Math.floor(lookCode(d)) % 4, 1, 'the glasses kept their place pale');
    if (kind === 2) { floats(W, d); assert.ok(d.hiss > 0, 'it steams where it lands'); assert.equal(H.guest, null); }
  }
  const W = world(), H = come(W, 'tan'); H.wear('star'); H.dial(9); secs(W, 5.4); assert.ok(H.stop(), 'the lid can be opened early'); secs(W, 0.8); assert.equal(H.guest.d.look.kind, 1); assert.equal(H.guest.d.look.wear, 'star');
  const d = H.guest.d; H.out(); floats(W, d); d.look.t = 0.02; W.step(6); assert.equal(d.look, null, 'a tan wears off');
});
test('the valves: each fills the gauge and does its own thing to the pools; left alone the pressure leaks', () => {
  for (const [id, key] of [['red', 'soap'], ['mint', 'boost'], ['lever', 'whirl']]) {
    const W = world(), H = come(W, 'valves'); for (let i = 0; i < 3 && !H[key]; i++) { H.turn(id, 1.45); secs(W, 0.2); }
    assert.ok(H[key] > 0, id); assert.ok(said(W).includes(key)); const slides = W.slides;
    secs(W, 6, () => { for (const d of W.ducks) assert.ok(d.body.p.every(Number.isFinite)); });
    if (key === 'boost') assert.ok(W.slides > slides, 'ducks are sent down the slide'); if (key === 'soap') assert.ok(W.events.some((e) => e.type === 'puff' && e.kind === 'soap'));
    secs(W, 8); assert.equal(H[key], 0, 'it ends by itself');
  }
  const W = world(), H = come(W, 'valves'); H.turn('red', 1.45); secs(W, 9); assert.ok(H.valves.psi < 0.01); assert.equal(H.soap, 0);
});
test('the foot pump: held in the green it bounces on the water, over it it flies off and is small for a while', () => {
  const tread = (H, W) => { H.foot(true); W.step(8); H.foot(false); W.step(8); };
  let W = world(), H = come(W, 'pump'), d = H.guest.d; secs(W, 1); for (let i = 0; i < 6; i++) tread(H, W); secs(W, 1.6); assert.ok(said(W).includes('bouncy'), String(H.pump.air)); assert.ok(d.bounce > 0);
  secs(W, 1); H.out(); let ups = 0, was = -1; for (let i = 0; i < 700; i++) { W.step(1); const v = d.body.v[1]; if (d.state === 'float' && was < -0.4 && v > 0.3) ups++; was = v; } assert.ok(ups >= 2, `it bounced ${ups} times`);
  W = world(); H = come(W, 'pump'); d = H.guest.d; secs(W, 1); for (let i = 0; i < 14; i++) tread(H, W); assert.ok(said(W).includes('burst')); secs(W, 3.2); assert.ok(said(W).includes('mini')); assert.ok(d.mini > 0); H.out(); floats(W, d); secs(W, 46); assert.equal(d.size, 1, 'it grows back');
});
test('the blender: a potion makes a duck glow, finds make a bottle that can be set adrift, a duck only gets dizzy', () => {
  let W = world(), H = come(W, 'blend'); const d = H.guest.d; assert.equal(H.run(), false, 'nothing in it'); for (const k of ['shell', 'fruit', 'gem']) assert.ok(H.add(k)); assert.equal(H.add('star'), false, 'three at most'); secs(W, 0.6); assert.ok(H.run()); secs(W, 2.6); assert.ok(H.blend.potion);
  assert.ok(houseLight(W).every(Number.isFinite)); assert.ok(H.give()); assert.equal(d.look.kind, 3); assert.ok(d.glow > 0);
  W = world(); H = come(W, 'blend'); assert.ok(H.dip()); secs(W, 0.8); assert.equal(H.guest.spot, 'jug'); assert.equal(H.add('shell'), false); assert.ok(H.run()); secs(W, 1); assert.ok(said(W).includes('dizzy')); assert.equal(H.guest.spot, 'blend');
  W = world(); H = come(W, 'blend'); for (let i = 0; i <= SHELF; i++) { H.add('star'); H.add('shell'); secs(W, 0.6); assert.equal(H.bottle(), i < SHELF); } assert.equal(H.shelf.length, SHELF); assert.ok(H.empty());
  const kept = H.saved(), n = W.ducks.length; assert.ok(H.launch(0)); assert.equal(H.launch(0), false, 'one at a time'); secs(W, 42); assert.equal(W.ducks.length, n + 1, 'a duck answers'); assert.ok(said(W).includes('reply'));
  const again = world({ house: kept }); assert.deepEqual(again.house.shelf, kept.shelf); again.reset(); assert.deepEqual(again.house.shelf, kept.shelf, 'the shelf outlasts the visit');
  assert.deepEqual(world({ house: { shelf: [['nothing'], 'x', ['shell']], owed: 'a' } }).house.shelf, [['shell']], 'a spoiled record is dropped');
});
test('every part has a finite place at every moment, hidden outside', () => {
  const W = world(), buf = new Float32Array(PLACEMENTS.length * PROP_FLOATS), look = () => { poseProps(buf, 0, W); assert.ok(buf.every(Number.isFinite)); };
  look(); for (const p of HOUSE_PARTS) if (/^hs_/.test(p.model)) assert.equal(housePose(p, W)[0], 0, `${p.model} is not drawn while the door is shut`);
  const H = come(W, 'tan'); H.dial(4); secs(W, 6, look); H.visit('blend'); secs(W, 1, look); for (const k of KINDS) H.add(k); secs(W, 0.7, look); H.bottle(); secs(W, 1.5, look); H.launch(0); secs(W, 2, look); H.visit('shelf'); secs(W, 1, look); assert.equal(H.guest.spot, 'room'); H.visit('pump'); secs(W, 2, look); H.foot(true); secs(W, 0.4, look);
});
test('nothing of it happens by itself: a world nobody goes in runs as it did', () => {
  const a = world(), b = world(); secs(a, 5); b.house = { ...b.house }; secs(b, 5); assert.deepEqual(a.ducks.map((d) => d.body.p), b.ducks.map((d) => d.body.p)); assert.ok(!a.events.some((e) => e.type === 'house' || e.type === 'puff')); assert.ok(P.ROUND);
});
