import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { castSky, openSides } from '../src/sanctuary/backroom.js';
import { CELL, SIZE } from '../src/sanctuary/sky-cells.js';
import { FROM, layCells } from '../src/sanctuary/skylight.js';

const cell = (x, y, z) => { const [i, j, k] = [x, y, z].map((v, n) => Math.floor((v - FROM[n]) / CELL)); return ((k * SIZE[1] + j) * SIZE[0] + i) * 4; };

test('a place under a roof sees less sky than one in the open, and the sides of the block are open', () => {
  const root = new THREE.Group(), slab = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial()); m.position.set(x, y, z); m.castShadow = true; root.add(m); };
  slab(8, 0.4, 8, 0, 3, 5); // a roof
  slab(0.4, 6, 30, FROM[0] + 1.5, 0, 5); // a wall by the block's own side
  const sky = castSky(layCells(root)), roofed = sky[cell(0, 1, 5) + 3], open = sky[cell(12, 1, 5) + 3];
  assert.ok(roofed < open * 0.6, `under the roof ${roofed}, in the open ${open}`);
  const side = cell(FROM[0] + 0.1, 0, 5); assert.ok(sky[side + 3] < 0.9, 'the wall shades the side before it is opened');
  openSides(sky);
  assert.deepEqual([...sky.slice(side, side + 4)], [0, 0.5, 0, 1]);
  assert.equal(sky[cell(0, 1, 5) + 3], roofed, 'the middle is left as it was');
});
