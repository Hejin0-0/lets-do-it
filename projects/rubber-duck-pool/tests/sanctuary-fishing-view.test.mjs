import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BOBBER_REST_POS, FISHING_VIEW } from '../src/sanctuary/drama-vfx.js';
import { seaLevel } from '../src/sanctuary/tsl-shaders.js';

const FLOAT_R = 0.16, NARROWEST = 0.80;
// the top of the words over the bottom row, as the page lays them out (px); in the first two with the bite's gauge up
for (const [w, h, words] of [[1440, 860, 763], [390, 844, 730], [667, 375, 302]]) {
  test(`the float at rest is well above the words at ${w}x${h}, in any swell`, () => {
    const cam = new THREE.PerspectiveCamera(FISHING_VIEW.fov, w / h, 0.1, 200);
    cam.zoom = Math.min(1, cam.aspect / NARROWEST); cam.position.copy(FISHING_VIEW.pos); cam.lookAt(FISHING_VIEW.target);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    let foot = 0;
    for (let t = 0; t < 60; t += 0.25) {
      const { x, z } = BOBBER_REST_POS;
      foot = Math.max(foot, (1 - new THREE.Vector3(x, seaLevel(x, z, t), z - FLOAT_R).project(cam).y) / 2 * h);
    }
    assert.ok(words - foot >= 0.08 * h, `its foot is at ${foot.toFixed(0)} px, the words begin at ${words} px`);
  });
}
