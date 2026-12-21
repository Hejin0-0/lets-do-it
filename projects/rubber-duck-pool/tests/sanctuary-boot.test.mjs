import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runChunkedBoot } from '../src/sanctuary/chunk-boot.js';

test('chunked sanctuary boot renders core immediately while a secondary chunk is slow', async () => {
  let rendererReady = false;
  let coreDrawn = 0;
  let releaseSlow = null;
  const slowGate = new Promise((resolve) => { releaseSlow = resolve; });

  const bootPromise = runChunkedBoot({
    initRenderer: async () => {},
    coreSpec: { id: 'core', path: 'chunk_01_core.glb' },
    restSpecs: [
      { id: 'onsen', path: 'chunk_02_onsen.glb' },
      { id: 'stations', path: 'chunk_04_stations.glb' },
    ],
    loadChunk: async (spec) => {
      if (spec.id === 'stations') await slowGate;
      return { gltf: { scene: { name: spec.id } }, ms: 12 };
    },
    onCoreReady: () => {
      rendererReady = true;
    },
    onChunkLoaded: () => {},
    onFinalize: () => {},
  });

  // Yield microtasks so core resolves while stations is still pending
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.equal(rendererReady, true, 'renderer must be ready to draw core before slow chunks resolve');
  if (rendererReady) coreDrawn += 1;
  assert.equal(coreDrawn, 1);

  releaseSlow();
  const result = await bootPromise;
  assert.equal(result.ok, true);
  assert.deepEqual(result.loadedChunks, ['core', 'onsen', 'stations']);
  assert.deepEqual(result.failedChunks, []);
});

test('chunked sanctuary boot survives a rejecting secondary chunk without blanking or halting', async () => {
  let rendererReady = false;
  let finalized = false;
  const loaded = [];
  const errors = [];

  const result = await runChunkedBoot({
    initRenderer: async () => {},
    coreSpec: { id: 'core', path: 'chunk_01_core.glb' },
    restSpecs: [
      { id: 'onsen', path: 'chunk_02_onsen.glb' },
      { id: 'book', path: 'chunk_03_book.glb' },
      { id: 'stations', path: 'chunk_04_stations.glb' },
    ],
    loadChunk: async (spec) => {
      if (spec.id === 'stations') throw new Error('HTTP 404 chunk_04_stations.glb');
      return { gltf: { scene: { name: spec.id } }, ms: 10 };
    },
    onCoreReady: () => {
      rendererReady = true;
    },
    onChunkLoaded: (spec) => {
      loaded.push(spec.id);
    },
    onChunkError: (spec, err) => {
      errors.push({ id: spec.id, message: err.message });
    },
    onFinalize: ({ loadedChunks, failedChunks }) => {
      finalized = true;
      assert.ok(loadedChunks.includes('core'));
      assert.equal(failedChunks.length, 1);
    },
  });

  assert.equal(rendererReady, true, 'core must stay ready and rendering when a secondary chunk rejects');
  assert.equal(finalized, true, 'finalization must still run after secondary chunk failure');
  assert.equal(result.coreReady, true);
  assert.equal(result.ok, false);
  assert.deepEqual(loaded, ['onsen', 'book']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].id, 'stations');
});

test('sanctuary animate loop does not gate rendering behind full secondary-chunk completion', () => {
  const src = readFileSync(new URL('../src/sanctuary/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /bootLoopActive/, 'animate() must not gate on bootLoopActive');
  assert.match(src, /function animate\(now\)\s*\{\s*requestAnimationFrame\(animate\);\s*if\s*\(!rendererReady\)\s*return;/);
});
