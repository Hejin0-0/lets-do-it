import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadProps, PLACEMENTS, SHAPES } from '../src/pool/props.js';

test('the page fetches each props file once and draws every chair whole, its feet on the ground', async () => {
  const [lo, hi] = SHAPES.chair.bounds;
  assert.ok(lo[1] >= 0 && lo[1] < .01, 'chair feet should meet the ground');
  const originalFetch = globalThis.fetch, originalDocument = globalThis.document, fetched = [];
  globalThis.document = { baseURI: 'http://localhost/' };
  globalThis.fetch = async url => {
    const file = new URL(url).pathname.split('/').at(-1);
    fetched.push(file);
    const bytes = await readFile(new URL(`../public/props/${file}`, import.meta.url));
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  try {
    const { vert } = await loadProps(), chairs = new Map(PLACEMENTS.flatMap((p, i) => p.model === 'chair' ? [[i, { n: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }]] : []));
    assert.deepEqual(fetched.sort(), ['resort.bin']);
    for (let i = 0; i < vert.length; i += 11) {
      const c = chairs.get(Math.floor(vert[i + 10])); // (what is past the point is how closed in the spot is)
      if (!c) continue;
      c.n++;
      for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], vert[i + k]); c.hi[k] = Math.max(c.hi[k], vert[i + k]); }
    }
    assert.equal(chairs.size, 3);
    for (const [i, c] of chairs) {
      assert.equal(c.n, SHAPES.chair.vertices, `chair at placement ${i}`);
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(c.lo[k] - lo[k]) < 1e-3 && Math.abs(c.hi[k] - hi[k]) < 1e-3, `chair at placement ${i}, axis ${k}`);
    }
  } finally {
    globalThis.fetch = originalFetch; globalThis.document = originalDocument;
  }
});
