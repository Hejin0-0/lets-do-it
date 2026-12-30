// The palms as the page reads them: broad leaves with side veins for the shader to draw, bark of its own stuff all the way
// up, a foot that goes into the sand, and no more triangles than the palms before them had.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESORT_SHAPES as S } from '../src/pool/resort-shapes.js';
import { decodeProps } from '../src/pool/props.js';

const LEAF = 5, BARK = 24, MOST = { palm: 26460, palm2: 22044, palm3: 24620 };
const bin = readFileSync(new URL('../public/props/resort.bin', import.meta.url)), { V, H } = decodeProps(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), S);

for (const [name, most] of Object.entries(MOST)) test(`${name}: veined leaves, a trunk of bark, a foot in the sand`, () => {
  const m = S.models[name], of = (kind) => Array.from({ length: m.vertices }, (_, i) => m.vertex + i).filter((i) => V[i * 10 + 9] === kind);
  const veins = of(LEAF).map((i) => H[i] / 8), bark = of(BARK).map((i) => V[i * 10 + 1]), top = m.bounds[1][1];
  assert.ok(veins.length > 1000 && veins.filter((v) => v > 20).length > veins.length / 8, 'its fronds have more than twenty side veins');
  assert.ok(Math.min(...bark) < -0.02 && Math.max(...bark) > 0.6 * top, `bark from ${Math.min(...bark).toFixed(3)} to ${Math.max(...bark).toFixed(2)} of ${top.toFixed(2)}`);
  assert.ok(m.indices / 3 <= most, `${m.indices / 3} triangles`);
});
