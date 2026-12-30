import test from 'node:test';
import assert from 'node:assert/strict';
import { newLot, layGrounds } from '../src/sanctuary/grounds.js';
import { raiseWaterways } from '../src/sanctuary/waterways.js';
import { lipOf } from '../src/sanctuary/estate.js';
import { SLIT } from '../src/sanctuary/finishes.js';

const area = (h) => { let sum = 0; for (let i = 0; i < h.i.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => h.i[i + k] * 3), p = h.p; sum += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2; } return sum; };

test("the slide's lip comes out of the floor whole, small, and with no joint left open", () => {
  const lot = newLot(); layGrounds(lot); raiseWaterways(lot);
  const before = area(lot.paving), cut = lot.cut.i.length, lip = lipOf(lot.paving, true), stone = lipOf(lot.cut);
  assert.ok(Math.abs(area(lot.paving) + area(lip) - before) < 1e-3, 'no floor is lost or laid twice');
  assert.equal(lot.cut.i.length + stone.i.length, cut);
  assert.ok(lip.i.length && lip.i.every((v) => lip.p[v * 3] > SLIT.x0 - 1e-6 && lip.p[v * 3] < SLIT.x1 + 1e-6 && lip.p[v * 3 + 2] > SLIT.z0 - 1e-6 && lip.p[v * 3 + 2] < SLIT.z1 + 1e-6), 'the lip stays in its box');
  // the slot itself (0.37 m about the line from (-1.22, 6.45) to (-1.67, 7.78)) lies within the box
  for (const [x, z] of [[-1.22, 6.45], [-1.67, 7.78]]) assert.ok(x - 0.37 > SLIT.x0 && x + 0.37 < SLIT.x1 && z - 0.37 > SLIT.z0 && z + 0.37 < SLIT.z1);
});
