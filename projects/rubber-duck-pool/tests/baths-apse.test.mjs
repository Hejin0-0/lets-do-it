import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { glassBaths } from '../src/baths/glass-baths.js';
import { bath, footprints, freeSpace, move, fountain } from '../src/baths/plan.js';
import { sculpture } from './baths-fixture.mjs';

function buildBaths() {
  const root = new T.Group();
  const items = [];
  glassBaths(root, (item) => items.push(item), sculpture());
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse(obj => {
    if (obj.isMesh) meshes.push(obj);
  });
  return { items, meshes };
}

const raycaster = new T.Raycaster();
function cast(meshes, origin, dir, far = 20) {
  raycaster.set(new T.Vector3(...origin), new T.Vector3(...dir).normalize());
  raycaster.near = 0.001;
  raycaster.far = far;
  return raycaster.intersectObjects(meshes, false);
}

const { items, meshes } = buildBaths();

test('the pool steps have brass handgrips and boots that meet the tiled deck', () => {
  for (const side of [-1, 1]) {
    for (const z of bath.rails) {
      const x = side * (bath.half + 0.39);
      for (const handle of [z - 0.29, z + 0.29]) {
        const grip = cast(meshes, [side * 5, 0.47, handle], [-side, 0, 0], 1)[0];
        assert.equal(grip?.object.material.name, 'brass');
        assert.ok(Math.abs(grip.point.x - x) < 0.06);
        const foot = cast(meshes, [x, 0.15, handle + 0.064], [0, -1, 0], 0.15)[0];
        assert.equal(foot?.object.material.name, 'brass');
      }
    }
  }
});

test('preserves walkable paths, unobstructed Lido portal, and fountain sightlines', () => {
  const solids = footprints(items);
  const walkPath = [
    { x: 0, z: -68.0 },
    { x: 0, z: -71.0 },
    { x: -5.0, z: -71.0 },
    { x: -5.0, z: -85.5 },
    { x: -7.9, z: -85.5 },
    { x: -7.9, z: -71.0 },
    { x: 5.0, z: -71.0 },
    { x: 5.0, z: -85.5 },
    { x: 7.9, z: -85.5 },
    { x: 7.9, z: -71.0 },
    { x: 0, z: -71.0 },
  ];
  let cur = walkPath[0];
  for (const target of walkPath.slice(1)) {
    cur = move(cur, target.x - cur.x, target.z - cur.z, solids);
    const err = Math.hypot(cur.x - target.x, cur.z - target.z);
    assert.ok(err < 0.15, `walk blocked heading to (${target.x}, ${target.z}), stopped at (${cur.x.toFixed(2)}, ${cur.z.toFixed(2)})`);
  }
  assert.ok(freeSpace(0, -86.3, 0.23, solids), 'deck in front of fountain must stay walkable');

  for (const x of [-1.15, 0, 1.15]) {
    for (const y of [0.4, 1.5, 2.55]) {
      const hits = cast(meshes, [x, y, -72.0], [0, 0, 1], 4.0);
      assert.equal(hits.length, 0, `Lido doorway blocked at x=${x} y=${y}: hit z=${hits[0]?.point.z.toFixed(2)}`);
    }
  }

  const views = [
    [0, 1.65, -71.0],
    [-5.0, 1.65, -74.5],
    [5.0, 1.65, -74.5],
    [0, 1.65, -80.0],
  ];
  for (const eye of views) {
    for (const ty of [1.8, 3.55]) {
      const target = [0, ty, fountain.z];
      const dir = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
      const dist = Math.hypot(...dir);
      const hits = cast(meshes, eye, dir, dist - 1.56);
      assert.equal(
        hits.length,
        0,
        `sightline to fountain (y=${ty}) obstructed from (${eye.join(',')}) at dist=${hits[0]?.distance.toFixed(2)}`
      );
    }
  }
});

test('columns have finely fluted shafts, stepped black/rose/gilt bases, and sculpted corner volutes', () => {
  const cx = -6.55, cz = -72.0;
  let blackHits = 0, roseHits = 0, brassHits = 0;
  for (let y = 0.06; y <= 0.68; y += 0.02) {
    const hits = cast(meshes, [cx + 1.2, y, cz], [-1, 0, 0], 1.2);
    if (!hits.length) continue;
    const { color, name } = hits[0].object.material;
    if (name === 'brass') brassHits++;
    if (color.r < 0.22 && color.g < 0.26 && color.b < 0.26) blackHits++;
    if (color.r > 0.35 && color.r > color.g * 1.25 && color.r > color.b * 1.25) roseHits++;
  }
  assert.ok(blackHits >= 3, `expected dark stepped plinth hits >= 3, got ${blackHits}`);
  assert.ok(roseHits >= 3, `expected rose marble base band hits >= 3, got ${roseHits}`);
  assert.ok(brassHits >= 2, `expected gilt base fillet hits >= 2, got ${brassHits}`);

  const radii = [];
  const samples = 180;
  for (let i = 0; i < samples; i++) {
    const a = (2 * Math.PI * i) / samples;
    const hits = cast(meshes, [cx + Math.cos(a) * 0.9, 2.0, cz + Math.sin(a) * 0.9], [-Math.cos(a), 0, -Math.sin(a)], 0.9);
    assert.ok(hits.length > 0, `missing column shaft at angle ${a}`);
    radii.push(0.9 - hits[0].distance);
  }
  let valleys = 0;
  for (let i = 0; i < samples; i++) {
    const prev = radii[(i - 1 + samples) % samples];
    const curr = radii[i];
    const next = radii[(i + 1) % samples];
    if (curr < prev - 0.001 && curr <= next) valleys++;
  }
  const fluteDepth = Math.max(...radii) - Math.min(...radii);
  assert.ok(valleys >= 20, `expected >= 20 carved flutes on shaft, got ${valleys}`);
  assert.ok(fluteDepth >= 0.012, `expected carved flute depth >= 0.012m, got ${fluteDepth.toFixed(4)}m`);

  let diagMax = 0, cardMax = 0;
  for (let y = 3.84; y <= 4.04; y += 0.04) {
    const dHit = cast(meshes, [cx + 0.85, y, cz + 0.85], [-1, 0, -1], 1.2)[0];
    const cHit = cast(meshes, [cx + 1.2, y, cz], [-1, 0, 0], 1.2)[0];
    if (dHit) diagMax = Math.max(diagMax, Math.hypot(dHit.point.x - cx, dHit.point.z - cz));
    if (cHit) cardMax = Math.max(cardMax, Math.abs(cHit.point.x - cx));
  }
  assert.ok(
    diagMax - cardMax >= 0.04,
    `expected projecting diagonal corner volutes (diag=${diagMax.toFixed(3)}, card=${cardMax.toFixed(3)})`
  );
});

test('arcade arches have deep coffered intrados, thick masonry, and open arched end bays', () => {
  const radii = [];
  let brassIntrados = 0;
  for (let i = 0; i <= 34; i++) {
    const a = (25 + (130 * i) / 34) * (Math.PI / 180);
    const hits = cast(meshes, [-6.55, 4.34, -74.5], [0, Math.sin(a), Math.cos(a)], 3.2);
    assert.ok(hits.length > 0, `missing arch intrados at angle ${a}`);
    radii.push(hits[0].distance);
    if (hits.some((h) => h.distance < hits[0].distance + 0.14 && h.object.material.name === 'brass')) {
      brassIntrados++;
    }
  }
  const depthRange = Math.max(...radii) - Math.min(...radii);
  assert.ok(depthRange >= 0.05, `expected deep coffered intrados relief >= 0.05m, got ${depthRange.toFixed(4)}m`);
  assert.ok(brassIntrados >= 6, `expected gilt trim inside coffered arch intrados >= 6, got ${brassIntrados}`);

  const poolHit = cast(meshes, [-5.0, 7.05, -74.5], [-1, 0, 0], 3.0)[0];
  const aisleHit = cast(meshes, [-8.0, 7.05, -74.5], [1, 0, 0], 3.0)[0];
  assert.ok(poolHit && aisleHit, 'arch spandrel should be hit from both sides');
  const thickness = poolHit.point.x - aisleHit.point.x;
  assert.ok(thickness >= 0.60, `expected monumental arch thickness >= 0.60m, got ${thickness.toFixed(3)}m`);

  for (const [label, y, z] of [['north end arch', 5.4, -89.0], ['south end arch', 5.2, -70.5]]) {
    const hits = cast(meshes, [-7.8, y, z], [1, 0, 0], 2.5);
    const blocking = hits.find((h) => Math.abs(h.point.x - -6.55) < 0.5);
    assert.equal(blocking, undefined, `${label} blocked by flat slab at x=${blocking?.point.x.toFixed(2)}`);
  }
});

test('deep coffered coved ceiling soffits and skylight oculus ribs frame the stained glass', () => {
  for (const [name, z] of [['north cove', -89.35], ['south cove', -70.65]]) {
    const ys = [];
    for (let i = 0; i <= 24; i++) {
      const x = -4.8 + (9.6 * i) / 24;
      const hits = cast(meshes, [x, 6.0, z], [0, 1, 0], 3.0);
      assert.ok(hits.length > 0, `${name} missing ceiling hit at x=${x}`);
      ys.push(hits[0].point.y);
    }
    const maxY = Math.max(...ys), minY = Math.min(...ys);
    assert.ok(minY < 8.65 && maxY < 8.76, `${name} should sit below rose glass (minY=${minY.toFixed(3)}, maxY=${maxY.toFixed(3)})`);
    assert.ok(maxY - minY >= 0.05, `${name} coffer depth relief >= 0.05m, got ${(maxY - minY).toFixed(4)}m`);
  }

  let ribHits = 0, glassHits = 0, total = 0;
  for (let ix = -5; ix <= 5; ix++) {
    for (let iz = -7; iz <= 7; iz++) {
      total++;
      const x = ix * 0.95;
      const z = -80 + iz * 1.05;
      const hits = cast(meshes, [x, 6.0, z], [0, 1, 0], 3.1);
      if (!hits.length) continue;
      if (hits[0].object.material.name === 'rose') glassHits++;
      else if (hits[0].point.y >= 8.62 && hits[0].point.y <= 8.795) ribHits++;
    }
  }
  assert.ok(ribHits >= 4, `expected skylight oculus rib hits >= 4, got ${ribHits}`);
  assert.ok(glassHits / total >= 0.72, `skylight ribs must keep glass open (>=72%), got ${((100 * glassHits) / total).toFixed(1)}%`);
});

test('reverse south wall has dressed masonry, niches, and portal tympanum behind the visitor', () => {
  let flankHits = 0;
  for (const x of [-7.8, -5.1, -2.5, 2.5, 5.1, 7.8]) {
    for (const y of [0.6, 2.4, 5.2]) {
      const hits = cast(meshes, [x, y, -73.0], [0, 0, 1], 4.2);
      const hit = hits.find((h) => h.point.z >= -69.75 && h.point.z <= -69.05);
      if (hit) flankHits++;
    }
  }
  assert.ok(flankHits >= 15, `expected dressed reverse wall flank hits >= 15/18, got ${flankHits}/18`);

  let tympanumHits = 0;
  for (const x of [-1.2, 0, 1.2]) {
    for (const y of [3.8, 4.5]) {
      const hits = cast(meshes, [x, y, -73.0], [0, 0, 1], 4.2);
      if (hits.some((h) => h.point.z >= -69.75 && h.point.z <= -69.05)) tympanumHits++;
    }
  }
  assert.ok(tympanumHits >= 5, `expected portal sunburst tympanum hits >= 5/6, got ${tympanumHits}/6`);
});

test('side galleries have transverse aisle ribs, dark inset sunburst doors, and apse has curved sunburst niche', () => {
  const ribYs = [-72, -77, -82, -87].map((z) => cast(meshes, [-7.8, 4.5, z], [0, 1, 0], 4.5)[0]?.point.y ?? 9);
  const bayYs = [-74.5, -79.5, -84.5].map((z) => cast(meshes, [-7.8, 4.5, z], [0, 1, 0], 4.5)[0]?.point.y ?? 9);
  const maxRibY = Math.max(...ribYs);
  const minBayY = Math.min(...bayYs);
  assert.ok(maxRibY < 6.9, `expected transverse aisle arch ribs below y=6.9, got max=${maxRibY.toFixed(3)}`);
  assert.ok(minBayY - maxRibY >= 0.30, `expected vaulted aisle bays above ribs (>=0.30m), got ${(minBayY - maxRibY).toFixed(3)}m`);

  let darkDoorHits = 0, sunburstBrassHits = 0;
  for (const z of [-75.1, -74.75, -74.5, -74.25, -73.9]) {
    const low = cast(meshes, [-7.8, 1.5, z], [-1, 0, 0], 1.4)[0];
    if (low) {
      const { r, g, b } = low.object.material.color;
      if (r < 0.25 && g < 0.30 && b < 0.30) darkDoorHits++;
    }
  }
  for (let i = 0; i <= 16; i++) {
    const a = (15 + (150 * i) / 16) * (Math.PI / 180);
    const hit = cast(meshes, [-7.8, 2.55 + Math.sin(a) * 0.72, -74.5 + Math.cos(a) * 0.72], [-1, 0, 0], 1.4)[0];
    if (hit && hit.object.material.name === 'brass') sunburstBrassHits++;
  }
  assert.ok(darkDoorHits >= 3, `expected recessed dark inset door hits >= 3, got ${darkDoorHits}`);
  assert.ok(sunburstBrassHits >= 3, `expected gilt sunburst tympanum hits >= 3, got ${sunburstBrassHits}`);

  const nicheZs = [];
  for (const x of [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4]) {
    const hit = cast(meshes, [x, 5.6, -88.0], [0, 0, -1], 3.5)[0];
    assert.ok(hit, `missing apse sunburst niche at x=${x}`);
    nicheZs.push(hit.point.z);
  }
  const curveDepth = Math.max(...nicheZs) - Math.min(...nicheZs);
  assert.ok(curveDepth >= 0.08, `expected curved recessed apse sunburst niche depth >= 0.08m, got ${curveDepth.toFixed(4)}m`);
});

test('a waist-high view across each gallery door reaches its wood panels', () => {
  for (const side of [-1, 1]) {
    for (const bay of [-74.5, -84.5]) {
      for (const dz of [-0.4, 0.4]) {
        const front = cast(meshes, [7.8 * side, 1.1, bay + dz], [side, 0, 0], 1.4)[0];
        assert.equal(front?.object.material.name, 'wood', `rail across door at ${side}, ${bay + dz}`);
      }
    }
  }
});

test('the brass and stone skirting stops at the fluted shafts', () => {
  for (const side of [-1, 1]) {
    for (const [origin, direction] of [
      [[side * 3.67, 1.1, -73], [0, 0, 1]],
      [[side * 7.8, 1.1, -77.255], [side, 0, 0]],
      [[side * 6.84, 1.1, -88.5], [0, 0, -1]],
    ]) {
      const hit = cast(meshes, origin, direction, 4.2)[0];
      assert.equal(hit?.object.material.name, 'marble', `shaft hidden from ${origin}`);
    }
  }
});

test('the visitor returning to the Lido can see the marble shells above the doorway and side niches', () => {
  for (const x of [-5.11, -0.8, 0.8, 5.11]) {
    const front = cast(meshes, [x, 3.99, -73], [0, 0, 1], 4.2)[0];
    assert.equal(front?.object.material.name, 'marble', `stonework covers the fan at ${x}`);
  }
});

test('walking against the carved end walls leaves space between the eye and the relief', () => {
  const solids = footprints(items);
  for (const side of [-1, 1]) {
    for (const [offset, z, direction] of [[6.55, -88.5, -1], [6.04, -88.5, -1], [3.67, -72, 1], [1.84, -72, 1]]) {
      const x = side * offset;
      const start = { x, z };
      const end = move(start, 0, direction * 3.3, solids);
      const wall = cast(meshes, [x, 1.61, z], [0, 0, direction], 4)[0];
      const gap = wall.distance - Math.abs(end.z - z);
      assert.ok(gap > 0.15 && gap < 0.6, `eye clearance at (${x}, ${end.z}) was ${gap} m`);
    }
  }
});
