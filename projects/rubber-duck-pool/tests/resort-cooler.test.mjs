import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoolerState } from '../src/pool/cooler-state.js';
import { COOLER_SITES } from '../src/pool/cooler-sites.js';
import { createWorld } from '../src/pool/world.js';
import { PLACEMENTS, PROP_FLOATS, SHAPES, poseProps } from '../src/pool/props.js';

test('the cooler and its lid are separate models, the lid shut on the box', () => {
  const box = SHAPES.cooler.bounds, lid = SHAPES.cooler_lid.bounds;
  assert.ok(Math.abs(lid[0][1] - box[1][1]) < .01, `lid from ${lid[0][1]}, box to ${box[1][1]}`);
  for (const k of [0, 2]) assert.ok(Math.abs((lid[0][k] + lid[1][k]) - (box[0][k] + box[1][k])) < .02 && lid[1][k] - lid[0][k] > .9 * (box[1][k] - box[0][k]), 'over the whole box');
});

test('each cooler opens and closes independently', () => {
  const state = createCoolerState(3);
  assert.deepEqual(state.open, [false, false, false]);
  state.toggle(1);
  assert.deepEqual(state.open, [false, true, false]);
  state.toggle(1);
  assert.deepEqual(state.open, [false, false, false]);
  state.toggle(0); state.toggle(2);
  state.reset();
  assert.deepEqual(state.open, [false, false, false]);
});

test('a ray hitting a cooler identifies its lid and opening changes only that lid pose', () => {
  const world = createWorld({ seed: 14 });
  const s = COOLER_SITES[2];
  const hit = world.pick([s.at[0],s.at[1]+1,s.at[2]], [0,-1,0]);
  assert.equal(hit.kind, 'cooler');
  assert.equal(hit.cooler, 2);
  const before = new Float32Array(PLACEMENTS.length * PROP_FLOATS);
  const after = new Float32Array(before.length);
  poseProps(before,0,world);
  world.coolers.toggle(hit.cooler);
  poseProps(after,0,world);
  const lid = PLACEMENTS.findIndex(p => p.model === 'cooler_lid' && p.coolerIndex === 2);
  const other = PLACEMENTS.findIndex(p => p.model === 'cooler_lid' && p.coolerIndex === 1);
  assert.notDeepEqual(after.slice(lid*16,lid*16+12), before.slice(lid*16,lid*16+12));
  assert.deepEqual(after.slice(other*16,other*16+12), before.slice(other*16,other*16+12));
});
