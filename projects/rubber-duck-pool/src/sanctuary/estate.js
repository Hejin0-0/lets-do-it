// Puts the sanctuary's buildings up: takes the first draft's meshes out of the loaded scene and raises in their place what
// grounds.js and its neighbours cut, one mesh a finish.
import * as THREE from 'three/webgpu';
import { materialEmissive, normalView, positionWorld, vec3 } from 'three/tsl';
import { newLot, layGrounds, meshOf } from './grounds.js';
import { heap } from './shapes.js';
import { buildRocks } from './shore.js';
import { raiseConservatory } from './conservatory.js';
import { raiseBathhouse, ROOM } from './bathhouse.js';
import { raiseWaterways } from './waterways.js';
import { furnishGarden } from './garden.js';
import { HEARTH } from './hearth.js';
import { cutOut } from './floats.js';
import { coarsen, onlyNear } from './lod.js';
import { furnishInterior, poolLantern } from './interior.js';
import { fountainWater, glass, risingWater, roofGlass, springWater, tubeWater } from './waterworks.js';
import { PIER_BOX, raisePier } from './pier.js';
import { marks } from './marks.js';
import { agedBrass, ashBed, brocade, charcoal, cushionCloth, cutStone, doorCurtain, enamelled, glazedRoof, glazedTile, kettleIron, limePlaster, paintedIron, paving, poolLens, rope, rushMat, SLIT, screenPaper, seaRock, soil, terracotta, timber, wallStone } from './finishes.js';
import { noise } from './noise.js';

/** The first draft's nodes that the new estate stands in for. */
const REPLACED = /^(L01_(Emerald_Mosaic_Pools|Pool_Coping_Blocks|RetainingWall_Sconces|Sanctuary_Terraces_Masonry)|L02_Conservatory|L04_(Siphon|Submerged_LED|Copper_Aqueduct_Slide_[2-9])|L05_(Edison|Tiffany|Sanctuary_Vignette|Terracotta_Pots)|L06_Coastal_Pier_(Deck|Lantern)|L03_(Onsen|Rotenburo|Veranda)_|UI_Control_(BrightnessDial|DuckCapSlider|RadioConsole))/;

/** Where the paper lanterns float: [x, water, z, turn]. */
const POOL_LANTERNS = [[-2.6, -0.1, -5.2, 0.5], [1.8, -0.1, -5.4, -0.4], [4.6, -0.1, 2.4, 0.2], [10.2, -0.1, -0.2, -0.7], [-2.2, -2.18, 13.8, 0.35], [2.4, -2.18, 11.4, -0.3]];

/** Takes the first draft's nodes out of a loaded chunk. */
export function clearDraft(root) {
  const old = [];
  root.traverse((o) => { if (REPLACED.test(o.name)) old.push(o); });
  for (const o of old) o.removeFromParent();
  clearRoom(root);
  root.traverse(({ material }) => { for (const m of [material ?? []].flat()) {
    if (/^M_Kawara_(PBR|Hi)$/.test(m.name)) { m.map = null; m.color.setRGB(0.018, 0.085, 0.060); m.roughness = 0.55; } // the notice board's little roof, glazed as the house's
    if (/^M_Book_Leather_Brown/.test(m.name)) m.color.setRGB(1.15, 0.36, 0.34); // burgundy
  } });
  const offFire = (p) => Math.max(Math.abs(p.x - HEARTH.x), Math.abs(p.z - HEARTH.z));
  cutOut(root, 'UI_Station_RoastingCampfire', (p) => offFire(p) < 1.5 || (p.y < -1.965 && offFire(p) < 1.72)); // all but the rack of firewood: hearth.js builds the rest
  cutOut(root, 'UI_Station_Campfire_Stones', () => true);
  // the old cleat, which hung over the deck, and the old rod rest: pier.js makes others
  cutOut(root, 'L06_Coastal_Pier_Props', (p) => (p.x < -4.94 && p.z > 21.70 && p.z < 21.96) || (Math.abs(p.x + 3.80) < 0.21 && p.z > 22.26 && p.z < 22.58));
  root.traverse((o) => { const down = { UI_Campfire_DuckBucket: 0.078, UI_Campfire_SkewerStand: 0.088 }[o.name] ?? (/^UI_BucketDuck_/.test(o.name) && !/^UI_BucketDuck_/.test(o.parent.name) ? 0.088 : 0); if (down) o.position.y -= down; }); // onto the new ash
  cutOut(root, 'L05_Pool_Toys', (p) => POOL_LANTERNS.some(([x, y, z]) => Math.hypot(p.x - x, p.z - z) < 0.42 && Math.abs(p.y - y) < 0.5));
}

/** What of the first draft's room makes way for interior.js: all but the little things on the desk and the shelf, the robe on
 * its rack and the basket by the door. */
function clearRoom(root) {
  cutOut(root, 'L03_Interior_Study_Furniture', (p, material) => {
    if (p.x > -13.2) return false;
    if (Math.hypot(p.x + 16.68, p.y - 1.19, p.z + 7.63) < 0.16) return true; // the clock without hands
    if (p.x > -16.13 || (p.z > -5.2 && p.z < -1.24)) return true; // the table and its seats, the dais
    if (/Hinoki_Warm|Keyaki_Dark|Fusuma|Crimson|Copper_Liner|Brocade_Gold|Moss_Velvet|Pine_Needles|Braided_Cord/.test(material) || p.x < -16.95) return true;
    return p.z < -5.2 ? p.y < 1.075 || /Ema_Cedar/.test(material) || /Urushi/.test(material) || (/Brass/.test(material) && p.z > -6.3) : p.y < 1.165 || (/Brass/.test(material) && p.x > -16.65);
  });
  cutOut(root, 'UI_Station_WatercolorAtelier', (p) => p.x < 3.44); // the easel and its stool: interior.js draws them again
}

/** Frosted lamp glass: brightest where the flame stands behind it. Its glow is set by the hour (see LAMP_GLOW). */
function lampGlass() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Washi_Lantern', color: 0xd8c9a4, emissive: 0xffa84a, emissiveIntensity: 9, roughness: 0.35 });
  const facing = normalView.z.clamp(0, 1), cloud = noise(positionWorld.mul(23)).mul(0.12).add(0.95);
  m.emissiveNode = materialEmissive.mul(facing.mul(facing).mul(0.75).add(0.35)).mul(cloud).mul(vec3(1, 0.94, 0.80));
  m.userData.weathered = true;
  return m;
}

/** Still water filling an outline at y: rings drawn in from its edge toward a line down its middle, close enough together for
 * the swell to bend it. */
function waterSheet(edge, y, [x0, x1, z], rings = 14) {
  const n = Math.ceil(edge.long / 0.3), P = [], I = [];
  for (let k = 0; k < n; k++) { const q = edge.at((k / n) * edge.long), x = q.x + q.nx * 0.03, zz = q.z + q.nz * 0.03, cx = Math.min(x1, Math.max(x0, x)); for (let r = 0; r <= rings; r++) { const t = r / rings; P.push(cx + (x - cx) * t, y, z + (zz - z) * t); } }
  for (let k = 0; k < n; k++) for (let r = 0; r < rings; r++) { const a = k * (rings + 1) + r, b = ((k + 1) % n) * (rings + 1) + r; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const up = new THREE.Vector3(), [a, b, c] = [0, 1, 2].map((q) => new THREE.Vector3().fromArray(P, I[(I.length >> 1) - ((I.length >> 1) % 3) + q] * 3)); up.crossVectors(b.sub(a), c.sub(a));
  if (up.y < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1), 2));
  return g;
}
/** Takes out of a mesh the triangles whose middle is `gone(x, y, z)`, in world space. */
function trim(mesh, gone) {
  const { index, attributes: { position } } = mesh.geometry, keep = [], v = new THREE.Vector3(), mid = new THREE.Vector3(), n = index ? index.count : position.count, at = (i) => (index ? index.getX(i) : i);
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < n; i += 3) {
    mid.set(0, 0, 0); for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(position, at(i + k)));
    mid.divideScalar(3).applyMatrix4(mesh.matrixWorld);
    if (!gone(mid.x, mid.y, mid.z)) keep.push(at(i), at(i + 1), at(i + 2));
  }
  mesh.geometry.setIndex(keep);
}

/** Moves out of a heap, into one of their own, the triangles within the box SLIT: the lip that the copper slide cuts through.
 * `saw`: long triangles are first cut along the box's four lines, all of them, so that no two neighbours part. */
export function lipOf(h, saw = false) {
  const { x0, x1, z0, z1 } = SLIT, lip = { ...h, i: [] }, rest = [], at = (v, k) => h.p[v * 3 + k];
  const between = (a, b, k, line) => {
    if (at(a, 0) - at(b, 0) || at(a, 2) - at(b, 2)) { if (at(a, 0) > at(b, 0) || (at(a, 0) === at(b, 0) && at(a, 2) > at(b, 2))) [a, b] = [b, a]; } // the same point from either side of an edge
    const t = (line - at(a, k)) / (at(b, k) - at(a, k));
    for (const [list, n] of [[h.p, 3], [h.n, 3], [h.s, 4]]) for (let q = 0; q < n; q++) list.push(list[a * n + q] + (list[b * n + q] - list[a * n + q]) * t);
    return h.p.length / 3 - 1;
  };
  if (saw) for (const [k, line] of [[0, x0], [0, x1], [2, z0], [2, z1]]) {
    const cut = [];
    for (let i = 0; i < h.i.length; i += 3) {
      const tri = h.i.slice(i, i + 3), d = tri.map((v) => at(v, k) - line);
      if (d.every((v) => v >= 0) || d.every((v) => v <= 0)) { cut.push(...tri); continue; }
      const sides = [[], []];
      tri.forEach((v, q) => {
        const w = (q + 1) % 3;
        if (d[q] >= 0) sides[0].push(v); if (d[q] <= 0) sides[1].push(v);
        if (d[q] * d[w] < 0) { const m = between(v, tri[w], k, line); sides[0].push(m); sides[1].push(m); }
      });
      for (const side of sides) for (let q = 2; q < side.length; q++) cut.push(side[0], side[q - 1], side[q]);
    }
    h.i = cut;
  }
  for (let i = 0; i < h.i.length; i += 3) {
    const [a, b, c] = [h.i[i], h.i[i + 1], h.i[i + 2]], low = (k) => Math.min(at(a, k), at(b, k), at(c, k)), high = (k) => Math.max(at(a, k), at(b, k), at(c, k));
    (high(0) > x0 + 1e-6 && low(0) < x1 - 1e-6 && high(2) > z0 + 1e-6 && low(2) < z1 - 1e-6 && high(1) > -0.09 && low(1) < 0.09 ? lip.i : rest).push(a, b, c);
  }
  h.i = rest;
  return lip;
}

/** Raises the estate inside `root`, the loaded core. `scans`: its CC0 surfaces; `mirrors`: what the wet floor shows;
 * `stoneLights`: the lights that reach
 * the masonry; `rocks`: the boulders at its foot, lit by `shoreLights`. Returns { lot, lines, group, tick(t) }. */
export function raiseEstate(root, scans, { mirrors = null, stoneLights = null, rocks = [], shoreLights = null } = {}) {
  clearDraft(root);
  const lot = newLot(), lines = layGrounds(lot), group = new THREE.Group();
  raiseConservatory(lot); raiseBathhouse(lot); raiseWaterways(lot); furnishGarden(lot); raisePier(lot);
  const goods = furnishInterior(lot);
  lot.pavingLip = lipOf(lot.paving, true); lot.cutLip = lipOf(lot.cut);
  group.name = 'Estate';
  const brass = agedBrass(), looks = {
    cut: [cutStone(scans.limestone), 'Limestone'], wall: [wallStone(scans.limestone), 'Walls'], sea: [wallStone(scans.limestone, { sea: true }), 'Seawall'], paving: [paving(scans.limestone, mirrors), 'Paving'],
    cutLip: [cutStone(scans.limestone, { slit: true }), 'Limestone_Lip'], pavingLip: [paving(scans.limestone, mirrors, { slit: true }), 'Paving_Lip'],
    tile: [glazedTile(0.105), 'Tiles'], drowned: [glazedTile(0.155, { drowned: true }), 'L01_Emerald_Mosaic_Pools'], iron: [paintedIron(scans.ironpaint), 'Iron'], bars: [paintedIron(scans.ironpaint, { thin: true }), 'Bars'],
    brass: [brass, 'Brass'], trim: [brass, 'Trim'], ash: [ashBed(HEARTH.x, HEARTH.z), 'Ash'], coal: [charcoal(HEARTH.x, HEARTH.z), 'Coals'], kettle: [kettleIron(HEARTH.kettle), 'Kettle'], oak: [timber(scans['wood-grain'], [0.190, 0.084, 0.036], { gloss: 0.46, name: 'M_Kerb_Oak' }), 'Oak'], glow: [lampGlass(), 'Lantern_Sconces'], soil: [soil(), 'Beds'], rock: [seaRock(scans.boulder).mat, 'Kerb'],
    copper: [agedBrass([0.90, 0.400, 0.225], 'M_Copper_Wrought'), 'Copper'], dark: [agedBrass([0.115, 0.085, 0.045], 'M_Bronze_Dark'), 'Bronze'],
    glass: [roofGlass(), 'Panes'], vessel: [glass({ name: 'M_Siphon_Glass', side: THREE.DoubleSide }), 'Vessel'], rising: [risingWater(), 'Rising_Water'], flow: [tubeWater(), 'Tube_Water'],
    wood: [timber(scans['wood-grain'], [0.330, 0.128, 0.046], { gloss: 0.62 }), 'Cedar'], roof: [glazedRoof(), 'Roof'], plaster: [limePlaster(), 'Plaster'], paper: [screenPaper(), 'Screens'], noren: [doorCurtain(), 'Curtain'],
    clay: [terracotta(scans.terracotta), 'Pots'], pale: [cutStone(scans.limestone), 'Bowls'], dim: [timber(scans['wood-grain'], [0.105, 0.040, 0.018], { gloss: 0.7, name: 'M_Cedar_Smoked' }), 'Lattice'], cloth: [cushionCloth(), 'Cushions'], straw: [rope(), 'Cords'], walnut: [timber(scans['wood-grain'], [0.145, 0.055, 0.028], { gloss: 0.95, name: 'M_Walnut' }), 'Walnut'], honey: [timber(scans['wood-grain'], [0.470, 0.262, 0.105], { gloss: 0.55, name: 'M_Cypress' }), 'Cypress'],
    enamel: [enamelled(), 'Goods'], brocade: [brocade(), 'Brocade'], lens: [poolLens(), 'PoolLamps'], straws: [rushMat(), 'L03_Onsen_Interior_Mats'],
  };
  for (const [key, [mat, name]] of Object.entries(looks)) {
    if (!lot[key].i.length) continue;
    if (stoneLights && /^(cut|wall|sea|paving|tile|rock|soil)(Lip)?$/.test(key)) mat.lightsNode = stoneLights;
    const mesh = new THREE.Mesh(meshOf(lot[key]), mat);
    mesh.name = name.startsWith('L0') ? name : `Estate_${name}`;
    mesh.userData.level = /^(glow|paving|pavingLip|drowned|soil|glass|vessel|rising|flow|paper|trim|ash|lens)$/.test(key); // lies flat or shines: casts no shadow, and what reads the mirrors must not
    mesh.renderOrder = { rising: 5, vessel: 8 }[key] ?? 0; // the pillar of water shows what is drawn before it; its glass lies over all
    group.add(mesh);
  }
  const shore = seaRock(scans.boulder), foot = new THREE.Mesh(meshOf(buildRocks(rocks)), shore.mat);
  if (shoreLights) shore.mat.lightsNode = shoreLights;
  foot.name = 'Estate_Shore'; group.add(foot);
  // what a click on the bath house meets: its room, not its thousand sticks
  const { x0, x1, z0, z1, floor } = ROOM, house = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 4.6, z1 - z0).translate((x0 + x1) / 2, floor + 2.3, (z0 + z1) / 2));
  house.name = 'L03_Onsen_Hinoki_Carpentry'; house.visible = false; house.userData.level = true;
  const jetty = new THREE.Mesh(new THREE.BoxGeometry(...PIER_BOX.size).translate(...PIER_BOX.at)); jetty.name = 'L06_Coastal_Pier_Deck'; jetty.visible = false; jetty.userData.level = true;
  const fire = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.5).translate(HEARTH.x, HEARTH.ash + 0.5, HEARTH.z)); fire.name = 'UI_Station_RoastingCampfire'; fire.visible = false; fire.userData.level = true;
  group.add(house, jetty, fire, fountainWater(lines.fountain), springWater(goods.spring), marks(lot.runs), ...goods.meshes);
  root.add(group);

  // the upper pool's water, to its new outline
  const waters = []; root.traverse((o) => { if (o.isMesh && /^L04_Rippling_Sanctuary_Water/.test(o.name) && /Water/.test(o.material?.name)) waters.push(o); });
  if (waters[0]) {
    trim(waters[0], (x, y, z) => y > -0.6 && y < 0.5 && x > -6.8 && x < 13 && z > -6.9 && z < 3.9);
    for (const w of waters) trim(w, (x, y) => y > -0.6 && y < 0.8 && x < -7.6); // the old open-air bath's
    const sheet = new THREE.Mesh(waterSheet(lines.pool, -0.1, [-2.2, 9.5, -1.5]), waters[0].material);
    sheet.name = 'L04_Rippling_Sanctuary_Water_Upper'; group.add(sheet);
  }
  for (const mesh of [...group.children]) if (mesh.name === 'Estate_Trim') onlyNear(mesh); else if (mesh.geometry?.index?.count > 9000 && !mesh.userData.level) coarsen(mesh);
  const kit = { walnut: heap(), brass: heap(), glow: heap(), enamel: heap() }; poolLantern({ ...kit, trim: kit.brass });
  const parts = Object.entries(kit).map(([k, h]) => [k, meshOf(h), looks[k][0]]), lanterns = POOL_LANTERNS.map(([x, y, z, yaw]) => {
    const one = new THREE.Group(); one.name = 'Float_PoolLantern'; one.userData.float = { at: [x, y, z], yaw, weight: 0.55, light: true };
    for (const [k, geometry, mat] of parts) { const o = new THREE.Mesh(geometry, mat); o.name = `PoolLantern_${k}`; o.castShadow = k !== 'glow'; o.receiveShadow = true; o.raycast = () => {}; one.add(o); }
    return one;
  });
  return { lot, lines, group, lanterns, tick: (t) => { shore.uTime.value = t; } };
}
