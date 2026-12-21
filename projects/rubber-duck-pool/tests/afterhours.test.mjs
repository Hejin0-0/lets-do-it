import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { infirmary } from '../src/baths/possessions.js';
import { move, floorAt, footprints } from '../src/baths/plan.js';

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

function walkTo(p, axis, end, solids) {
  const sign = Math.sign(end - p[axis]);
  while ((end - p[axis]) * sign > 0.05) {
    const step = sign * 0.1;
    const q = move(p, axis === 'x' ? step : 0, axis === 'z' ? step : 0, solids);
    if (q[axis] === p[axis]) break;
    p = q;
  }
  return p;
}

test('a continuous round trip leads through the clinic and around both filled pools', () => {
  const route = [
    [0, -13],
    [0, -25],
    [0, -36],
    [-8, -36],
    [-8, -60],
    [0, -60],
    [0, -71],
    [-5, -71],
    [-5, -88],
  ];
  let p = { x: 0, z: -13 };
  for (const [x, z] of [...route, ...route.reverse()]) {
    p = walkTo(walkTo(p, 'x', x), 'z', z);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 0.08, 'blocked at ' + JSON.stringify(p) + ' heading to ' + [x, z]);
    assert.equal(floorAt(p), 0);
  }
});

test('passage walls, furniture and pools keep walkers on the deck', () => {
  const actors = [];
  infirmary(new Group(), (actor) => actors.push(actor));
  const solids = footprints(actors);
  for (const [z, edge] of [
    [-17, 1.4],
    [-27.71, 1.65],
    [-31, 1.4],
    [-65, 1.4],
  ]) {
    const { x } = walkTo({ x: 0, z }, 'x', 6, solids);
    assert.ok(x > 0.8 && x < edge, 'wall at ' + z + ' stopped at ' + x);
  }
  for (const [z, edge] of [
    [-36, -38],
    [-71, -73],
    [-88, -91],
  ]) {
    const stop = walkTo({ x: z === -88 ? -5 : 0, z }, 'z', edge - 2).z;
    assert.ok(stop > edge && stop < edge + 1, 'edge ' + edge + ' stopped at ' + stop);
  }
});

test('only walking through the far curtains leaves the building, left for Island, right for Sanctuary', async () => {
  const { doorCrossed } = await import('../src/baths/plan.js');
  for (const [x, destination] of [
    [3.4, './index.html'],
    [-3.4, './sanctuary.html?lang=en'],
    [0, undefined],
  ]) {
    const start = { x, z: 14.18 };
    const inside = move(start, 0, 4.5);
    assert.equal(doorCrossed(start, inside), undefined, 'left before reaching the curtain');
    if (destination) {
      assert.ok(inside.z > 18, 'the door opens onto a wall');
      assert.ok(Math.abs(move(inside, 3, 0).x - x) < 1, 'crossed the side wall');
      assert.ok(move(inside, 0, -5).z < 14, 'cannot turn back to the pool');
    } else assert.ok(inside.z < 15);
    const end = move(inside, 0, 7);
    assert.equal(doorCrossed(inside, end), destination);
    assert.equal(doorCrossed(end, inside), undefined);
  }
});

test('a walker can pass behind the slide and cannot walk through its ladder or the pool handrails', () => {
  assert.ok(walkTo({ x: 10.26, z: -36 }, 'z', -60).z < -59.9);
  assert.ok(walkTo({ x: 9, z: -45 }, 'z', -52).z > -50);
  assert.ok(walkTo({ x: -8, z: -42 }, 'x', -6).x < -7);
  assert.ok(walkTo({ x: 5, z: -75 }, 'x', 4).x > 4.5);
});

test('momentum can never send a visitor through the deep lip or a corridor wall', () => {
  const lip = move({ x: 7.1, z: -3 }, -3, 0);
  assert.ok(lip.x >= 6 && lip.x < 6.5, 'stopped at ' + lip.x);
  const hall = move({ x: 0, z: -17 }, 3, 0);
  assert.ok(hall.x > 0.95 && hall.x < 1.4, 'stopped at ' + hall.x);
});

test('a ladder takes the visitor over the rail to the basin and back to the deck', async () => {
  const { ladderRide } = await import('../src/baths/plan.js');
  const visitor = { x: 6.9, z: -6.6 };
  const foot = ladderRide(visitor, 1, -6.6, 1);
  assert.ok(foot.x < 5.6 && foot.y < -2.1);
  assert.equal(foot.y, floorAt(foot));
  assert.ok(ladderRide(visitor, 1, -6.6, 0.25).y > 0);
  const top = ladderRide(foot, 1, -6.6, 1);
  assert.ok(top.x > 6.5);
  assert.equal(top.y, 0);
  assert.ok(move(top, 0, -0.5).z < -7);
});

test('a visitor in a filled pool can swim to the ladder without crossing its walls', () => {
  const wet = move({ x: -5, z: -42 }, -3, 0);
  assert.ok(wet.x < -6 && wet.x > -6.5, 'swam to ' + wet.x);
  const along = move(wet, 0, -3);
  assert.ok(along.z <= -44.9);
});

test('the visible basin floor meets the feet across both flats, every step and the slope', async () => {
  const { Raycaster, Vector3 } = await import('three');
  const { vessel } = await import('../src/baths/masonry.js');
  const { hall, main } = await import('../src/baths/plan.js');
  const room = new Group();
  vessel(room, () => {}, hall, main);
  room.updateMatrixWorld(true);
  for (const z of [-10, -6.51, -6.49, -5, -1, 0.2, 3.9, 4.1, 8.7, 8.95, 9.32, 9.7, 10.15, 10.5, 10.87]) {
    const ray = new Raycaster(new Vector3(0, 0.5, z), new Vector3(0, -1, 0));
    const surface = ray.intersectObject(room)[0].point.y;
    const foot = floorAt({ x: 0, z });
    assert.ok(Math.abs(surface - foot) < 0.011, 'at z=' + z + ' visible ' + surface + ' vs feet ' + foot);
  }
});

test('the deck continues beneath the recessed bays so daylight cannot leak through the floor', async () => {
  const { Raycaster, Vector3 } = await import('three');
  const { vessel, colonnade } = await import('../src/baths/masonry.js');
  const { hall, main } = await import('../src/baths/plan.js');
  const room = new Group();
  vessel(room, () => {}, hall, main);
  colonnade(room, () => {}, hall, 1, 6, false);
  room.updateMatrixWorld(true);
  for (const z of [-12.5, -2.5, 12.5]) {
    const side = new Raycaster(new Vector3(9, 0.6, z), new Vector3(1, 0, 0));
    const bay = side.intersectObject(room)[0]?.point;
    assert.ok(bay && bay.x > 10 && bay.x < 10.5, 'missing recessed bay at ' + z);
    const ray = new Raycaster(new Vector3(10.1, 0.5, z), new Vector3(0, -1, 0));
    assert.ok(Math.abs(ray.intersectObject(room)[0]?.point.y) < 0.01, 'light leak at ' + z);
  }
});

test('pool ladders wait for input, pause on release and reverse on the same rung', async () => {
  const { trip, advanceTrip } = await import('../src/baths/interaction.js');
  for (const [side, z, x] of [[1, -6.6, 7], [-1, -42, -7.5], [1, -75, 5]]) {
    const item = { kind: 'ladder', side, z };
    const deck = { x, y: 0, z };
    const down = trip(item, deck);
    assert.deepEqual(advanceTrip(down, 0, 0, 3).pose, deck);
    const half = advanceTrip(down, 0, 1, down.duration * 0.55);
    assert.ok(half.pose.y < -0.25 && half.pose.y > floorAt(half.pose));
    assert.deepEqual(advanceTrip(down, half.elapsed, 0, 1).pose, half.pose);
    const reverse = advanceTrip(down, half.elapsed, -1, 0.2);
    assert.ok(reverse.pose.y > half.pose.y);
    const back = advanceTrip(down, reverse.elapsed, -1, 3);
    assert.deepEqual(back.pose, deck);
    assert.ok(back.done);
    const bottom = advanceTrip(down, half.elapsed, 1, 3);
    assert.equal(bottom.pose.y, floorAt(bottom.pose));
    assert.ok(bottom.done);
    const up = trip(item, bottom.pose);
    assert.deepEqual(advanceTrip(up, 0, 0, 1).pose, bottom.pose);
    const top = advanceTrip(up, 0, -1, 3);
    assert.equal(top.pose.y, 0);
    assert.ok(Math.abs(top.pose.x) > Math.abs(bottom.pose.x) && top.done);
  }
});
