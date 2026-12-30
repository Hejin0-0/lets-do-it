import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadProps, PLACEMENTS } from '../src/pool/props.js';

test('the pool house\'s awning hangs loose at its hem for the wind to sway, and is held fast above it', async () => {
  const root = new URL('../public/', import.meta.url);
  globalThis.document = { baseURI: root.href };
  globalThis.fetch = async (url) => new Response(fs.readFileSync(url));
  const { vert } = await loadProps(), of = PLACEMENTS.findIndex((p) => p.model === 'poolhouse_front');
  const loose = [], held = [];
  for (let q = 0; q < vert.length; q += 11) if (Math.floor(vert[q + 10]) === of) (vert[q + 9] % 1 > 1e-3 ? loose : held).push([...vert.subarray(q, q + 3), vert[q + 9] % 1]);
  assert.ok(loose.length > 100, `${loose.length} loose points`);
  assert.ok(loose.every(([x, y, z]) => z > 0.99 && y > 0.89 && y < 0.974), 'nothing but the hem');
  const low = (x) => loose.filter((v) => Math.abs(v[0] - x) < 0.03).reduce((a, b) => (a[1] < b[1] ? a : b));
  for (let i = -4; i <= 4; i++) assert.ok(low(i * 0.108)[3] > 0.1, `scallop ${i}`);
  assert.ok(held.some(([, y, z]) => z > 0.99 && y > 0.974), 'its seam stays where it is');
});
