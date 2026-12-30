import test from 'node:test';
import assert from 'node:assert/strict';
import { gullMesh, GULL } from '../src/pool/gull.js';

test('the gull: every face looks outward, so the sun lights its back and not its belly, and it is the same on both sides', () => {
  const { vert, index } = gullMesh(), n = vert.length / 9;
  assert.ok(vert.every(Number.isFinite)); assert.ok(index.every((i) => i < n));
  let left = 0, right = 0;
  for (let i = 0; i < n; i++) {
    const [x, y, z, nx, ny, nz, part, out] = vert.subarray(i * 9, i * 9 + 9);
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-3, `vertex ${i} has no normal`);
    if (part === GULL.TOP && out > .1 && out < .95) assert.ok(ny > 0, `the top of a wing looks down at ${x}, ${z}`);
    if (part === GULL.UNDER && out > .1 && out < .95) assert.ok(ny < .3, `the underside of a wing looks up at ${x}, ${z}`);
    if (part === GULL.BODY && Math.abs(x) > .05) assert.ok(nx * x > 0, `the body's side looks inward at ${x}, ${y}, ${z}`);
    left = Math.min(left, x); right = Math.max(right, x);
  }
  assert.ok(Math.abs(left + right) < 1e-6); assert.ok(Math.abs(right - 1) < 1e-6, 'a wing is one unit long');
});
