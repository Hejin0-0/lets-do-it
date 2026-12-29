// The sea's foam follows what stands in it (shore.js): each rock and jetty post is cut at the sea's level, and the picture
// says how far each place on the water is from the nearest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { P } from '../src/pool/layout.js';
import { JETTY } from '../src/pool/island.js';
import { PLACEMENTS, loadProps } from '../src/pool/props.js';
import { SHORE, cutAt, shoreField } from '../src/pool/shore.js';

const read = (field, x, z) => field[Math.floor((z - SHORE.z) / SHORE.w * SHORE.n) * SHORE.n + Math.floor((x - SHORE.x) / SHORE.w * SHORE.n)] / 255 * SHORE.reach;

test('the picture gives the distance to the nearest cut, up to its reach', () => {
  const f = shoreField([[0, 0, 1, 0]]), texel = SHORE.w / SHORE.n;
  assert.ok(read(f, 0.5, 0) < texel);
  for (const [x, z, d] of [[0.5, 0.2, 0.2], [0.5, -0.3, 0.3], [1.15, 0, 0.15], [-0.15, 0.2, 0.25]]) assert.ok(Math.abs(read(f, x, z) - d) < texel * 1.5, `${x}, ${z}: ${read(f, x, z)}, not ${d}`);
  assert.equal(read(f, 0.5, 1), SHORE.reach);
});

test('what stands in the sea is cut there; the courtyard is not', async () => {
  globalThis.document ??= { baseURI: new URL('../public/', import.meta.url).href };
  const was = globalThis.fetch; globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  let f; try { f = shoreField(cutAt(P.SEA, await loadProps())); } finally { globalThis.fetch = was; }
  const near = (x, z, r) => { let d = 9; for (let a = 0; a < 24; a++) for (let q = 0; q <= r; q += 0.02) d = Math.min(d, read(f, x + q * Math.cos(a * Math.PI / 12), z + q * Math.sin(a * Math.PI / 12))); return d; };
  assert.ok(near(JETTY.x0 + 2.5, JETTY.z, 0.9) < 0.03, 'the jetty has no line round its posts');
  const rocks = PLACEMENTS.filter((p) => /rock|boulder/.test(p.model) && p.at && Math.abs(p.at[1] - P.SEA) < 0.1);
  assert.ok(rocks.length > 3, 'rocks stand in the sea');
  for (const p of rocks) assert.ok(near(p.at[0], p.at[2], 1.2) < 0.03, `${p.model} at ${p.at} has no line round it`);
  assert.equal(read(f, 0, 0), SHORE.reach, 'nothing in the courtyard is cut');
  assert.ok(f.some((v) => v === 0) && f.reduce((n, v) => n + (v < 255), 0) < f.length * 0.25);
});
