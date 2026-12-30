import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ATLAS, CELLS, RING } from '../src/pool/clouds.js';

test("clouds: the sky's two pictures are the size the page cuts them by, and no two clouds share a place in them", () => {
  for (const k of ['a', 'b']) {
    const b = readFileSync(new URL(`../public/sky/clouds-${k}.webp`, import.meta.url));
    assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8X');   // with alpha
    assert.deepEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], ATLAS);
  }
  const cells = Object.entries(CELLS);
  for (const [name, [x, y, w]] of cells) {
    assert.ok(x >= 0 && y >= 0 && x + w <= ATLAS[0] && y + w / 2 <= ATLAS[1], name);
    for (const [other, [X, Y, W]] of cells) assert.ok(other === name || x >= X + W || X >= x + w || y >= Y + W / 2 || Y >= y + w / 2, `${name} lies over ${other}`);
  }
});

test('clouds: every one stands clear over the horizon, and the far ones are drawn first', () => {
  for (const [name, , foot, wide] of RING) assert.ok(CELLS[name] && foot > 0.01 && wide > foot, name);
  // a near cloud's foot is much the higher; within a tier the order does not matter, for they do not overlap there
  const feet = RING.map((r) => r[2]);
  for (let i = 1; i < feet.length; i++) assert.ok(feet[i] > Math.max(...feet.slice(0, i)) * 0.8, `${RING[i][0]} is drawn over a nearer cloud`);
});
