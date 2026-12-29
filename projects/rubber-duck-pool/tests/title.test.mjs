import test from 'node:test';
import assert from 'node:assert/strict';
import { frameView } from '@lid/diorama/view.js';
import { OVERVIEW, REACH, SAND, SIGN, createTitle, shapeOf, titleLook, written } from '../src/pool/title.js';
import { pictureIn } from '../src/pool/sketch.js';
import { PLACEMENTS } from '../src/pool/props.js';
import { SOLIDS } from '../src/pool/solids.js';

const run = (t, s, dt = 1 / 60) => { const seen = []; for (let i = 0; i < s / dt; i++) { t.step(dt); seen.push([...t.wave(), t.leaves()]); } return seen; };

test('the title stands until it is sent off; the wave covers the letters before they go, runs back, and the sand dries', () => {
  const t = createTitle(); run(t, 5);
  assert.equal(t.phase, 'up'); assert.deepEqual(t.wave(), [0, 0, 0, 1]); assert.equal(t.leaves(), false);
  assert.equal(t.go(), true); assert.equal(t.go(), false, 'a second press sends no second wave');
  const w = run(t, 6), top = Math.max(...w.map((q) => q[0]));
  assert.ok(Math.abs(top - REACH) < 0.02);
  for (const q of w) if (q[3] < 0.97 && q[3] > 0.03) assert.ok(q[0] > REACH * 0.85, 'letters fade only under the water');
  for (let i = 1; i < w.length; i++) { assert.ok(Math.abs(w[i][0] - w[i - 1][0]) < 0.08, 'the water never jumps'); assert.ok(w[i][1] >= w[i - 1][1] - 1e-9); }
  assert.equal(t.phase, 'gone'); assert.equal(w.at(-1)[0], 0); assert.ok(w.at(-1)[2] > 0.5, 'wet'); run(t, 30); assert.equal(t.wave()[2], 0, 'dry');
  t.show(); assert.deepEqual([t.phase, t.leaves()], ['up', false], 'a new day writes it again');
});

test('with reduced motion the title goes at once, and one who arrives through a door never sees it', () => {
  const t = createTitle(); t.go(true); assert.deepEqual([t.phase, t.wave()], ['gone', [0, REACH, 0, 0]]); assert.ok(t.leaves());
  assert.ok(createTitle({ skip: true }).leaves());
});

test('letters and signpost are inside both windows, and nothing lies on the letters', () => {
  for (const [aspect, lo, hi] of [[16 / 9, -2.5, 3.2], [4 / 3, -2.5, 3.2], [1, -2.5, 3.2], [0.99, 0.8, 3.2], [390 / 844, 0.8, 3.2], [360 / 800, 0.8, 3.2]]) {
    const { eye, at } = titleLook(aspect), d = eye.map((v, i) => at[i] - v), l = Math.hypot(...d), seen = (x, y, z) => Math.abs(x - eye[0]) / (((y - eye[1]) * d[1] + (z - eye[2]) * d[2]) / l * Math.tan(17 * Math.PI / 180) * aspect);
    for (const [x, y, z] of [[lo, 1.1, 7.05], [hi, 2.1, 6.4]]) assert.ok(seen(x, y, z) < 0.97, `${shapeOf(aspect)} ${aspect.toFixed(2)}: x ${x} at ${seen(x, y, z).toFixed(2)}`);
  }
  assert.ok(written(-0.4, 6.88) && !written(...SIGN.at));
  for (const p of PLACEMENTS) if (p.at) assert.ok(!written(p.at[0], p.at[2]), `${p.model} at ${p.at} lies on the letters`);
  assert.ok(SAND.box[0] < -2.5 && SAND.box[2] > 2.62);
  assert.deepEqual(SOLIDS.filter((q) => q.use?.kind === 'sign').map((q) => q.use.place), SIGN.arms.map((a) => a.place), 'each arm can be pressed');
});

test('the drawing one comes back to lies where the overview will stand, whatever the window', () => {
  assert.deepEqual(pictureIn(2.2, 2.2, true), [1, [0, 0]]);
  // the same point of the island, seen in the picture (2.2 wide for 1 high) and in the window, by a pinhole camera of our own
  const seen = (q, shape) => {
    const { dist, shift } = frameView(OVERVIEW.wide, 1000 * shape, 1000), { az, el, target } = OVERVIEW.wide.cam0, d = q.map((v, i) => v - target[i]);
    const fwd = [-Math.cos(el) * Math.sin(az), -Math.sin(el), -Math.cos(el) * Math.cos(az)], right = [Math.cos(az), 0, -Math.sin(az)], up = [-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dist + dot(d, fwd), f = 0.5 / Math.tan(17 * Math.PI / 180);
    return [f * dot(d, right) / z + shift[0] * shape / 2, -f * dot(d, up) / z - shift[1] / 2];
  };
  for (const shape of [1.34, 1.6, 1.78, 2.37]) for (const q of [[-5, 3.2, -5], [5, 3, -5], [2.62, 1.9, 6.35], [0, 1.3, 0]]) {
    const [k, off] = pictureIn(shape, 2.2, true), at = seen(q, 2.2).map((v, i) => v * k + off[i]), is = seen(q, shape);
    assert.ok(Math.hypot(at[0] - is[0], at[1] - is[1]) < (shape < 1.5 ? 0.03 : 0.02), `${shape}: ${q} drawn at ${at}, stands at ${is}`);
  }
});
