import assert from 'node:assert/strict';
import { sculpture } from './baths-fixture.mjs';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { adjoining } from '../src/baths/wing.js';
import { drained } from '../src/baths/building.js';
import { floorAt, inPool, main, playPool } from '../src/baths/plan.js';

function build() {
  const objects = [];
  const use = (o) => objects.push(o);
  drained(new Group(), use);
  adjoining(use, sculpture());
  return objects;
}

test('the water park has separate floating toys placed on water, clear of the walls and each other', () => {
  const toys = build().filter((o) => o.kind === 'float');
  assert.ok(toys.length > 15, 'only ' + toys.length + ' floating toys');
  const visited = [];
  for (const toy of toys) {
    const { x, y, z } = toy.root.position;
    assert.ok(Math.abs(x) + toy.radius <= playPool.half);
    assert.ok(z - toy.radius > playPool.end && z + toy.radius < playPool.start);
    assert.ok(Math.abs(y - playPool.level) < 0.08);
    const shape = new Box3().setFromObject(toy.root);
    assert.ok(shape.max.y > y + 0.05 && shape.min.y < y + 0.03, toy.id + ' should sit in the water');
    for (const other of visited) {
      const p = other.root.position;
      assert.ok(Math.hypot(p.x - x, p.z - z) >= toy.radius + other.radius, toy.id + ' overlaps ' + other.id);
    }
    visited.push(toy);
  }
});

test('pushes transfer momentum, bounce off coping and settle without a frame rate dependency', async () => {
  const objects = build();
  const balls = objects.filter((o) => o.kind === 'float' && o.id.includes('ball')).slice(0, 2);
  assert.equal(balls.length, 2);
  const { knock, drift } = await import('../src/baths/motion.js');
  const [a, b] = balls;
  let reference;
  for (const hz of [30, 90]) {
    a.root.position.set(0, playPool.level, -49);
    b.root.position.set(1, playPool.level, -49);
    b.velocity.set(0, 0, 0);
    knock(a, { x: -1, z: -49 });
    for (let i = 0; i < hz; i++) drift(balls, 1 / hz);
    assert.ok(b.root.position.x > 1.3, 'second ball stayed at ' + b.root.position.x);
    assert.ok(b.velocity.x > 0.5, 'second ball must coast on its own after the hit');
    if (reference) assert.ok(b.root.position.distanceTo(reference) < 0.05, 'rates disagree on the second ball');
    reference = b.root.position.clone();
    b.root.position.x = playPool.half - b.radius - 0.002;
    knock(b, { x: 0, z: -49 });
    drift(balls, 1 / hz);
    assert.ok(b.root.position.x <= playPool.half - b.radius && b.velocity.x < 0);
    for (let i = 0; i < hz * 10; i++) drift(balls, 1 / hz);
    assert.ok(b.velocity.length() < 0.04);
  }
});

test('the flume carries a visitor up above the deck and down an open trough into swimming depth', () => {
  const flume = build().find((o) => o.kind === 'slide');
  assert.ok(flume, 'no slide');
  const start = flume.ride(0);
  assert.ok(!inPool(start) && start.x > 6.5 && Math.abs(start.y - 1.61) < 0.02);
  flume.root.updateMatrixWorld(true);
  let high = 0, last = start, run = 0;
  for (let i = 1; i <= 300; i++) {
    const p = flume.ride(i / 300);
    assert.ok(last.distanceTo(p) < 0.29, 'jump on flume at ' + i);
    assert.ok(Math.abs(p.x) < 10.9);
    high = Math.max(high, p.y);
    if (i >= 150 && i < 264) {
      const down = new Raycaster(p, new Vector3(0, -1, 0), 0, 1.2);
      const floor = down.intersectObject(flume.root)[0];
      assert.ok(floor && floor.distance > 0.33, 'missing or obstructed trough under visitor at ' + i);
      run += last.distanceTo(p);
    }
    last = p;
  }
  assert.ok(high > 4.6 && run > 9);
  assert.ok(inPool(last) && Math.abs(last.y - floorAt(last) - 1.61) < 0.001);
});

test('a kicked ball leaves the deck, bounces into the deep water and stays on the surface', async () => {
  const ball = build().find((o) => o.kind === 'ball');
  assert.ok(ball, 'no loose ball on the pool deck');
  const { knock, roll } = await import('../src/baths/motion.js');
  const start = ball.root.position.clone();
  knock(ball, { x: start.x + 1, z: start.z });
  let high = start.y, splashes = 0;
  for (let i = 0; i < 600; i++) {
    if (roll(ball, 1 / 60)) splashes++;
    high = Math.max(high, ball.root.position.y);
  }
  const p = ball.root.position;
  assert.ok(high > start.y + 0.13);
  assert.ok(inPool(p) && Math.abs(p.y - main.level) < ball.radius);
  assert.equal(splashes, 1);
});

test('a seated rider sees over the outer lip of the spiral without a snap turn', async () => {
  const flume = build().find((o) => o.kind === 'slide');
  const { trip } = await import('../src/baths/interaction.js');
  const from = { x: 8.67, y: 0, z: -47.54, yaw: 0, pitch: 0 };
  const ride = trip(flume, from);
  flume.root.updateMatrixWorld(true);
  let prior = ride.at(0);
  for (let i = 1; i <= 420; i++) {
    const pose = ride.at(i / 420);
    const turn = Math.atan2(Math.sin(pose.yaw - prior.yaw), Math.cos(pose.yaw - prior.yaw));
    assert.ok(Math.abs(turn) < 0.2, 'sudden camera turn by ' + turn + ' at frame ' + i);
    prior = pose;
    if (i < 226 || i > 365) continue;
    const eye = new Vector3(pose.x, pose.y + 1.61, pose.z);
    const ray = new Raycaster(eye, new Vector3(0,-1,0), 0, 1.2);
    const [seat] = ray.intersectObject(flume.root);
    assert.ok(seat?.distance > 0.83 && seat.distance < 1.02, 'eye level against the sidewall at ' + seat?.distance);
  }
});

test('examining the flume from the water keeps the part under the gaze in view at normal perspective', async () => {
  const { PerspectiveCamera } = await import('three');
  const { trip, frame } = await import('../src/baths/interaction.js');
  const flume = build().find((o) => o.kind === 'slide');
  const from = { x: 6, y: -1.37, z: -52 };
  assert.equal(trip(flume, from), undefined);
  const eye = new PerspectiveCamera(64, 1.6, 0.035, 130);
  eye.position.set(from.x, from.y + 1.61, from.z);
  const lip = flume.ride(0.86);
  eye.lookAt(lip);
  frame(eye, flume);
  eye.updateMatrixWorld();
  const aim = lip.project(eye);
  assert.ok(eye.fov > 20 && eye.fov <= 64, 'inspection widened to ' + eye.fov);
  assert.ok(Math.hypot(aim.x, aim.y) < 0.15, 'the slide lip left the centre of the picture');
});

test('a floating ball can be kicked clear of the water and lands once at any refresh rate', async () => {
  const ball = build().find((o) => o.kind === 'ball');
  const { knock, roll } = await import('../src/baths/motion.js');
  for (const hz of [30, 60, 90, 120, 144]) {
    ball.root.position.set(0, main.level, -9);
    ball.velocity.set(0, -0.2, 0);
    roll(ball, 1 / hz);
    const rest = ball.root.position.y;
    knock(ball, { x: -1, z: -9 });
    let peak = rest, landings = 0;
    for (let i = 0; i < hz; i++) {
      if (roll(ball, 1 / hz)) landings++;
      peak = Math.max(peak, ball.root.position.y);
    }
    assert.ok(Math.abs(peak - rest - 0.238) < 0.01, hz + ' Hz kick lifted the ball by ' + (peak - rest));
    assert.equal(landings, 1);
    assert.equal(ball.root.position.y, rest);
  }
});

test('the lost duck crosses the flooded part of the slope and stays afloat', async () => {
  const items = build();
  const { toysInMotion } = await import('../src/baths/motion.js');
  const duck = items.find(o => o.kind === 'duck');
  const view = new Vector3();
  const sounds = [];
  const toys = toysInMotion(items, { play: sound => sounds.push(sound) }, (x, z, strength) => view.set(x, z, strength));
  const { x, z } = duck.root.position;
  const visitor = { x, z: z - 1, y: -2.55 };
  toys.push(duck, visitor);
  assert.deepEqual(sounds, ['duck']);
  assert.ok(view.distanceTo(new Vector3(x, z, 1)) < 0.01);
  for (let n = 0; n < 120; n++) {
    toys.update(1 / 60, 1 + n / 60, visitor);
    assert.ok(floorAt(duck.root.position) < main.level);
  }
  assert.ok(duck.root.position.z > -6.5, 'the duck could not leave the flat bottom');
});

test('swimming into a toy displaces it without triggering a hiss or a duck call', async () => {
  const { toysInMotion } = await import('../src/baths/motion.js');
  const actors = build();
  const sounds = [];
  const toys = toysInMotion(actors, { play: kind => sounds.push(kind) }, () => {});
  for (const type of ['duck', 'ball']) {
    const toy = actors.find(o => o.kind === 'float' && o.id.includes(type));
    const start = toy.root.position.clone();
    const visitor = { x: start.x + 0.15, y: -1.37, z: start.z };
    for (let i = 0; i < 45; i++) toys.update(1 / 60, i / 60, visitor);
    assert.ok(toy.root.position.distanceTo(start) > 0.2, toy.id + ' blocked the swimmer');
    assert.deepEqual(sounds, []);
  }
});

test('the deck ball rolls away from the refuse sacks instead of passing through them', async () => {
  const { toysInMotion, knock } = await import('../src/baths/motion.js');
  const items = build();
  const ball = items.find(o => o.kind === 'ball');
  const bag = items.find(o => o.id === 'refuse-near');
  const bagShape = new Box3().setFromObject(bag.root, true);
  const toys = toysInMotion(items, { play() {} }, () => {});
  const player = { x: 8.83, z: -8.05 };
  ball.root.position.set(8.83, ball.radius, -8.74);
  knock(ball, player);
  ball.velocity.y = 0;
  let nearest = Infinity;
  for (let i = 0; i < 155; i++) {
    toys.update(1 / 60, i / 60, player);
    nearest = Math.min(nearest, bagShape.distanceToPoint(ball.root.position));
  }
  assert.ok(nearest >= ball.radius - 0.002, 'clearance at contact was ' + nearest);
  assert.ok(nearest < 0.39, 'the ball never got near the bag');
  assert.ok(ball.root.position.z > -9.09, 'the bag did not deflect the ball');
});

test('a visitor can hold, move and set down each toy or lantern in a different room', async () => {
  const { PerspectiveCamera } = await import('three');
  const { toysInMotion } = await import('../src/baths/motion.js');
  const actors = build();
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  const calls = [];
  const hands = toysInMotion(actors, { play: kind => calls.push(kind) }, () => {});
  for (const [i, id] of ['deck-ball', 'beach-ball-1', 'lost-duck', 'duck-1', 'shelter-lantern'].entries()) {
    const target = actors.find(o => o.id === id);
    const visitor = { x: i - 2, y: 0, z: -27.2, yaw: Math.PI, pitch: 0 };
    camera.position.set(visitor.x, 1.61, visitor.z);
    camera.rotation.set(0, visitor.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    assert.ok(hands.take(target));
    assert.equal(hands.held.id, id);
    assert.ok(!hands.take(actors.find(o => o.id === 'orca')), 'picked up the entire inflatable');
    for (let n = 0; n < 45; n++) hands.update(1 / 60, n / 60, visitor, camera);
    const at = new Box3().setFromObject(target.root).getCenter(new Vector3());
    assert.ok(at.distanceTo(camera.position) < 1.22, id + ' not in hand');
    const screen = at.project(camera);
    assert.ok(Math.abs(screen.x) < 1 && screen.y < 0 && screen.y > -1, id + ' not visible below centre');
    if (id === 'shelter-lantern') assert.equal(target.open, true, 'lamp did not light up');
    assert.ok(hands.release(visitor, false));
    assert.ok(!hands.held);
    for (let n = 0; n < 180; n++) hands.update(1 / 60, n / 60, visitor, camera);
    const bounds = new Box3().setFromObject(target.root, true);
    assert.ok(Math.abs(bounds.min.y) < 0.09, id + ' did not settle on the floor: ' + bounds.min.y);
    assert.ok(target.root.position.z > visitor.z && target.root.position.z < visitor.z + 1.3, id + ' returned home');
  }
  assert.deepEqual(calls, ['duck', 'duck']);
});

test('a thrown beach ball can cross the coping of the Glass Baths and land once', async () => {
  const { bath } = await import('../src/baths/plan.js');
  const { toysInMotion } = await import('../src/baths/motion.js');
  const actors = build();
  const toy = actors.find(o => o.id === 'beach-ball-2');
  const calls = [];
  const hands = toysInMotion(actors, { play: kind => calls.push(kind) }, () => {});
  const visitor = { x: 0, y: 0, z: -71.96, yaw: 0, pitch: 0.04 };
  assert.ok(hands.take(toy));
  assert.ok(hands.release(visitor, true));
  for (let i = 0; i < 240; i++) hands.update(1 / 60, i / 60, visitor);
  assert.ok(inPool(toy.root.position) && toy.root.position.z < bath.start - 1.5);
  assert.ok(Math.abs(toy.root.position.y - bath.level) < 0.03);
  assert.deepEqual(calls, ['splash']);
});

test('a glove supports the item in hand and leaves the frame after release', async () => {
  const { PerspectiveCamera } = await import('three');
  const { body } = await import('../src/baths/body.js');
  const { toysInMotion } = await import('../src/baths/motion.js');
  const actors = build();
  const visitor = { x: 0, y: 0, z: -26.5, yaw: 0, pitch: 0 };
  const root = new Group();
  const pose = body(root, () => {});
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  camera.position.set(0, 1.61, visitor.z);
  camera.updateMatrixWorld();
  const hands = toysInMotion(actors, { play() {} }, () => {});
  for (const id of ['shelter-lantern', 'deck-ball', 'duck-1']) {
    const item = actors.find(o => o.id === id);
    assert.ok(hands.take(item));
    hands.update(1 / 60, 0, visitor, camera);
    const reaches = () => {
      pose(visitor, 0, 0, 0, hands.held, camera);
      root.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(item.root, true).expandByScalar(0.02);
      let contact = false;
      root.traverseVisible(m => {
        if (m.isMesh && new Box3().setFromObject(m, true).intersectsBox(bounds)) contact = true;
      });
      return contact;
    };
    assert.ok(reaches(), id + ' was suspended in air');
    const before = item.root.position.clone();
    assert.ok(hands.release(visitor, false));
    item.root.position.copy(before);
    assert.ok(!reaches(), id + ' left the hand in view');
  }
});

test('water shows through the grips of the three molded kickboards', () => {
  const boards = build().filter(item => item.id.startsWith('kickboard-'));
  assert.equal(boards.length, 3);
  for (const { root } of boards) {
    root.updateMatrixWorld(true);
    function through(x, z) {
      const eye = root.localToWorld(new Vector3(x, 0.3, z));
      return new Raycaster(eye, new Vector3(0,-1,0), 0, 0.5).intersectObject(root).length === 0;
    }
    assert.ok(!through(0, 0), 'missing foam body');
    for (const side of [-1, 1]) {
      assert.ok(through(side * 0.085, -0.18), 'solid grip');
      assert.ok(!through(side * 0.085, -0.29), 'missing grip rim');
    }
  }
});

test('floating noodles can be pushed individually and stay inside their water footprint', async () => {
  const { drift, knock } = await import('../src/baths/motion.js');
  const toys = build().filter(item => item.kind === 'float');
  const noodles = toys.filter(item => item.id.startsWith('noodle-'));
  assert.ok(noodles.length >= 3, 'missing curved pool noodles');
  for (const item of noodles) {
    const before = item.root.position.clone();
    const extents = new Box3().setFromObject(item.root).getSize(new Vector3());
    assert.ok(Math.hypot(extents.x, extents.z) > 1.25);
    assert.ok(extents.y < 0.24);
    knock(item, new Vector3(0, 0, -48));
    for (let tick = 0; tick < 20; tick++) drift(toys, 1/60);
    assert.ok(before.distanceTo(item.root.position) > 0.16);
    assert.ok(Math.abs(item.root.position.x) + item.radius <= playPool.half);
  }
});

test('a throw from chest-deep water rises clear of the surface and splashes only on re-entry', async () => {
  const { toysInMotion } = await import('../src/baths/motion.js');
  for (const hz of [30, 60, 120]) {
    const toy = build().find(item => item.id === 'beach-ball-2');
    const sounds = [], wakes = [];
    const player = { x: 1.21, z: -39.11, y: floorAt({ x: 1.21, z: -39.11 }), yaw: 0, pitch: 0.54 };
    const hands = toysInMotion([toy], { play: sound => sounds.push(sound) }, (x, z) => wakes.push([x, z]));
    assert.ok(hands.take(toy));
    wakes.length = 0;
    assert.ok(hands.release(player, true, []));
    let peak = -Infinity;
    for (let frame = 0; frame < 2 * hz; frame++) {
      hands.update(1 / hz, frame / hz, player, null, []);
      peak = Math.max(peak, toy.root.position.y);
      if (frame < hz / 2) assert.deepEqual(sounds, [], 'splash before landing at ' + hz + ' Hz');
    }
    assert.ok(peak > playPool.level + 0.35, 'the ball stayed under water');
    assert.ok(Math.abs(toy.root.position.y - playPool.level) < 0.021);
    assert.deepEqual(sounds, ['splash']);
    assert.equal(wakes.length, 1);
  }
});
