import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { createSanctuaryPhysics } from '../src/sanctuary/physics.js';
import { CIRCUIT_STAGES } from '../src/sanctuary/circulation.js';
import { BESIDE, OBSTACLES, floorAt, hasFreeSight, nearestObstacleDistance, startRide, stayBehind, stepRide, takeOver } from '../src/sanctuary/ride-camera.js';
import { SIGNPOST_POS, SIGNPOST_YAW } from '../src/sanctuary/signpost.js';

const DT = 1 / 60, DEG = 180 / Math.PI, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

function recordCircuits() {
  const sim = createSanctuaryPhysics({ seed: 4201, mode: 'circuit' });
  const ducks = [
    { id: 'classic', designId: '01-classic', u: 0.02 },
    { id: 'fast', designId: '05-lightning', u: 0.14 },
    { id: 'heavy', designId: '06-cow', u: 0.26 },
  ];
  for (const d of ducks) sim.addDuck(d);

  const tracks = new Map(ducks.map((d) => [d.id, []]));
  const stagesSeen = new Map(ducks.map((d) => [d.id, new Set()]));
  const maxSteps = Math.round(160 / DT);
  for (let k = 1; k <= maxSteps; k++) {
    sim.step(DT, k * DT);
    const all = sim.getDucks();
    for (const d of all) {
      tracks.get(d.id).push({ x: d.x, y: d.y, z: d.z, stage: d.stage });
      stagesSeen.get(d.id).add(d.stage);
    }
    if (all.every((d) => d.lapCount >= 1)) break;
  }
  return { ducks, tracks, stagesSeen };
}

const lens = new PerspectiveCamera(45, 16 / 9, 0.08, 900);
/** The share of the picture that the box round the signpost's boards covers. */
function signFills(eye, duck) {
  lens.position.set(eye.x, eye.y, eye.z); lens.lookAt(duck.x, duck.y, duck.z); lens.updateMatrixWorld(); const xs = [], ys = [], [x, y, z] = SIGNPOST_POS; let before = false;
  for (let a = -1.2; a < 1.3; a += 0.4) for (const up of [1.15, 2.5]) { const p = new Vector3(x + Math.cos(SIGNPOST_YAW) * a, y + up, z - Math.sin(SIGNPOST_YAW) * a).applyMatrix4(lens.matrixWorldInverse); before ||= p.z < -0.1; p.z = Math.min(p.z, -0.1); p.applyMatrix4(lens.projectionMatrix); xs.push(Math.max(-1, Math.min(1, p.x))); ys.push(Math.max(-1, Math.min(1, p.y))); }
  return before ? (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) / 4 : 0;
}

/** Rides along `track` and says what the picture was like: shares of the time, degrees and metres. */
function film(track, step, ride) {
  const seen = { free: 0, beside: 0 }, heights = [], far = []; let fastest = 0, jump = 0, was = null, sign = 0, turnedAt = -9, soonest = Infinity, near = Infinity, under = 0, board = 0;
  track.forEach((duck, i) => {
    const eye = step(duck), off = [eye.x - duck.x, eye.y - duck.y, eye.z - duck.z], d = Math.hypot(...off), az = ride?.at.az ?? 0; // how it swings, without its giving way to a post
    seen.free += hasFreeSight(eye, { x: duck.x, y: duck.y + 0.12, z: duck.z }); seen.beside += Math.hypot(...off.map((v, k) => v - BESIDE[k])) < 0.5;
    heights.push(Math.asin(off[1] / d) * DEG); far.push(d); near = Math.min(near, nearestObstacleDistance(eye)); under = Math.max(under, floorAt(eye.x, eye.z) - eye.y); board = Math.max(board, signFills(eye, duck));
    if (was) {
      const turn = wrap(az - was.az) * DEG / DT; fastest = Math.max(fastest, Math.abs(turn)); jump = Math.max(jump, Math.hypot(...off.map((v, k) => v - was.off[k])));
      if (Math.abs(turn) > 10) { if (sign && Math.sign(turn) !== sign) soonest = Math.min(soonest, i * DT - turnedAt); if (Math.sign(turn) !== sign) turnedAt = i * DT; sign = Math.sign(turn); }
    }
    was = { az, off };
  });
  heights.sort((p, q) => p - q); far.sort((p, q) => p - q); const n = track.length;
  return { free: seen.free / n, beside: seen.beside / n, height: heights[n >> 1], highest: heights[Math.floor(n * 0.995)], nearest: far[Math.floor(n * 0.005)], farthest: far[Math.floor(n * 0.995)], fastest, jump, soonest, clear: near, under, board };
}

test('riding along, the duck stays in sight and the picture stays low beside it, all the way round', () => {
  const { tracks, stagesSeen } = recordCircuits(), sight = [];
  for (const [id, track] of tracks) {
    assert.deepEqual(CIRCUIT_STAGES.filter((s) => !stagesSeen.get(id).has(s.name)), []);
    const rigid = film(track, (duck) => ({ x: duck.x + BESIDE[0], y: duck.y + BESIDE[1], z: duck.z + BESIDE[2] })), ride = startRide(track[0]), got = film(track, (duck) => stepRide(ride, duck, DT), ride);
    if (process.env.SHOW) console.log(id, 'rigid', rigid.free.toFixed(3), JSON.stringify(got, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
    assert.ok(rigid.free < 0.95, 'something is in the way of an eye that never moves');
    assert.ok(got.free >= 0.95, `${id} in sight ${got.free}`); sight.push(got.free);
    assert.ok(got.beside >= 0.25, `${id} in the old place ${got.beside}`);
    assert.ok(got.height <= 28 && got.highest <= 46, `${id} seen from ${got.height}, at most ${got.highest} degrees up`);
    assert.ok(got.nearest >= 2.2 && got.farthest <= 4.4, `${id} from ${got.nearest} to ${got.farthest} m`);
    assert.ok(got.fastest <= 37.5 && got.jump < 0.08, `${id} turns ${got.fastest} degrees a second, ${got.jump} m in a frame`);
    assert.ok(got.board < 0.1, `${id} has the signpost over ${got.board} of the picture`);
    assert.ok(got.soonest >= 0.75, `${id} turns back after ${got.soonest} s`);
    assert.ok(got.clear >= 0.09 && got.under < 1e-6, `${id} is ${got.clear} m from something, ${got.under} m under the floor`);
  }
  assert.ok(sight.reduce((p, v) => p + v) / sight.length >= 0.97, `in sight ${sight}`);
});

const from = (duck, [x, y, z]) => ({ x: duck.x + x, y: duck.y + y, z: duck.z + z });
const apart = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);

test('where the player puts the eye it stays, and is its place from then on', () => {
  const duck = { x: -2.0, y: -0.145, z: -3.0 }, ride = startRide(duck), mine = from(duck, [1.6, 1.4, 2.2]);
  takeOver(ride, mine, duck);
  for (let k = 0; k < 600; k++) assert.ok(apart(stepRide(ride, duck, DT), mine) < 1e-6, `moved after ${k * DT} s`);
});

test('it lets the player look at a post for a while, then goes round it, and comes back to the place the player chose', () => {
  const post = OBSTACLES.find((o) => o.kind === 'post' && Math.hypot(o.x + 2.8, o.z - 4.55) < 0.1), gap = [0, 1.1, 2.6];
  const duck = { x: post.x, y: -0.145, z: post.z - 1.4 }, away = { x: 0.6, y: -0.145, z: -3 }, ride = startRide(duck), sees = (eye, d) => hasFreeSight(eye, { ...d, y: d.y + 0.12 });
  takeOver(ride, from(duck, gap), duck); let eye;
  for (let k = 0; k < 3.9 / DT; k++) eye = stepRide(ride, duck, DT);
  assert.ok(apart(eye, from(duck, gap)) < 0.25 && !sees(eye, duck), 'it went off by itself while the player was looking');
  for (let k = 0; k < 6 / DT; k++) eye = stepRide(ride, duck, DT);
  assert.ok(sees(eye, duck), 'the post still hides the duck');
  for (let k = 1; k <= 5 / DT; k++) { const q = k * DT / 5; eye = stepRide(ride, { x: duck.x + (away.x - duck.x) * q, y: duck.y, z: duck.z + (away.z - duck.z) * q }, DT); }
  for (let k = 0; k < 8 / DT; k++) eye = stepRide(ride, away, DT);
  assert.ok(apart(eye, from(away, gap)) < 0.05, `it came to ${JSON.stringify(eye)}, not back`);
});

test('a duck put somewhere else is not chased: the eye is beside it at once, and carried off it is followed from where one stood', () => {
  const duck = { x: 1, y: -0.145, z: -2 }, ride = startRide(duck); for (let k = 0; k < 60; k++) stepRide(ride, duck, DT);
  const there = { x: -5, y: -0.145, z: -4 }; let was = null;
  for (let k = 0; k < 60; k++) { const eye = stepRide(ride, there, DT), off = apart(eye, there); assert.ok(off > 2 && off < 4.4); if (was) assert.ok(apart(eye, was) < 0.08, `${apart(eye, was)} m in a frame`); was = eye; }
  const stood = { ...was }, carried = { x: -3.4, y: 0.3, z: -3.2 };
  stayBehind(ride, stood, carried);
  assert.ok(apart(stepRide(ride, carried, DT), stood) < 0.05, 'the eye left its place when the hand let go');
});

test('it takes any length of frame, and with less motion wished for it never swings', () => {
  const track = recordCircuits().tracks.get('classic');
  for (const dt of [0, 0.004, 0.05]) { const ride = startRide(track[0]); for (let i = 0; i < track.length; i += 7) { const eye = stepRide(ride, track[i], dt); assert.ok([eye.x, eye.y, eye.z].every(Number.isFinite) && apart(eye, track[i]) < 6); } }
  const ride = startRide(track[0], true), at = ride.at; for (const duck of track) { stepRide(ride, duck, DT); assert.ok(Math.abs(wrap(ride.at.az - at.az)) < 1e-9); }
});
