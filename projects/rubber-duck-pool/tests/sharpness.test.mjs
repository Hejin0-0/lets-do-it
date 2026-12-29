import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharpness, STEPS } from '../src/pool/sharpness.js';

/** seconds of a screen of 60 a second on a GPU which takes full ms at k = 1 -> the changes there were */
function play(s, seconds, full) {
  let changes = 0;
  for (let t = 0; t < seconds;) { const dt = Math.ceil((3 + (full - 3) * s.k) / (1000 / 60)) / 60; t += dt; if (s.frame(dt)) changes++; }
  return changes;
}

test('a GPU that cannot keep up gets fewer pixels until it can, and settles there', () => {
  const s = createSharpness();
  play(s, 12, 24);
  assert.equal(s.k, 0.55);
  assert.ok(play(s, 600, 24) <= 10, 'and does not go on trying');
});
test('one with time to spare gets more, step by step', () => {
  const s = createSharpness();
  play(s, 30, 9);
  assert.equal(s.k, Math.max(...STEPS));
});
test('one that just keeps up stays, but for a few tries ever farther apart', () => {
  const s = createSharpness();
  const changes = play(s, 600, 15);
  assert.equal(s.k, 1);
  assert.ok(changes <= 8, `${changes} changes in ten minutes`);
});
test('a step that all but keeps up is given back', () => {
  const s = createSharpness();
  while (!s.frame(1 / 60));
  for (let i = 0; i < 90; i++) s.frame(i % 12 ? 1 / 60 : 1 / 30);   // 55 a second
  assert.equal(s.k, 1);
});
test('a hitch now and then changes nothing', () => {
  const s = createSharpness(); s.full();   // (at its top)
  const k = s.k;
  for (let i = 0; i < 3000; i++) assert.equal(s.frame(i % 50 ? 1 / 60 : 0.12), false);
  assert.equal(s.k, k);
});
test('a screen with no more pixels is not asked for more again; a pinned size stays', () => {
  const s = createSharpness();
  while (!s.frame(1 / 60));
  s.full(); assert.equal(s.k, 1);
  assert.equal(play(s, 120, 5), 0);
  s.pin(2); play(s, 30, 90); assert.equal(s.k, 2);
  s.pin(0); play(s, 3, 90); assert.ok(s.k < 1);
});
