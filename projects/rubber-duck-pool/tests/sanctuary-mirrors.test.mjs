// The pools' mirrors (surroundings.js) are dear to draw: they take turns, and stand aside in the frames that draw the shadows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { shareMirrors } from '../src/sanctuary/surroundings.js';

const eye = (x = 0, yaw = 0) => { const c = new THREE.PerspectiveCamera(50, 1.6, 0.1, 100); c.coordinateSystem = THREE.WebGPUCoordinateSystem; c.position.x = x; c.rotation.y = yaw; c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; };
const mirror = (z, from) => ({ reach: new THREE.Sphere(new THREE.Vector3(0, 0, z), 2), reflector: { due: false }, from: from.matrixWorld.clone() });
const due = (...m) => m.map((q) => q.reflector.due);

test('two mirrors in view are drawn by turns, neither while the shadows are, and one out of view never', () => {
  const at = eye(), a = mirror(-10, at), b = mirror(-15, at), behind = mirror(10, at), all = [a, behind, b];
  const turns = [0, null, 1, null, 2].map((turn) => { shareMirrors(all, at, turn); return due(...all); });
  assert.deepEqual(turns, [[true, false, false], [false, false, false], [false, false, true], [false, false, false], [true, false, false]]);
});

test('a mirror drawn from quite another place is drawn at once, whoever\'s turn it is; one a step away waits', () => {
  const was = eye(), a = mirror(-10, was);
  shareMirrors([a], eye(0.3, 0.05), null); assert.deepEqual(due(a), [false]);
  shareMirrors([a], eye(0.6), null); assert.deepEqual(due(a), [true]);
  shareMirrors([a], eye(0, 0.15), null); assert.deepEqual(due(a), [true]);
});

test('an eye set down elsewhere this very frame is where it now is: a mirror that comes into its view is drawn at once', () => {
  const at = eye(), a = mirror(10, at);   // behind it
  shareMirrors([a], at, null); assert.deepEqual(due(a), [false]);
  at.rotation.y = Math.PI;
  shareMirrors([a], at, null); assert.deepEqual(due(a), [true]);
});
