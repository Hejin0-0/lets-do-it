// What floats sits in the water that is drawn, and what falls in throws it up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { oceanSpectrum } from '../src/pool/ocean.js';
import { BOAT_DRAFT, FLAMES } from '../src/pool/props.js';
import { createFx, FX_FLOATS } from '../src/pool/fx.js';

test('the boat follows enough of the sea that no wave it leaves out lifts it clear', () => {
  const { hs, M, waves } = oceanSpectrum(), all = (hs / 4 / M) ** 2, read = waves.reduce((v, w) => v + w[3] ** 2 / 2, 0);
  assert.ok(2 * Math.sqrt(all - read) < BOAT_DRAFT, `${2 * Math.sqrt(all - read)} left out of ${BOAT_DRAFT}`);
});

test('a hard landing throws up a crown, drops, then a column whose first drop plops back; a soft one only drops', () => {
  let a = 3; const rand = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const run = (speed) => {
    const fx = createFx(rand), buf = new Float32Array(FX_FLOATS * 1024), seen = []; fx.splash([1, 2, 3], speed);
    for (let t = 0; t < 180; t++) { fx.step(1 / 60); const n = fx.pack(buf, 0); seen.push({ n, crown: buf[8] === 13 ? buf[5] : 0, middle: Array.from({ length: n }, (_, i) => i * FX_FLOATS).filter((o) => buf[o + 8] === 12 && buf[o + 3] > 0 && Math.hypot(buf[o] - 1, buf[o + 2] - 3) < 0.02).length }); }
    return { seen, plops: fx.events.filter((e) => e.type === 'plop').length };
  };
  const hard = run(2), soft = run(0.5);
  assert.ok(Math.max(...hard.seen.map((s) => s.crown)) > 0.1); assert.equal(Math.max(...soft.seen.map((s) => s.crown)), 0);
  assert.equal(hard.seen[3].middle, 0); assert.ok(hard.seen[14].middle >= 5);
  assert.equal(hard.plops, 1); assert.equal(soft.plops, 0);
  assert.equal(hard.seen.at(-1).n, FLAMES.length); assert.ok(soft.seen[0].n - FLAMES.length > 5);   // the torches never go out
});
