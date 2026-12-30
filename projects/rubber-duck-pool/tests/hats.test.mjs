import { test } from 'node:test';
import assert from 'node:assert/strict';
import { A } from '@lid/diorama/parts.js';
import { readFileSync } from 'node:fs';
import { HATS, PROPELLER, DESIGNS, wearable, arrivalHat } from '../src/pool/ducks.js';
import { HAT_RANGES, BLADES, hatMesh, headTransform, bladeTransform } from '../src/pool/hats.js';
import { DUCK_SHAPE } from '../src/pool/duck-shape.js';
import { decodeProps } from '../src/pool/props.js';
import { RESORT_SHAPES } from '../src/pool/resort-shapes.js';
import { P } from '../src/pool/layout.js';
import { createWorld } from '../src/pool/world.js';
import * as sceneMod from '../src/pool/scene.js';
import { buildScene, poseScene } from '../src/pool/scene.js';
import * as rendererMod from '../src/pool/renderer.js';
import { duckBase, fxBase, propBase } from '../src/pool/renderer.js';
import { habit } from '../src/pool/habits.js';
import { daylight } from '../src/pool/daylight.js';

const pack = readFileSync(new URL('../public/props/resort.bin', import.meta.url)), { V, I } = decodeProps(pack.buffer.slice(pack.byteOffset, pack.byteOffset + pack.length), RESORT_SHAPES);
const mesh = hatMesh(Object.fromEntries(Object.entries(RESORT_SHAPES.models).map(([k, m]) => [k, { ...m, V, I }]))), R = 0.0525;   // tools/resort/hats.py: the head they are made about
const points = ({ firstIndex, indexCount }) => Array.from({ length: indexCount }, (_, k) => mesh.vert.subarray(10 * mesh.index[firstIndex + k], 10 * mesh.index[firstIndex + k] + 3));

test('the hats and the blades share one mesh, each in a stretch of its index of its own, in the order of HATS', () => {
  assert.equal(HAT_RANGES.length, HATS.length); assert.deepEqual(HAT_RANGES[0], { id: 'none', firstIndex: 0, indexCount: 0 });
  let at = 0;
  for (const r of [...HAT_RANGES.slice(1), BLADES]) { assert.equal(r.firstIndex, at, r.id); assert.ok(r.indexCount > 0 && r.indexCount % 3 === 0, r.id); at += r.indexCount; }
  assert.equal(at, mesh.index.length); assert.ok(at / 3 < 40000, `${at / 3} triangles`);
  assert.deepEqual(HAT_RANGES.map((r) => r.id), HATS.map((h) => h.id));
});

test('each hat keeps to the head it is made about: it touches it, and what stands on top stands clear of the eyes and the bill', () => {
  for (const r of HAT_RANGES.slice(1)) {
    const ps = points(r), near = Math.min(...ps.map(([x, y, z]) => Math.abs(Math.hypot(x, y, z) - R)));
    assert.ok(near < 0.003, `${r.id}: ${(near * 1000).toFixed(1)} mm off the head`);
    if (['tophat', 'crown', 'pirate', 'propeller'].includes(r.id)) assert.ok(ps.every(([x, y, z]) => !(x > 0.03 && y < 0.018 && Math.abs(z) < 0.045)), `${r.id} over the eyes`);
  }
  const top = Math.max(...points(HAT_RANGES[PROPELLER]).map(([x, y]) => -Math.sin(0.2) * x + Math.cos(0.2) * y));
  const hub = bladeTransform(A.id(), 0.7); assert.ok(Math.abs(Math.hypot(hub[3], hub[7]) - 0.0705) < 1e-9 && Math.abs(top - 0.0705) < 0.002, 'the blades turn at the top of the stem');
});

test('a duck that comes along has a hat on one time in three: one it can wear, and no other duck has on', () => {
  const R0 = P.rng(5), n = 6000; let some = 0;
  for (let k = 0; k < n; k++) {
    const colour = k % DESIGNS.length, worn = new Set([1, 4, PROPELLER]), h = arrivalHat(R0, colour, worn);
    if (h) { some++; assert.ok(!worn.has(h)); assert.equal(wearable(colour, h), h); }
  }
  assert.ok(Math.abs(some / n - 1 / 3) < 0.03, `${some} of ${n}`);
  assert.equal(arrivalHat(() => 0, 0, new Set(HATS.map((_, i) => i))), 0, 'none left to wear');
});

test('poseScene writes hat instances ordered by hat with head transforms, spun blade transforms for propellers, and nothing for bare ducks', () => {
  const { drawHats } = sceneMod;
  const { HAT_FLOATS = 12, instFloats } = rendererMod;
  const W = createWorld({ seed: 11, ducks: 8, arrivals: false });
  W.step(30);
  const { mesh, parts } = buildScene();
  assert.ok(Number.isInteger(parts.hatBase) && typeof instFloats === 'function', 'buildScene must set parts.hatBase and renderer.js must export instFloats');
  const buf = new Float32Array(instFloats(mesh));
  buf.fill(-999, parts.hatBase);

  // Assign mixed hats out of order:
  // 0: bare (none), 1: crown (3), 2: party (1), 3: propeller (8, spin 1.35),
  // 4: bare (none), 5: crown (3), 6: tophat (2), 7: pirate (7)
  const setup = [
    { hat: 0, spin: 0 },
    { hat: 3, spin: 0 },
    { hat: 1, spin: 0 },
    { hat: PROPELLER, spin: 1.35 },
    { hat: 0, spin: 0 },
    { hat: 3, spin: 0 },
    { hat: 2, spin: 0 },
    { hat: 7, spin: 0 },
  ];
  W.ducks.forEach((d, i) => {
    d.hat = setup[i].hat;
    d.spin = setup[i].spin;
  });

  // the duck as drawn: its body's transform, and its design's habit (habits.js) where it has one; the hat sits on that
  const bodyM = (d) => habit(d, A.q(d.body.q, W.floaters.origin(d.body, [0, 0, 0]), 1), W, daylight(W.day.hour));
  const n = poseScene(buf, parts, W);
  assert.equal(n, 8);

  // Expected hatted ducks ordered by hat:
  // instance 0: duck 2 (hat 1, party)
  // instance 1: duck 6 (hat 2, tophat)
  // instance 2: duck 1 (hat 3, crown)
  // instance 3: duck 5 (hat 3, crown)
  // instance 4: duck 7 (hat 7, pirate)
  // instance 5: duck 3 (hat 8, propeller cap — unspun head transform)
  // instance 6: duck 3 blades (spun blade transform)
  const expectedOrder = [W.ducks[2], W.ducks[6], W.ducks[1], W.ducks[5], W.ducks[7], W.ducks[3]];
  for (let i = 0; i < expectedOrder.length; i++) {
    const d = expectedOrder[i];
    const m = bodyM(d);
    const [x, y, r] = DUCK_SHAPE.designs[DESIGNS[d.colour].id].head, expectedH = A.mul(m, A.t(x, y, 0), A.s(r / 0.0525));
    assert.deepEqual(expectedH, headTransform(m, d.colour));
    const at = parts.hatBase + HAT_FLOATS * i;
    for (let k = 0; k < 12; k++) {
      assert.ok(Math.abs(buf[at + k] - expectedH[k]) < 1e-6, `instance ${i} float ${k} must equal duck ${d.id} head transform`);
    }
  }

  // Instance 6 holds the spun blade transform for duck 3 (hat === PROPELLER, spin === 1.35)
  const propDuck = W.ducks[3];
  const propHead = headTransform(bodyM(propDuck), propDuck.colour);
  const expectedBlades = bladeTransform(propHead, 1.35);
  const bladeAt = parts.hatBase + HAT_FLOATS * 6;
  let differsFromUnspun = false;
  for (let k = 0; k < 12; k++) {
    assert.ok(Math.abs(buf[bladeAt + k] - expectedBlades[k]) < 1e-6, `blade instance float ${k} must equal spun blade transform`);
    if (Math.abs(expectedBlades[k] - propHead[k]) > 1e-3) differsFromUnspun = true;
  }
  assert.ok(differsFromUnspun, 'spun blade transform must differ from unspun head transform');

  // Bare ducks (0 and 4) wrote nothing: everything past the 6 hat + 1 blade = 7 instances is untouched
  const afterAt = parts.hatBase + HAT_FLOATS * 7;
  for (let k = 0; k < 24; k++) {
    assert.equal(buf[afterAt + k], -999, `float at +${k} past the 7 written instances must remain untouched`);
  }

  // Verify hatRuns: 5 hat runs (1, 2, 3x2, 7, 8) + 1 blades run
  assert.deepEqual(parts.hatRuns, [
    { hat: 1, id: 'party', firstInstance: 0, count: 1, firstIndex: HAT_RANGES[1].firstIndex, indexCount: HAT_RANGES[1].indexCount },
    { hat: 2, id: 'tophat', firstInstance: 1, count: 1, firstIndex: HAT_RANGES[2].firstIndex, indexCount: HAT_RANGES[2].indexCount },
    { hat: 3, id: 'crown', firstInstance: 2, count: 2, firstIndex: HAT_RANGES[3].firstIndex, indexCount: HAT_RANGES[3].indexCount },
    { hat: 7, id: 'pirate', firstInstance: 4, count: 1, firstIndex: HAT_RANGES[7].firstIndex, indexCount: HAT_RANGES[7].indexCount },
    { hat: PROPELLER, id: 'propeller', firstInstance: 5, count: 1, firstIndex: HAT_RANGES[PROPELLER].firstIndex, indexCount: HAT_RANGES[PROPELLER].indexCount },
    { hat: PROPELLER, id: 'blades', blades: true, firstInstance: 6, count: 1, firstIndex: BLADES.firstIndex, indexCount: BLADES.indexCount },
  ]);

  // Verify drawHats issues one drawIndexed per hat kind present plus one for the blades
  const draws = [];
  const pass = {
    drawIndexed(indexCount, instanceCount, firstIndex = 0, baseVertex = 0, firstInstance = 0) {
      draws.push({ indexCount, instanceCount, firstIndex, baseVertex, firstInstance });
    },
  };
  drawHats(pass, { hatRuns: parts.hatRuns });
  assert.deepEqual(draws, [
    { indexCount: HAT_RANGES[1].indexCount, instanceCount: 1, firstIndex: HAT_RANGES[1].firstIndex, baseVertex: 0, firstInstance: 0 },
    { indexCount: HAT_RANGES[2].indexCount, instanceCount: 1, firstIndex: HAT_RANGES[2].firstIndex, baseVertex: 0, firstInstance: 1 },
    { indexCount: HAT_RANGES[3].indexCount, instanceCount: 2, firstIndex: HAT_RANGES[3].firstIndex, baseVertex: 0, firstInstance: 2 },
    { indexCount: HAT_RANGES[7].indexCount, instanceCount: 1, firstIndex: HAT_RANGES[7].firstIndex, baseVertex: 0, firstInstance: 4 },
    { indexCount: HAT_RANGES[PROPELLER].indexCount, instanceCount: 1, firstIndex: HAT_RANGES[PROPELLER].firstIndex, baseVertex: 0, firstInstance: 5 },
    { indexCount: BLADES.indexCount, instanceCount: 1, firstIndex: BLADES.firstIndex, baseVertex: 0, firstInstance: 6 },
  ]);
});

test('when no ducks wear a hat, poseScene writes nothing to the hat region and drawHats issues no draws; instance helpers match', () => {
  const { drawHats } = sceneMod;
  const { hatBase, instFloats } = rendererMod;
  const W = createWorld({ seed: 5, ducks: 6, arrivals: false });
  for (const d of W.ducks) d.hat = 0;
  const { mesh, parts } = buildScene();
  assert.equal(parts.duckBase, duckBase(mesh));
  assert.equal(typeof hatBase, 'function');
  assert.equal(parts.hatBase, hatBase(mesh));
  assert.ok(hatBase(mesh) > duckBase(mesh));
  assert.ok(fxBase(mesh) > hatBase(mesh));
  assert.ok(propBase(mesh) > fxBase(mesh));
  assert.ok(instFloats(mesh) > propBase(mesh));

  const buf = new Float32Array(instFloats(mesh));
  buf.fill(-777, parts.hatBase, fxBase(mesh));
  poseScene(buf, parts, W);

  assert.deepEqual(parts.hatRuns, []);
  for (let i = parts.hatBase; i < fxBase(mesh); i++) {
    assert.equal(buf[i], -777, `hat region float ${i} must not be touched when no duck wears a hat`);
  }

  const draws = [];
  drawHats({ drawIndexed: (...args) => draws.push(args) }, { hatRuns: parts.hatRuns });
  assert.equal(draws.length, 0);
});
