import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { SURFACES, applyScans, createScanLoader, scansFor } from '../src/sanctuary/scan-surfaces.js';

const DIR = new URL('../public/sanctuary/', import.meta.url);
const CHUNKS = { core: 'chunk_01_core', onsen: 'chunk_02_onsen', book: 'chunk_03_book', stations: 'chunk_04_stations' };

function materialNames(chunk) {
  const glb = fs.readFileSync(new URL(`chunks/${CHUNKS[chunk]}.glb`, DIR));
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))).materials.map((m) => m.name);
}

const mesh = (name, color = 0xffffff) =>
  new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name, color }));
const pair = () => ({ color: new THREE.Texture(), normal: new THREE.Texture() });

test('every scanned surface names a material its chunks really have, and both its images are shipped', () => {
  for (const s of SURFACES) {
    for (const chunk of s.chunks) {
      assert.ok(materialNames(chunk).some((n) => n.startsWith(s.match)), `${s.match} is not in the ${chunk} chunk`);
    }
    for (const map of ['color', 'normal']) assert.ok(fs.existsSync(new URL(`scans/${s.scan}-${map}.webp`, DIR)), `${s.scan}-${map}`);
  }
});

test('a scan covers its own surface, at its own scale, and leaves the others alone', () => {
  const root = new THREE.Group();
  const wall = mesh('M_Basalt_PBR__CE_terraces'), lantern = mesh('M_Basalt_PBR'), brick = mesh('M_Brick_PBR');
  root.add(wall, lantern, brick);
  const scans = { 'stone-blocks': pair(), 'stone-plain': pair() };
  assert.equal(applyScans(root, scans), 2);
  assert.equal(wall.material.map.source, scans['stone-blocks'].color.source);
  assert.equal(lantern.material.map.source, scans['stone-plain'].color.source);
  assert.notEqual(wall.material.map.repeat.x, lantern.material.map.repeat.x);
  assert.ok(wall.material.normalMap);
  assert.equal(brick.material.map, null);
});

test('a surface whose scan did not load stays as authored', () => {
  const pot = mesh('M_Terracotta', 0x884422);
  assert.equal(applyScans(pot, { terracotta: null }), 0);
  assert.equal(pot.material.map, null);
  assert.equal(pot.material.color.getHex(), 0x884422);
});

test('a scan that fails or never answers cannot hold a chunk back', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const failing = createScanLoader((p) => p, { loader: { loadAsync: async () => { throw new Error('404'); } } });
  const hanging = createScanLoader((p) => p, { loader: { loadAsync: () => new Promise(() => {}) }, timeoutMs: 5 });
  for (const load of [failing, hanging]) {
    const scans = await load('core');
    assert.deepEqual(Object.keys(scans), scansFor('core'));
    assert.ok(Object.values(scans).every((s) => s === null));
  }
});

test('chunks that share a scan download it once', async () => {
  const asked = [];
  const load = createScanLoader((p) => p, { loader: { loadAsync: async (url) => (asked.push(url), new THREE.Texture()) } });
  await Promise.all(Object.keys(CHUNKS).map(load));
  assert.equal(asked.length, new Set(asked).size);
});
