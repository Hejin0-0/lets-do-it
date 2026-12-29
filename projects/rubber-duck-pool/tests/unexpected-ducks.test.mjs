// The fifteen ducks: their list, their models and pictures, how often each comes, the book's two stamps for them and an
// older book's designs, what a hat may sit on, and how the renderer is told to draw them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { P } from '../src/pool/layout.js';
import { DESIGNS, HATS, COMMON, RARE, WAS, FIRST, VOICES, DUCK_FLOAT, levelAt, wearable, pickDesign, arrivalDesign } from '../src/pool/ducks.js';
import { DESIGNS as SANCTUARY_DESIGNS } from '../src/sanctuary/designs.js';
import { DUCK_SHAPE } from '../src/pool/duck-shape.js';
import { createWorld } from '../src/pool/world.js';
import { createLogbook } from '../src/pool/logbook.js';
import { COLLECTIBLES } from '../src/pool/collectibles.js';
import { buildScene, poseScene, drawDucks } from '../src/pool/scene.js';
import { RECORDINGS, VOICE_REC } from '../src/pool/sound.js';

const FLOCK = join(fileURLToPath(new URL('..', import.meta.url)), 'public', 'flock');
const N = DESIGNS.length, all = DESIGNS.map((_, i) => i);
const stats = () => ({ laps: 0, bestLap: null, slides: 0, flights: 0, seaTrips: 0, rescued: 0 });
const ducksOf = (colours) => colours.map((c, i) => ({ id: i + 1, name: `D${i}`, colour: c, hat: 0, stats: stats() }));

test('fifteen designs, ten everyday and five a surprise, each with a voice, a burst, a hop and its pictures', () => {
  assert.equal(N, 15); assert.equal(COMMON.length, 10); assert.equal(RARE.length, 5);
  assert.deepEqual([...COMMON, ...RARE].sort((a, b) => a - b), all);
  assert.ok(COMMON.includes(FIRST), 'a visit opens with an everyday duck');
  for (const d of DESIGNS) {
    assert.ok(VOICES.includes(d.voice) && RECORDINGS[VOICE_REC[d.voice]], `${d.id}: ${d.voice} is one of the twelve recordings`);
    assert.ok(['drop', 'bubble', 'heart', 'star', 'petal', 'bolt', 'spark'].includes(d.fx.shape), `${d.id}: ${d.fx.shape} is a shape fx.js draws`);
    assert.ok(d.fx.colours.length >= 2 && Number.isInteger(d.fx.n) && d.fx.n > 0 && Number.isFinite(d.fx.up) && d.hop > 0, d.id);
    for (const file of [`${d.id}.webp`, `${d.id}-skin.webp`]) assert.ok(existsSync(join(FLOCK, file)), `missing ${file}`);
  }
  assert.equal(new Set(DESIGNS.map((d) => d.label)).size, N);
});

test('the models: every design has its own run of solid triangles, the glass ones a see-through run too, all inside the file', () => {
  const [solidV, clearV] = DUCK_SHAPE.vertices, [solidI, clearI] = DUCK_SHAPE.indices;
  assert.equal(statSync(join(FLOCK, 'flock.bin')).size, (solidV + clearV) * DUCK_SHAPE.stride + (solidI + clearI) * 4);
  const raw = readFileSync(join(FLOCK, 'flock.bin')), at = (solidV + clearV) * DUCK_SHAPE.stride;
  for (const [part, verts, count, from] of [['solid', solidV, solidI, at], ['clear', clearV, clearI, at + solidI * 4]]) {
    let next = 0;
    for (const d of DESIGNS) {
      const [first, n] = DUCK_SHAPE.designs[d.id][part];
      if (!n) continue;
      assert.equal(first, next, `${d.id}: its ${part} run follows the one before`); assert.equal(n % 3, 0); next = first + n;
      for (let i = first; i < next; i += 997) assert.ok(raw.readUInt32LE(from + i * 4) < verts);
    }
    assert.equal(next, count, `the ${part} runs fill the file`);
  }
  const glass = DESIGNS.filter((d) => DUCK_SHAPE.designs[d.id].clear[1] > 0).map((d) => d.id.slice(0, 2));
  assert.deepEqual(glass, ['03', '09', '12', '13'], 'the bottle, the jelly, the helmet and the pond are seen through');
});

test('a duck floats level: its weight is over the water it pushes away, and afloat it comes to rest upright', () => {
  const { x, draft } = levelAt(DUCK_FLOAT.spheres, DUCK_FLOAT.rho);
  assert.equal(DUCK_FLOAT.com[0], x);
  assert.ok(draft > 0.035 && draft < 0.06, `it sits ${draft.toFixed(3)} deep of 0.175`);
  const W = createWorld({ seed: 3, ducks: 1, arrivals: false }), b = W.ducks[0].body;
  W.setCurrent(0); W.step(120 * 8);
  let lean = 0; for (let i = 0; i < 120 * 4; i++) { W.step(1); const [qx, , qz] = b.q; lean += (1 - 2 * (qx * qx + qz * qz)) / (120 * 4); }
  assert.ok(lean > 0.985, `its upright leans ${(Math.acos(lean) * 57.3).toFixed(1)} degrees on average`);
});

test('seeded odds: a surprise comes 1 time in 4, each design as often as the others of its kind, in pickDesign, spawn and mixUp', () => {
  const R = P.rng(20261114), T = 60000, counts = new Array(N).fill(0);
  for (let i = 0; i < T; i++) counts[pickDesign(R)]++;
  for (const i of COMMON) assert.ok(Math.abs(counts[i] / T - 0.075) < 0.006, `${DESIGNS[i].id} ${counts[i] / T}`);
  for (const i of RARE) assert.ok(Math.abs(counts[i] / T - 0.05) < 0.006, `${DESIGNS[i].id} ${counts[i] / T}`);
  const spawn = new Array(N).fill(0), mix = new Array(N).fill(0);
  for (let seed = 1; seed <= 80; seed++) {
    const W = createWorld({ seed, ducks: 40, arrivals: false });
    assert.deepEqual(new Set(W.ducks.slice(0, 10).map((d) => d.colour)), new Set(COMMON), 'the first ten are the everyday ones');
    for (const d of W.ducks.slice(10)) spawn[d.colour]++;
    W.mixUp(); for (const d of W.ducks) mix[d.colour]++;
  }
  const share = (c) => RARE.reduce((s, i) => s + c[i], 0) / c.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(share(spawn) - 0.25) < 0.03, `spawn ${share(spawn)}`); assert.ok(Math.abs(share(mix) - 0.25) < 0.025, `mixUp ${share(mix)}`);
  const W = createWorld({ seed: 3, ducks: 2, arrivals: false });
  for (const c of all) { W.selected = W.ducks[0]; W.setColour(c); assert.equal(W.ducks[0].colour, c); W.selected = null; W.setColour(c); assert.equal(W.next.colour, c); }
});

test('arrivals: always a design not in the pools yet, a surprise 1 time in 4 while both kinds are missing, none once all fifteen are there', () => {
  const R = P.rng(7), rare = new Set(RARE); let odd = 0, n = 0;
  for (let k = 0; k < 20000; k++) {
    const here = new Set(all.filter(() => R() < 0.4));
    if (COMMON.every((i) => here.has(i)) || RARE.every((i) => here.has(i))) continue;
    const c = arrivalDesign(R, here); n++;
    assert.ok(Number.isInteger(c) && !here.has(c), `arrived ${c}, already here`); if (rare.has(c)) odd++;
  }
  assert.ok(Math.abs(odd / n - 0.25) < 0.015, `surprises ${odd / n}`);
  assert.ok(rare.has(arrivalDesign(R, new Set(COMMON))), 'the everyday ones all here: a surprise');
  assert.ok(COMMON.includes(arrivalDesign(R, new Set(RARE))), 'the surprises all here: an everyday one');
  assert.equal(arrivalDesign(R, new Set(all)), null, 'all here: no more arrivals');
});

test('older books load with nothing lost: the designs of twelve or twenty-four are kept as those that took their place', () => {
  const store = (v) => ({ value: v, getItem() { return this.value; }, setItem(_, x) { this.value = x; } });
  for (const old of [12, 24]) {
    const designs = Array.from({ length: old }, (_, i) => (i % 3 ? i + 1 : null));
    const s = store(JSON.stringify({ version: 3, pages: Object.fromEntries(COLLECTIBLES.map(({ id }, i) => [id, i === 0 ? { at: 12.5, date: Date.UTC(2026, 10, 5) } : null])),
      pool: [COLLECTIBLES[0].id], designs, hats: [true, false, true, false, false, true, false], stamps: Array.from({ length: 13 }, (_, i) => (i === 0 ? 4 : null)), records: { bestLap: 24.5, mostLaps: 6, racesWon: 2 } }));
    const b = createLogbook(s);
    assert.equal(b.designs.length, N);
    for (const to of all) { const met = designs.filter((t, i) => WAS[i] === to && t !== null); assert.equal(b.designs[to].first, met.length ? Math.min(...met) : null, `${old}: ${DESIGNS[to].id}`); }
    assert.equal(b.found(COLLECTIBLES[0].id), true); assert.deepEqual(b.inPool, [COLLECTIBLES[0].id]); assert.equal(b.stamps[0].at, 4);
    assert.deepEqual(b.records, { bestLap: 24.5, mostLaps: 6, racesWon: 2 });
  }
  assert.equal(WAS.length, SANCTUARY_DESIGNS.length, 'map 2 still goes by its own twenty-four: each has a duck here');
  assert.ok(WAS.every((i) => i in DESIGNS));
});

test('two stamps for meeting them: the ten everyday ducks, the five surprises', () => {
  const b = createLogbook(null), w = { time: 20, day: { hour: 12 }, ducks: ducksOf(COMMON.slice(0, 9)) }, stamp = (id) => b.stamps.find((x) => x.id === id);
  b.observe(w, []); assert.equal(stamp('all-designs').earned, false);
  w.time = 25; w.ducks = ducksOf(COMMON.slice(9)); b.observe(w, []); assert.equal(stamp('all-designs').at, 25); assert.equal(stamp('all-unexpected').earned, false);
  w.time = 30; w.ducks = ducksOf(RARE.slice(0, 4)); b.observe(w, []); assert.equal(stamp('all-unexpected').earned, false);
  w.time = 35; w.ducks = ducksOf(RARE.slice(4)); b.observe(w, []); assert.equal(stamp('all-unexpected').at, 35);
});

test('a duck with something on its head takes no hat that sits there, but wears shades and a bow tie', () => {
  const hat = (id) => HATS.findIndex((h) => h.id === id);
  DESIGNS.forEach((d, i) => {
    assert.equal(wearable(i, hat('crown')), d.crest ? 0 : hat('crown'), d.id);
    assert.equal(wearable(i, hat('bowtie')), hat('bowtie'), d.id);
    if (d.crest) assert.ok(DUCK_SHAPE.designs[d.id].top > 0.17, `${d.id}: something stands on its head`);
  });
});

test('poseScene orders the ducks by design, and drawDucks draws each design there once for its solid parts and once for its glass', () => {
  const W = createWorld({ seed: 7, ducks: 10, arrivals: false }), { parts } = buildScene(), buf = new Float32Array(parts.duckBase + 40 * 16);
  const colours = [12, 2, 8, 12, 4, 4, 8, 14, 0, 8]; W.ducks.forEach((d, i) => { d.colour = colours[i]; d.hat = 0; });
  const n = poseScene(buf, parts, W), sorted = colours.slice().sort((a, b) => a - b);
  assert.equal(n, 10); assert.deepEqual(sorted.map((_, i) => buf[parts.duckBase + 16 * i + 12]), sorted);
  assert.deepEqual(parts.duckRuns.map((r) => [r.colour, r.firstInstance, r.count]), [[0, 0, 1], [2, 1, 1], [4, 2, 2], [8, 4, 3], [12, 7, 2], [14, 9, 1]]);
  const drawn = (part) => { const calls = []; drawDucks({ drawIndexed: (...a) => calls.push(a) }, { duckRuns: parts.duckRuns }, part); return calls; };
  const want = (part) => parts.duckRuns.map((r) => { const [first, count] = DUCK_SHAPE.designs[DESIGNS[r.colour].id][part]; return [count, r.count, first, 0, r.firstInstance]; }).filter(([c]) => c > 0);
  assert.deepEqual(drawn('solid'), want('solid')); assert.equal(want('solid').length, 6);
  assert.deepEqual(drawn('clear'), want('clear')); assert.equal(want('clear').length, 3);
});
