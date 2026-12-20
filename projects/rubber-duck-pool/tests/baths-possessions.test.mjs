import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { shelter, infirmary } from '../src/baths/possessions.js';

function scene() {
  const root = new T.Group();
  const actors = [];
  shelter(root, (actor) => actors.push(actor));
  infirmary(root, (actor) => actors.push(actor));
  root.updateMatrixWorld(true);
  return { root, actors, byId: Object.fromEntries(actors.map((actor) => [actor.id, actor])) };
}

function visibleGeometry(actor) {
  actor.root.updateWorldMatrix(true, true);
  const result = [];
  actor.root.traverse((item) => {
    if (item.isMesh || item.isLight) {
      result.push({ matrix: item.matrixWorld.elements.slice(), visible: item.visible, intensity: item.intensity });
    }
  });
  return result;
}

test('the shelter and clinic expose distinct, attached things to use', () => {
  const { root, actors, byId } = scene();
  const expected = [
    'shelter-locker', 'shelter-bedding', 'shelter-backpack', 'shelter-lantern',
    'shelter-water', 'shelter-tin', 'shelter-notebook', 'shelter-roll', 'shelter-flask', 'infirmary-cupboard',
    'infirmary-bed', 'infirmary-screen', 'infirmary-cart',
  ];
  assert.equal(new Set(actors.map((actor) => actor.id)).size, actors.length);
  for (const id of expected) {
    const actor = byId[id];
    assert.ok(actor, `${id} is usable`);
    assert.ok(actor.root.isGroup, `${id} has an attached group`);
    assert.ok(root.getObjectById(actor.root.id), `${id} is attached to the scene`);
    assert.ok(['toggle', 'inspect', 'push', 'rest', 'light', 'bell'].includes(actor.kind));
    assert.equal(typeof actor.animate, 'function', `${id} has a visible response`);
  }
});

test('using each selected object changes its visible geometry and restores it', () => {
  const { actors } = scene();
  for (const actor of actors) {
    if (actor.kind === 'scenery') continue;
    actor.animate(0);
    const initial = visibleGeometry(actor);
    assert.ok(initial.length, `${actor.id} has visible geometry`);
    actor.animate(1);
    assert.notDeepEqual(visibleGeometry(actor), initial, `${actor.id} visibly responds`);
    actor.animate?.(0);
    assert.deepEqual(visibleGeometry(actor), initial, `${actor.id} returns to rest`);
  }
});

test('camp props and the clinic route stay within their room bounds while used', () => {
  const { actors } = scene();
  for (const actor of actors) {
    for (const fraction of [0, 1]) {
      actor.animate?.(fraction);
      actor.root.updateWorldMatrix(true, true);
      const bounds = new T.Box3().setFromObject(actor.root);
      assert.ok(!bounds.isEmpty(), `${actor.id} has measurable geometry`);
      if (actor.id.startsWith('shelter-')) {
        assert.ok(bounds.min.x >= 7.68 - 1e-6 && bounds.max.x <= 9.72 + 1e-6,
          `${actor.id} leaves the hall clear: x ${bounds.min.x}..${bounds.max.x}`);
        assert.ok(bounds.min.z >= 1.2 - 1e-6 && bounds.max.z <= 5.7 + 1e-6,
          `${actor.id} stays in camp: z ${bounds.min.z}..${bounds.max.z}`);
      } else {
        assert.ok(bounds.max.x <= -0.94 || bounds.min.x >= 0.94,
          `${actor.id} leaves the clinic route clear: x ${bounds.min.x}..${bounds.max.x}`);
        assert.ok(bounds.min.x >= -4.8 - 1e-6 && bounds.max.x <= 4.8 + 1e-6,
          `${actor.id} stays inside the side walls: x ${bounds.min.x}..${bounds.max.x}`);
        assert.ok(bounds.min.z >= -29 + 1e-6 && bounds.max.z <= -20 + 1e-6,
          `${actor.id} stays inside the end walls: z ${bounds.min.z}..${bounds.max.z}`);
      }
    }
    actor.animate?.(0);
    if (actor.id.startsWith('infirmary-') && actor.solid) {
      const p = actor.root.getWorldPosition(new T.Vector3());
      assert.ok(Math.abs(p.x) - actor.solid[0] / 2 >= 1.06,
        `${actor.id} leaves space for a player of radius 0.24`);
    }
  }
});


test('opening the backpack exposes the roll inside', () => {
  const { root, byId } = scene();
  const bag = byId['shelter-backpack'];
  function visibleColor(fraction, x, y) {
    bag.animate(fraction);
    root.updateMatrixWorld(true);
    const from = bag.root.localToWorld(new T.Vector3(x, 1.3, 1));
    const to = bag.root.localToWorld(new T.Vector3(x, y, 0));
    const hit = new T.Raycaster(from, to.sub(from).normalize()).intersectObject(bag.root, true)[0];
    return hit?.object.material.color.getHex();
  }
  assert.equal(visibleColor(0, -0.12, 0.59), 0x827b62, 'the closed flap covers the contents');
  assert.equal(visibleColor(1, -0.12, 0.59), 0xa49b7e, 'the opened bag reveals the roll');
  assert.equal(visibleColor(1, 0, 0.52), 0x302f29, 'the opened bag reveals its interior');
});

test('the backpack hides the flask and roll from an adult looking down from the deck until the flap opens', async () => {
  const { selection } = await import('../src/baths/interaction.js');
  const { root, actors, byId } = scene();
  const camera = new T.PerspectiveCamera(64, 1.6, 0.035, 130);
  const aim = selection(camera, [root], actors);
  const bag = byId['shelter-backpack'];
  function gaze(id, x, z, fraction) {
    bag.animate(fraction);
    root.updateMatrixWorld(true);
    camera.position.set(x, 1.61, z);
    camera.lookAt(byId[id].root.getWorldPosition(new T.Vector3()));
    camera.updateMatrixWorld();
    return aim(0, 0)?.id;
  }
  for (const [id, x, z] of [['shelter-flask', 9.196, 5.863], ['shelter-roll', 8.991, 6.422]]) {
    assert.equal(gaze(id, x, z, 0), bag.id, id + ' sticks through the closed flap');
    assert.equal(gaze(id, x, z, 1), id);
  }
});

test('reception view has bedside screens, a trolley within reach and a cabinet across the aisle', () => {
  const { actors, byId } = scene();
  const view = new T.PerspectiveCamera(64, 16 / 9, 0.035, 130);
  view.position.set(-0.48, 1.61, -24.1);
  view.rotation.set(-0.09, Math.PI, 0, 'YXZ');
  view.updateMatrixWorld();
  const fittings = ['screen', 'cart', 'bed', 'cupboard'].map(k => byId['infirmary-' + k]);
  const [screen, cart, bed, cabinet] = fittings.map(actor => new T.Box3().setFromObject(actor.root, true));
  const center = bounds => bounds.getCenter(new T.Vector3()).project(view);
  assert.ok(center(screen).x > 0.16 && center(screen).x < 0.49, 'screen outside the reception view');
  assert.ok(center(cart).x > 0.4 && center(cart).x < 0.86, 'cart should be at the foot of the cot');
  assert.ok(center(cabinet).x < -0.58 && center(cabinet).x > -1.15, 'cabinet should frame the left edge');
  assert.ok(bed.min.z > cart.max.z && bed.max.z < screen.min.z);
  for (const t of [0, 0.5, 1]) {
    for (const fitting of fittings) fitting.animate(t);
    const occupied = fittings.map(({ root }) => new T.Box3().setFromObject(root, true));
    assert.ok(!occupied[0].intersectsBox(occupied[2]), 'screen intersects bed');
    assert.ok(!occupied[1].intersectsBox(occupied[2]), 'cart intersects bed');
  }
  const incidental = actors.filter(a => /^infirmary-/.test(a.id) && a.kind === 'inspect');
  assert.deepEqual(incidental.map(a => a.id), [], 'loose supplies still interrupt use of the large fittings');
});
