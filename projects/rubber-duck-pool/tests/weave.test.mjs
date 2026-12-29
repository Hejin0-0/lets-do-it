import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { weave, unweave, isWoven, unpack } from '../src/pool/weave.js';
import { DUCK_SHAPE } from '../src/pool/duck-shape.js';

const whole = (u) => u.buffer.slice(u.byteOffset, u.byteOffset + u.length), sum = (a) => a.reduce((x, y) => x + y, 0);
const file = whole(readFileSync(new URL('../public/flock/flock.bin', import.meta.url)));
const shape = { stride: DUCK_SHAPE.stride, vertices: sum(DUCK_SHAPE.vertices), indices: sum(DUCK_SHAPE.indices) };

test('a woven mesh comes back: every index and byte the same, every place within 0.02 mm, and smaller than gzip alone makes it', async () => {
  const sent = gzipSync(weave(file, shape)), back = await unpack(whole(sent), shape);
  const a = new DataView(file), b = new DataView(back), at = shape.vertices * shape.stride;
  assert.equal(back.byteLength, file.byteLength);
  assert.ok(Buffer.from(file, at).equals(Buffer.from(back, at)), 'indices');
  let off = 0, other = 0;
  for (let q = 0; q < shape.vertices; q++) {
    for (let k = 0; k < 12; k += 4) off = Math.max(off, Math.abs(a.getFloat32(q * shape.stride + k, true) - b.getFloat32(q * shape.stride + k, true)));
    for (let k = 12; k < shape.stride; k++) if (a.getUint8(q * shape.stride + k) !== b.getUint8(q * shape.stride + k)) other++;
  }
  assert.ok(off < 1e-5, `a place is ${off} off`);
  assert.equal(other, 0);
  assert.ok(sent.length < gzipSync(Buffer.from(file)).length * 0.85);
});
test('a file that is not packed is left as it is', async () => {
  assert.equal(await unpack(file, shape), file);
  assert.ok(!isWoven(file, shape));
});
test('steps down and up, and far apart, survive', () => {
  const s = { vertices: 3, stride: 16, indices: 3 }, bin = new ArrayBuffer(60), D = new DataView(bin);
  [[-60.5, 0, 60.5], [60.5, -0.25, -60.5], [0, 7, 0]].forEach((p, q) => { p.forEach((v, k) => D.setFloat32(q * 16 + 4 * k, v, true)); D.setUint32(q * 16 + 12, 0xff0001fe >>> q, true); });
  [2, 0, 1].forEach((v, i) => D.setUint32(48 + 4 * i, v, true));
  assert.deepEqual(new Uint8Array(unweave(weave(bin, s).buffer, s)), new Uint8Array(bin));
});
