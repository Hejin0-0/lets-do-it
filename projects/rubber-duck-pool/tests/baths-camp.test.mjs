import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { shelter } from '../src/baths/possessions.js';

test('the locker number remains on the visible face when the door opens', () => {
  const scene = new T.Group();
  const actors = [];
  shelter(scene, (actor) => actors.push(actor));
  const locker = actors.find((actor) => actor.id === 'shelter-locker');
  for (const fraction of [0, 0.5, 1]) {
    locker.animate(fraction);
    scene.updateMatrixWorld(true);
    const angle = -1.12 * fraction;
    const center = new T.Vector3(-0.38 + 0.42 * Math.cos(angle) + 0.027 * Math.sin(angle),
      1.13, 0.248 - 0.42 * Math.sin(angle) + 0.027 * Math.cos(angle));
    const normal = new T.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const origin = locker.root.localToWorld(center.clone().addScaledVector(normal, 0.4));
    const target = locker.root.localToWorld(center);
    const ray = new T.Raycaster(origin, target.sub(origin).normalize());
    const hit = ray.intersectObject(locker.root, true)[0];
    assert.equal(hit?.object.userData.image?.text, 'LOCKER 14',
      `locker label visible at ${fraction}: ${hit?.object.material.name ?? 'nothing'}`);
  }
});
