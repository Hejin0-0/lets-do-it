import { sculpture } from './baths-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { drained } from '../src/baths/building.js';
import { footprints, move, rooms } from '../src/baths/plan.js';

async function baths() {
  const scene = new Group(), objects = [];
  function use(actor) {
    actor.animate?.(Number(actor.open ?? false));
    objects.push(actor);
  }
  drained(scene, use);
  const { adjoining } = await import('../src/baths/wing.js');
  for (const section of adjoining(use, sculpture())) scene.add(section);
  scene.updateMatrixWorld(true);
  return { scene, objects };
}

test('a visitor can follow solid flooring through every threshold and return past all the furnishings', async () => {
  const { scene, objects } = await baths();
  const route = [[0, -13], [0, -36], [-8, -36], [-8, -60], [0, -60], [0, -71], [-5, -71], [-5, -88]];
  const solids = footprints(objects);
  let p = { x: 0, z: -13 };
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.85);
  for (const [x, z] of [...route, ...route.reverse()]) {
    p = move(p, x - p.x, z - p.z, solids);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 0.001, 'obstacle at ' + JSON.stringify(p));
  }
  for (let z = -13; z > -72; z -= 0.5) {
    down.ray.origin.set(z < -36 && z > -60 ? -8 : 0, 0.8, z);
    const floor = down.intersectObject(scene).some((hit) => Math.abs(hit.point.y) < 0.01);
    assert.ok(floor, 'missing floor at ' + z);
  }
  for (const [from, to] of [[-13, -36], [-60, -71]]) {
    const gaze = new Raycaster(new Vector3(0, 1.58, from), new Vector3(0, 0, -1), 0, from - to);
    const [hit] = gaze.intersectObject(scene);
    assert.ok(!hit, 'blocked passage at ' + hit?.point.z);
  }
});

test('rooms have overhead structure and cannot see the outside under a solid side wall', async () => {
  const { scene } = await baths();
  const look = new Raycaster();
  for (const room of rooms) {
    const z = (room.start + room.end) / 2 - 0.45;
    look.ray.origin.set(3.1, 1.6, z);
    look.ray.direction.set(0, 1, 0);
    assert.ok(look.intersectObject(scene).some((hit) => hit.point.y > room.height - 0.5 && hit.point.y < room.height + 5), 'no roof near ' + z);
    look.ray.origin.set(0, 0.37, z);
    for (const side of [-1, 1]) {
      look.ray.direction.set(side, 0, 0);
      assert.ok(look.intersectObject(scene).some((hit) => Math.abs(hit.distance - room.half) < 0.55), 'no wall near ' + z);
    }
  }
});

test('opening a door does not operate another door with the same destination', async () => {
  const { objects } = await baths();
  const doors = objects.filter((object) => object.kind === 'passage');
  const ids = new Set(doors.map((door) => door.id));
  assert.equal(ids.size, doors.length, 'separate leaves share an identifier');
  const positions = () => doors.map((door) => {
    door.root.updateMatrixWorld(true);
    return new Box3().setFromObject(door.root).getCenter(new Vector3());
  });
  const initial = positions();
  doors[0].animate(0);
  const travelled = positions().map((p, i) => p.distanceTo(initial[i]));
  assert.ok(travelled[0] > 0.75);
  assert.ok(travelled.slice(1).every((d) => d === 0));
});

test('the glass baths have a working fountain and separately switched sconces', async () => {
  const { objects } = await baths();
  const fixtures = objects.filter((item) => item.id.startsWith('sconce-') || item.id === 'swan-fountain');
  assert.ok(fixtures.some((item) => item.id === 'swan-fountain'), 'no working fountain');
  assert.ok(fixtures.length > 2, 'no independently lit sconces');
  function luminous(root) {
    let count = 0;
    root.traverseVisible((part) => {
      if (part.material?.name === 'light' || part.material?.name === 'glass') count++;
    });
    return count;
  }
  for (const item of fixtures) {
    const count = luminous(item.root);
    assert.ok(count > 0, item.id + ' has no visible light or water');
    item.animate(0);
    assert.equal(luminous(item.root), 0);
    item.animate(1);
    assert.equal(luminous(item.root), count);
  }
});

test('a closed pair stops passage until one leaf opens', async () => {
  const { objects } = await baths();
  const doors = objects.filter((item) => item.kind === 'passage' && item.id.startsWith('ward-'));
  const reach = () => move({ x: -0.6, z: -13.5 }, 0, -3.5, footprints(doors)).z;
  for (const door of doors) door.animate(0);
  assert.ok(reach() > -15, 'walked through a closed door to ' + reach());
  doors[0].animate(1);
  assert.ok(reach() < -16.9, 'open doorway still blocked at ' + reach());
});

test('the individual block and tower have a way up and back down without a fall', async () => {
  const { objects } = await baths();
  for (const item of objects.filter((item) => ['tower', 'block'].includes(item.kind))) {
    const opening = item.kind === 'tower' ? { x: -4.2, z: -13.7, y: 0 } : { x: item.root.position.x, z: -13, y: 0 };
    const trip = item.climb(opening);
    const top = trip(1);
    assert.ok(top.y > (item.kind === 'tower' ? 3.2 : 0.55));
    assert.ok(Math.abs(top.x - item.root.position.x) < 0.24);
    assert.equal(trip(0).y, opening.y);
    assert.equal(trip(0).x, opening.x);
    assert.equal(trip(0).z, opening.z);
    for (let n = 0; n < 100; n++) {
      const a = trip(n / 100), b = trip((n + 1) / 100);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.34, 'discontinuous climb at ' + n);
      assert.ok(b.y >= 0);
    }
  }
});

test('looking down shows a continuous lower body between the coat hem and both boots', async () => {
  const { body } = await import('../src/baths/body.js');
  const scene = new Group();
  const stride = body(scene, () => {});
  stride({ x: 0, y: 0, z: 0 }, 0, 0, 0);
  scene.updateMatrixWorld(true);
  for (const side of [-1, 1]) {
    for (let z = -0.09; z <= 0.61; z += 0.045) {
      const ray = new Raycaster(new Vector3(0.13 * side, 1.61, 0), new Vector3(0, -1.61, z).normalize());
      assert.ok(ray.intersectObject(scene).length, 'exposed floor over leg at ' + z);
    }
  }
});

test('a boarded window can be opened to let sunlight through and boarded up again', async () => {
  const { objects, scene } = await baths();
  const ray = new Raycaster(new Vector3(-8.32, 1.83, -7.41), new Vector3(-1, 0, 0), 0, 1.7);
  const shutter = objects.find((item) => item.kind === 'shutter' && ray.intersectObject(item.root).length);
  assert.ok(shutter, 'nothing covers this broken pane');
  function covered() {
    scene.updateMatrixWorld(true);
    return ray.intersectObject(scene).some(({ object }) => object.material.name !== 'glass');
  }
  assert.ok(covered());
  shutter.animate(1);
  assert.equal(covered(), false);
  shutter.animate(0);
  assert.ok(covered());
});

test('the lost lane floats wind onto their drum and unwind again', async () => {
  const { objects } = await baths();
  const reel = objects.find((item) => item.kind === 'reel');
  assert.ok(reel, 'no working lane line');
  const extent = () => {
    reel.root.updateMatrixWorld(true);
    return new Box3().setFromObject(reel.root).getSize(new Vector3()).z;
  };
  const long = extent();
  reel.animate(1);
  assert.ok(extent() < long - 1, 'no change in the loose line');
  reel.animate(0);
  assert.ok(Math.abs(extent() - long) < 0.002);
});

test('loose plaster and tied sacks remain visible without stealing a click or overlapping', async () => {
  const { scene, objects } = await baths();
  const down = new Raycaster(new Vector3(7.34, 1.6, -5), new Vector3(0, -1, 0));
  const mark = down.intersectObject(scene)[0];
  assert.ok(mark.point.y > 0.018, 'nothing loose on the deck');
  const { PerspectiveCamera } = await import('three');
  const { selection } = await import('../src/baths/interaction.js');
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  const aim = selection(camera, [scene], objects);
  const bags = objects.filter(o => o.id.startsWith('refuse-'));
  assert.equal(bags.length, 2);
  for (const point of [mark.point, ...bags.map(b => b.root.position)]) {
    camera.position.copy(point).add(new Vector3(-0.17, 1.61, 0.22));
    camera.lookAt(point);
    camera.updateMatrixWorld();
    assert.equal(aim(0, 0)?.id, undefined, 'debris should not react to a click');
  }
  const [a, b] = bags.map(({root}) => new Box3().setFromObject(root, true));
  assert.ok(!a.intersectsBox(b), 'the tied sacks touch each other');
  assert.ok(move({ x: 8.83, z: -8.5 }, 0, -2.3, footprints(bags)).z > a.max.z, 'walked through a sack');
});

test('a visitor can lift a readable record from the first aid floor without turning it upside down', async () => {
  const { scene, objects } = await baths();
  const { PerspectiveCamera } = await import('three');
  const { selection, frame } = await import('../src/baths/interaction.js');
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  camera.position.set(0, 1.61, -22.35);
  camera.lookAt(0.36, 0.01, -23.4);
  camera.updateMatrixWorld();
  const note = selection(camera, [scene], objects)(0, 0);
  assert.equal(note?.kind, 'read', 'no legible record on the floor');
  frame(camera, note);
  camera.updateMatrixWorld();
  const top = note.root.localToWorld(new Vector3(0, 0.14, 0)).project(camera);
  const lower = note.root.localToWorld(new Vector3(0, -0.14, 0)).project(camera);
  assert.ok(top.y > 0.58 && top.y < 1 && lower.y < -0.58 && lower.y > -1, 'full page upright in the view');
});


test('pushing the first-aid trolley clears floor space at the handles and stops feet at its new location', async () => {
  const { objects } = await baths();
  const cart = objects.find(({ id }) => id === 'infirmary-cart');
  const begin = cart.root.getWorldPosition(new Vector3());
  const stop = (side) => {
    const solids = footprints(objects);
    let p = { x: begin.x + 0.285, z: begin.z + side * 1.32 };
    for (let i = 0; i < 100; i++) p = move(p, 0, -side * 0.01, solids);
    return p.z;
  };
  const left = stop(-1), right = stop(1);
  cart.animate(1);
  assert.ok(stop(-1) - left > 0.12, 'the visitor still collides with the old handles');
  assert.ok(stop(1) - right > 0.12, 'feet can pass through the moved cart');
});


test('a trolley moved onto the visitor can be backed away from without walking through it', async () => {
  const { objects } = await baths();
  const cart = objects.find(({ id }) => id === 'infirmary-cart');
  const feet = { x: cart.root.position.x + 0.285, z: cart.root.position.z + 0.61 };
  cart.animate(1);
  const solids = footprints(objects);
  assert.ok(move(feet, 0, 0.6, solids).z > feet.z + 0.56, 'trapped against a moved object');
  assert.equal(move(feet, 0, -1.2, solids).z, feet.z);
});

test('each overhead sign and pool depth plate can be read at close range', async () => {
  const { scene, objects } = await baths();
  const { PerspectiveCamera } = await import('three');
  const { selection, frame } = await import('../src/baths/interaction.js');
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  const select = selection(camera, [scene], objects);
  const plates = [];
  scene.traverse((node) => {
    const label = node.userData.image?.text;
    if (!label || (node.position.y < 3 && !label.endsWith(' m') && !['POOL', 'RECEPTION'].includes(label))) return;
    plates.push(node);
  });
  assert.ok(plates.length >= 10);
  for (const plate of plates) {
    const point = plate.getWorldPosition(new Vector3());
    camera.position.copy(plate.localToWorld(new Vector3(0, 0, 1.8)));
    camera.position.y = point.y < 0 ? (point.z > 0 ? 0.56 : -0.94) : 1.61;
    camera.lookAt(point);
    camera.updateMatrixWorld();
    const sign = select(0, 0);
    assert.equal(sign?.kind, 'read', 'unreadable ' + plate.userData.image.text + ' near ' + point.z);
    frame(camera, sign);
    camera.updateMatrixWorld();
    assert.ok(point.project(camera).length() <= 1);
  }
});

test('a window swing clears its opening and each line of pennants can be lowered and raised', async () => {
  const { objects } = await baths();
  const windows = objects.filter((i) => i.kind === 'casement');
  assert.ok(windows.length >= 20, 'the windows are sealed');
  for (const item of windows) {
    const depth = () => new Box3().setFromObject(item.root).getSize(new Vector3()).x;
    const shut = depth();
    item.animate(1);
    assert.ok(depth() > shut + 0.31, 'stuck sash at ' + item.id);
    item.animate(0);
    assert.equal(depth(), shut);
  }
  const lines = objects.filter((i) => i.kind === 'pennants');
  assert.equal(lines.length, 4);
  for (const item of lines) {
    const bottom = () => new Box3().setFromObject(item.root).min.y;
    const high = bottom();
    item.animate(1);
    assert.ok(bottom() < high - 0.66);
    item.animate(0);
    assert.equal(bottom(), high);
  }
});

test('the visitor can relight the dark first aid ward and switch off individual passage and lido fixtures', async () => {
  const { objects } = await baths();
  const lights = objects.filter((item) => item.kind === 'tube');
  const count = (item) => {
    let on = 0;
    item.root.traverseVisible((part) => { if (part.material?.name === 'light') on++; });
    return on;
  };
  for (const [min, max, lit] of [[-20, -15, true], [-29, -20, false], [-34, -29, true], [-62, -34, true], [-69, -62, true]]) {
    const units = lights.filter((item) => {
      const { z } = item.root.getWorldPosition(new Vector3());
      return z > min && z < max;
    });
    assert.ok(units.length > 1, 'no switched ceiling lights between ' + min + ' and ' + max);
    const [first, other] = units;
    assert.equal(count(first) > 0, lit);
    first.animate(Number(!lit));
    assert.equal(count(first) > 0, !lit);
    assert.equal(count(other) > 0, lit);
  }
});

test('the end window opens onto the courtyard above the covered passage', async () => {
  const { scene, objects } = await baths();
  const origin = new Vector3(0, 1.61, -36.2);
  const direction = new Vector3(2.07, 4.34, -62).sub(origin).normalize();
  const sight = new Raycaster(origin, direction);
  const hits = sight.intersectObject(scene);
  const glass = hits.find((h) => h.object.material.name === 'glass');
  assert.ok(glass && Math.abs(glass.point.z + 62) < 0.05, 'missing courtyard pane');
  const past = hits.find((h) => h.point.z < -62.25 && h.object.material.name !== 'glass');
  assert.ok(past && past.point.z > -68.75, 'the view ends at the back of the next room');
  const sash = objects.find(({ root }) => root.getObjectById(glass.object.id));
  assert.ok(sash?.animate, 'no opening in the end window');
  const pos = glass.object.getWorldPosition(new Vector3());
  sash.animate(1);
  assert.ok(glass.object.getWorldPosition(new Vector3()).z > pos.z + 0.36);
  sash.animate(0);
  assert.ok(glass.object.getWorldPosition(new Vector3()).distanceTo(pos) < 0.001);
});

test('the marble bases and the recessed wall behind the fountain stop a visitor', async () => {
  const { objects } = await baths();
  const solids = footprints(objects);
  for (const x of [-3.67, 3.67]) {
    const at = move({x, z: -88}, 0, -3, solids);
    assert.ok(at.z >= -89.5 && at.z < -89.3, 'walked into a column at ' + at.z);
  }
  const at = move({x: 2, z: -89}, 0, -2, solids);
  assert.ok(at.z >= -90.23 && at.z < -90, 'walked into the surround at ' + at.z);
});

test('both exit names face visitors walking toward the clock', async () => {
  const { scene, objects } = await baths();
  for (const item of objects.filter(o => o.kind === 'exit')) {
    const { x } = item.root.getWorldPosition(new Vector3());
    const sight = new Raycaster(new Vector3(x, 1.93, 12), new Vector3(0, 0, 1));
    const face = sight.intersectObject(scene)[0]?.object;
    assert.match(face?.userData.image?.text ?? '', /ISLAND|SANCTUARY/);
    assert.ok(face.getWorldDirection(new Vector3()).z < -0.99);
  }
});

test('the loose tiles stay clear of the diving tower plinth', async () => {
  const { objects } = await baths();
  for (const item of objects.filter(o => o.id.startsWith('tile-fall-'))) {
    const box = new Box3().setFromObject(item.root);
    assert.ok(box.min.x > -4.695 || box.max.x < -6.745 || box.min.z > -11.94 || box.max.z < -13.42, item.id);
  }
});

test('the corridor light can only be reached through an unobstructed doorway', async () => {
  const { scene, objects } = await baths();
  const { PerspectiveCamera } = await import('three');
  const { selection } = await import('../src/baths/interaction.js');
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  const select = selection(camera, [scene], objects);
  function aim(x) {
    camera.position.set(x, 1.61, -14.5);
    camera.lookAt(0.822, 2.67, -19.35);
    camera.updateMatrixWorld();
    return select(0, 0);
  }
  assert.equal(aim(0)?.kind, 'tube');
  assert.equal(aim(2.4)?.id, undefined);
});

test('a visitor can pass the diving base and lane drum to reach the west shutters', async () => {
  const { objects } = await baths();
  const solids = footprints(objects);
  for (const x of [-7.12, -7.36]) {
    const byWindow = move({ x, z: -14.21 }, 0, 6.8, solids);
    assert.ok(Math.abs(byWindow.z + 7.41) < 0.001, 'the path pinches shut at ' + byWindow.z);
    const back = move(byWindow, 0, -6.8, solids);
    assert.ok(Math.abs(back.z + 14.21) < 0.001);
  }
});

test('the swan spouts pour inside the circular fountain bowl', async () => {
  const { objects } = await baths();
  const fountain = objects.find(o => o.kind === 'fountain');
  const streams = [];
  fountain.root.traverseVisible(part => {
    if (part.material?.name === 'glass') streams.push(part);
  });
  assert.equal(streams.length, 2);
  for (const jet of streams) {
    const vertices = jet.geometry.attributes.position;
    const splash = [];
    for (let i = 0; i < vertices.count; i++) {
      const p = fountain.root.worldToLocal(jet.localToWorld(new Vector3().fromBufferAttribute(vertices, i)));
      if (Math.abs(p.y - 1.075) < 0.038) splash.push(Math.hypot(p.x, p.z));
    }
    assert.ok(splash.length);
    assert.ok(Math.max(...splash) < 1.38 && Math.min(...splash) > 0.77, 'water missed the bowl at ' + Math.max(...splash));
  }
});

test('visitors can examine the six marble flower reliefs along the side galleries', async () => {
  const { scene, objects } = await baths();
  const { PerspectiveCamera } = await import('three');
  const { selection, frame } = await import('../src/baths/interaction.js');
  const camera = new PerspectiveCamera(64, 1.6, 0.035, 130);
  const choose = selection(camera, [scene], objects);
  const flowers = new Set();
  for (const side of [-1, 1]) {
    for (const z of [-74.5, -79.5, -84.5]) {
      camera.position.set(side * 6.81, 1.61, z);
      camera.lookAt(side * 8.75, 2.84, z);
      camera.updateMatrixWorld();
      const relief = choose(0, 0);
      assert.equal(relief?.kind, 'inspect', 'no relief at ' + z);
      frame(camera, relief);
      assert.ok(camera.fov < 55);
      flowers.add(relief.id);
    }
  }
  assert.equal(flowers.size, 6);
});

test('looking down through a window meets the planted ground outside each glazed wall', async () => {
  const { scene } = await baths();
  for (const [x, z] of [[-10, 1.44], [-11, -38.8], [11, -54]]) {
    for (const tilt of [0.31, 0.54, 0.86]) {
      const ray = new Raycaster(new Vector3(x * 1.05, 1.32, z), new Vector3(Math.sign(x), -tilt, 0.32).normalize(), 0, 9);
      const ground = ray.intersectObject(scene).find(hit => hit.point.y < 0.36);
      assert.ok(ground, 'no ground below window ' + [x, z, tilt]);
    }
  }
});

test('each island route has an opening leaf, a continuous floor, a ceiling and an opaque end curtain', async () => {
  const { scene, objects } = await baths();
  for (const x of [-3.4, 3.4]) {
    const walk = () => move({ x, z: 13.1 }, 0, 7.3, footprints(objects));
    const doors = objects.filter(actor => actor.kind === 'exit');
    assert.ok(walk().z < 15, 'walked through a shut leaf');
    for (const door of doors) door.animate(1);
    assert.ok(walk().z > 20, 'could not enter the passage');
    for (const z of [15.15, 16.2, 19.3, 22.5]) {
      for (const sign of [-1, 1]) {
        const ray = new Raycaster(new Vector3(x, 1.6, z), new Vector3(0, sign, 0), 0, 2);
        const hit = ray.intersectObject(scene)[0];
        assert.ok(hit, 'open to the sky or missing floor at ' + [x, z]);
        if (sign < 0) assert.ok(Math.abs(hit.point.y) < 0.025, 'unexpected step');
      }
    }
    const ray = new Raycaster(new Vector3(x + 0.14, 1.6, 16.2), new Vector3(0, 0, 1));
    const end = ray.intersectObject(scene)[0];
    assert.ok(end && end.point.z > 22 && end.object.material.name === 'cloth', 'not a walkable curtained exit');
    for (const door of doors) door.animate(0);
  }
});

test('the reception and pool signs mark two successive doorways, with solid jambs beside the narrow opening', async () => {
  const { scene, objects } = await baths();
  const signs = [];
  scene.traverse(node => {
    if (['RECEPTION', 'POOL'].includes(node.userData.image?.text)) signs.push(node.getWorldPosition(new Vector3()));
  });
  assert.equal(signs.length, 2);
  signs.sort((a, b) => a.z - b.z);
  assert.ok(signs[0].z < -20 && signs[1].z > -16.5);
  const jamb = new Raycaster(new Vector3(1.04, 1.6, -21), new Vector3(0, 0, 1), 0, 1.2);
  assert.ok(jamb.intersectObject(scene).length > 0);
  const obstacles = footprints(objects);
  assert.ok(move({x: 1.04, z: -21}, 0, 2, obstacles).z < -20);
  assert.ok(move({x: 0.54, z: -21}, 0, 2, obstacles).z > -19.1);
});

test('the reception wicket has a solid counter clear of walkers, with a lit way through in both directions', async () => {
  const {scene, objects} = await baths();
  const at = (x,z) => new Raycaster(new Vector3(x, 1.45, z), new Vector3(0,-1,0), 0, 1.6).intersectObject(scene)[0]?.point.y;
  const counter = at(-1.01, -18.64);
  assert.ok(counter > 0.79 && counter < 1.21, 'counter height ' + counter);
  const solids = footprints(objects);
  assert.ok(move({ x: 0, z: -18.64 }, -1.1, 0, solids).x > -0.8, 'walked inside the counter');
  for (const x of [-0.4, 0.4]) {
    assert.ok(at(x,-18.64) < 0.04);
    assert.ok(move({ x, z: -21 }, 0, 5.9, solids).z > -15.14);
    assert.ok(move({ x, z: -15.1 }, 0, -5.9, solids).z < -20.95);
  }
});

test('a person wading up to the carved swans sees their crests and both jets start at the bills', async () => {
  const {objects} = await baths();
  const fountain = objects.find(item => item.kind === 'fountain');
  const shape = new Box3().setFromObject(fountain.root, true);
  assert.ok(shape.max.y > 3.66 && shape.max.y < 3.71, 'fountain height ' + shape.max.y);
  const lips = [];
  fountain.root.traverse(node => {
    if (node.material?.name !== 'glass') return;
    const vertices = node.geometry.attributes.position;
    let nearest = Infinity;
    for (let i = 0; i < vertices.count; i++) {
      const p = fountain.root.worldToLocal(node.localToWorld(new Vector3().fromBufferAttribute(vertices, i)));
      nearest = Math.min(nearest, Math.hypot(Math.abs(p.x)-0.15, p.y-2.821, p.z-0.247));
    }
    lips.push(nearest);
  });
  assert.equal(lips.length, 2);
  for (const gap of lips) assert.ok(gap < 0.033, 'detached stream ' + gap);
  fountain.animate(0);
  let stone = 0;
  fountain.root.traverseVisible(node => {
    if (node.material?.name === 'marble') stone++;
    assert.notEqual(node.material?.name, 'glass');
  });
  assert.ok(stone > 0, 'shutting off the water hid the carving');
});

test('walking around the circular fountain keeps shoes outside its projected lip', async () => {
  const {objects} = await baths();
  const solids = footprints(objects);
  const startAt = { x: -4.67, z: -86.393 };
  const crossing = move(startAt, 9.34, 0, solids);
  assert.ok(crossing.x > 4.61, 'the fountain pinches off the deck at ' + crossing.x);
  for (const angle of [-1.22, -1.57, 1.22, 1.57, 2.8, -2.8]) {
    const dx = Math.sin(angle), dz = Math.cos(angle);
    const center = objects.find(o => o.kind === 'fountain').root.position.z;
    const start = {x: 2.34 * dx, z: center + 2.34 * dz};
    const p = move(start, -dx * 2.33, -dz * 2.33, solids);
    const r = Math.hypot(p.x, p.z - center);
    assert.ok(r > 1.698 && r < 1.94, 'distance from the fountain ' + r);
  }
});

test('painted wall faces receive light from the same side as their plaster', async () => {
  const {scene} = await baths();
  const backwards = [];
  scene.traverse(part => {
    if (part.material?.name !== 'tag') return;
    const ink = part.geometry.attributes.position;
    const [a, b, c] = [0,1,2].map(i => new Vector3().fromBufferAttribute(ink, part.geometry.index.getX(i)));
    const outward = b.sub(a).cross(c.sub(a)).normalize();
    const n = new Vector3().fromBufferAttribute(part.geometry.attributes.normal, 0);
    if (outward.dot(n) < 0.99) backwards.push(part.getWorldPosition(new Vector3()).toArray());
  });
  assert.equal(backwards.length, 0, 'wrong lighting side at ' + JSON.stringify(backwards));
});
