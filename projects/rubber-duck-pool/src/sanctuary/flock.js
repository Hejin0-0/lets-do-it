import * as THREE from 'three/webgpu';
import { attribute, dot, float, mix, modelWorldMatrix, positionLocal, positionWorld, select, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { letLightThrough } from './floats.js';
import { glass } from './waterworks.js';
import { uStylizedNight, uSunDir } from './stylized-look.js';
import { coarseOf, pair } from './lod.js';
import { noise } from './noise.js';

// The fifteen ducks. The chunks still carry the ducks they were modelled with: each of the fifteen takes the place of one of
// those in the water, and the rest go. The game's rules (a duck's weight, voice, what calls it) are kept by design id, so a
// duck also says which designs' parts it plays; its first is what it goes by while it swims.

/** file: the designs it plays, whose place in the water it takes, its colour, how thick a clear skin it has. */
export const FLOCK = {
  '01-glow_polygon': { plays: ['02-mint', '24-lantern'], swims: 'Duck_Upper_02_mint', hex: '#4fe3b4', coat: 0.5, glow: 0.85 },
  '02-pool_mosaic': { plays: ['23-mosaic', '12-prism'], swims: 'Duck_Upper_12_prism', hex: '#4ba3ad', coat: 0.9 },
  '03-bottle_ship': { plays: ['17-bookbinder'], swims: 'Duck_Upper_14_mint', hex: '#cfe8ee', coat: 0 },
  '04-toy_brick': { plays: ['05-lightning', '21-magnet'], swims: 'Duck_Slide_01_daisy', hex: '#f5c400', coat: 0.5 },
  '05-crochet_plush': { plays: ['04-daisy', '06-cow'], swims: 'Duck_Upper_05_daisy', hex: '#e6c95c', wool: true },
  '06-foil_balloon': { plays: ['03-cherry', '07-heart', '16-cloud'], swims: 'Duck_Upper_16_heart', hex: '#f0439c', coat: 0.6, foil: true },
  '07-yuzu_onsen': { plays: ['01-classic', '15-citrus'], swims: 'Duck_Upper_01_classic', hex: '#f3da86', coat: 0.4 },
  '08-snorkel_diver': { plays: ['08-stars'], swims: 'Duck_Upper_09_stars', hex: '#0fa3ad', coat: 0.5 },
  '09-melon_soda_float': { plays: ['18-ramen'], swims: 'Duck_GrottoIntake_02_lavender', hex: '#2fbf57', coat: 0.3 },
  '10-lavender_dino': { plays: ['10-lavender'], swims: 'Duck_GrottoIntake_00_classic', hex: '#b086e6', coat: 0.4 },
  '11-honeybee_drip': { plays: ['09-tiger'], swims: 'Duck_Slide_02_tiger', hex: '#efae1c', coat: 0.6 },
  '12-mini_astronaut': { plays: ['22-snow-globe'], swims: 'Duck_Upper_00_classic', hex: '#eef2f6', coat: 0.3 },
  '13-koi_pond_crystal': { plays: ['14-terrarium'], swims: 'Duck_Upper_07_cow', hex: '#bfe6ee', coat: 0 },
  '14-starlight_aurora': { plays: ['19-moon'], swims: 'Duck_ReturnTube_01_mint', hex: '#4a4f8f', coat: 0.9 },
  '15-clockwork_musicbox': { plays: ['20-radio', '11-crown', '13-teapot'], swims: 'Duck_SiphonLift_Rising', hex: '#efe9dc', coat: 0.8 },
};
const NAMES = Object.keys(FLOCK), PLAIN = 'base_reference';
/** Who plays a design (the plain duck, if nobody does), and who swims where a modelled duck did. */
export const playerOf = (designId) => NAMES.find((n) => FLOCK[n].plays.includes(designId)) ?? PLAIN;
export const swimmerAt = (nodeName) => NAMES.find((n) => FLOCK[n].swims === nodeName) ?? null;

const isOldDuck = (o) => /^(Duck|TrophyDuck|UI_BucketDuck)_/.test(o?.name ?? '');
/** Who stands where an ornament did: the shelf, the alcove and the porch show the fifteen, the easel's model and the rest by name. */
function ornamentAt(name) {
  const shelf = /Chigaidana_(\d+)/.exec(name);
  if (shelf) return NAMES[Number(shelf[1]) % 12];
  if (/Tokonoma/.test(name)) return NAMES[14];
  if (/Welcome_0(\d)/.test(name)) return NAMES[11 + Number(/Welcome_0(\d)/.exec(name)[1])];
  if (/Atelier/.test(name)) return PLAIN;
  return NAMES.find((n) => FLOCK[n].plays.some((d) => name.endsWith('_' + d.slice(3)))) ?? NAMES[6];
}

/** Loads the flock: name -> a group of meshes, a duck 1 tall that looks along +z. */
export async function hatchFlock(load) {
  const files = [...NAMES, PLAIN], got = await Promise.all(files.map((f) => load(`sanctuary/ducks/${f}.glb`)));
  return new Map(files.map((f, i) => [f, preen(got[i].gltf.scene, f)]));
}
/** A new duck to put in the scene, sharing its shapes and stuffs with every other of its kind. */
export function duckling(flock, name) {
  const duck = flock.get(name).clone();
  duck.children.forEach((c) => { c.raycast = THREE.Mesh.prototype.raycast; });
  return duck;
}

/** Puts the flock where the modelled ducks are under `root`, and takes the ones nobody replaces away. */
export function recast(root, flock) {
  const old = [];
  root.traverse((o) => { if (isOldDuck(o) && !isOldDuck(o.parent)) old.push(o); });
  for (const o of old) {
    const name = o.name.startsWith('Duck_') ? swimmerAt(o.name) : ornamentAt(o.name);
    if (!name) { o.removeFromParent(); continue; }
    o.clear();
    for (const c of duckling(flock, name).children.slice()) { c.name = `${o.name}_${c.name}`; o.add(c); if (c.geometry.userData.coarse) pair(c, new THREE.Mesh(c.geometry.userData.coarse, c.material)); }
  }
  return old.length;
}

/** Sorts a loaded duck's parts by what they are made of: skins with their own pictures, small plain things (merged), glass,
 * liquid, and what hangs in it. */
function preen(scene, name) {
  scene.updateMatrixWorld(true);
  const duck = new THREE.Group(), beads = [], inner = [], kit = FLOCK[name] ?? { coat: 0.4 };
  const add = (geometry, material, part) => { const m = new THREE.Mesh(geometry, material); m.name = part; duck.add(m); return m; };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, g = o.geometry.clone().applyMatrix4(o.matrixWorld), c = m.color;
    if (m.map) add(g, dressed(m, kit), duck.children.some((k) => k.name === 'DuckBody') || !/tripo/.test(m.name) ? 'Part' : 'DuckBody');
    else if (/Helmet|Bottle$|Glass_Koi$/.test(m.name)) add(plainly(g), shell(m), 'Glass_Shell');
    else if (/Water$/.test(m.name)) add(plainly(g), tinted(m.name, c.clone().multiplyScalar(0.34), 0.24), 'Glass_Liquid').renderOrder = -1;
    else if (/Jelly/.test(m.name)) { const j = add(plainly(g), tinted(m.name, c, 0.66), 'DuckBody'); j.material.depthWrite = true; }
    else if (/Bubble|Ice/.test(m.name)) inner.push(plainly(g, m));
    else beads.push(plainly(g, m));
  });
  if (beads.length) add(mergeGeometries(beads), beadStuff(), 'Beads');
  if (inner.length) { const m = tinted('M_Duck_Ice', new THREE.Color(1, 1, 1), 0.42); m.vertexColors = true; add(mergeGeometries(inner), m, 'Glass_Inner').renderOrder = -2; }
  for (const { geometry: g, material: m } of duck.children) if (!m.transparent && (g.index?.count ?? g.attributes.position.count) > 9000) g.userData.coarse = coarseOf(g, 0.02); // for mirrors and shadows
  // the biggest part is the body, for whoever looks for one
  if (!duck.children.some((k) => k.name === 'DuckBody')) duck.children.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a)).name += '_DuckBody';
  return duck;
}
/** Only what merged parts share; with `m`, its colour on every point, and how rough and how metal it is. */
function plainly(g, m) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!m) return g;
  const n = g.attributes.position.count, C = new Float32Array(n * 3), S = new Float32Array(n * 2), c = m.emissive.getHex() ? m.emissive : m.color;
  for (let i = 0; i < n; i++) { c.toArray(C, i * 3); S.set([Math.max(m.roughness, 0.06), m.metalness], i * 2); }
  return g.setAttribute('color', new THREE.BufferAttribute(C, 3)).setAttribute('stuff', new THREE.BufferAttribute(S, 2));
}

/** A skin with its own pictures, as its maker painted it, in a clear coat; thin ones let a little sun through. */
function dressed(from, { coat = 0, wool = false, foil = false, glow = 0 }) {
  const m = new THREE.MeshPhysicalNodeMaterial();
  for (const k of ['name', 'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'side']) m[k] = from[k];
  m.color.copy(from.color); m.normalScale.copy(from.normalScale);
  m.clearcoat = coat; m.clearcoatRoughness = 0.08;
  if (wool) { m.sheen = 0.9; m.sheenRoughness = 0.5; m.sheenColor.set(0xffe9b0); }
  if (glow) { const lit = texture(m.map).rgb; m.emissiveNode = lit.mul(lit).mul(uStylizedNight.mul(glow).add(0.04)); }
  if (coat && !foil) letLightThrough(m, { ink: texture(m.map).rgb, share: 0.10, bulk: 0.16, sunDir: uSunDir, coat: true });
  m.userData.weathered = true;
  return m;
}
let beadsMade = null;
/** Eyes, beaks, pebbles, collars: a colour and a gloss of their own on every point. */
function beadStuff() {
  if (beadsMade) return beadsMade;
  const m = beadsMade = new THREE.MeshPhysicalNodeMaterial({ name: 'M_Duck_Beads', clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
  m.colorNode = attribute('color', 'vec3'); m.roughnessNode = attribute('stuff', 'vec2').x; m.metalnessNode = attribute('stuff', 'vec2').y;
  m.userData.weathered = true;
  return m;
}
function tinted(name, color, opacity) {
  const m = new THREE.MeshPhysicalNodeMaterial({ name: 'M_Duck_' + name, color, opacity, transparent: true, depthWrite: false, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  letLightThrough(m, { ink: vec3(color.r, color.g, color.b), share: 0.45, bulk: 0.38, sunDir: uSunDir, coat: true });
  m.userData.weathered = true;
  return m;
}
/** A blown shell. Under water it is all but gone, as glass is there: the pool draws what is inside it. */
function shell(from) {
  const m = glass({ name: 'M_Duck_Shell', side: from.side }), at = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).y;
  const level = select(at.greaterThan(-1), float(-0.10), float(-2.18)), afloat = at.sub(level).abs().lessThan(0.16);
  m.maskNode = afloat.and(positionWorld.y.lessThan(level)).not();
  m.userData.weathered = true;
  return m;
}

/** The plain duck wearing a painting of a duck: seen from either side it is the duck on the sheet, painted over where that
 * was (the study's duck: its middle and size, its eyes and its bill, of the sheet's width and height from the top left).
 * Its own eyes stay; its bill takes the painted bill's colours, and where the sheet has those the skin takes what is beside them. */
const DRAWN = { mid: [0.3867, 0.4766], size: [0.2400, 0.3125], bill: [0.4700, 0.4260, 0.046, 0.044], eyes: [[0.4225, 0.3985, 0.017, 0.021], [0.4795, 0.3780, 0.010, 0.017]] };
export function wearPainting(duck, picture) {
  duck.traverse((o) => {
    if (!o.isMesh || !o.material.map) return;
    const m = o.material = o.material.clone(), own = texture(m.map).rgb, p = positionLocal;
    const eye = smoothstep(0.16, 0.05, own.r), bill = smoothstep(0.42, 0.30, own.g.div(own.r.max(0.02))).mul(smoothstep(0.42, 0.48, p.y));
    const at = (q) => texture(picture, vec2(q.x, q.y.oneMinus())).rgb, { mid, size } = DRAWN;
    const beside = (q, [x, y, rx, ry]) => { const d = q.sub(vec2(x, y)).div(vec2(rx, ry)); return vec2(x, y).add(d.div(d.length().clamp(0.02, 1)).mul(vec2(rx, ry))); };
    const flat = vec2(p.z.mul(size[0] / 1.149 * 0.92).add(mid[0]), p.y.sub(0.5).mul(-size[1] * 0.92).add(mid[1]));
    const skin = at([DRAWN.bill, ...DRAWN.eyes].reduce(beside, flat)), [bx, by, brx, bry] = DRAWN.bill;
    const beak = at(vec2(bx, by).add(vec2(p.z.sub(0.46).mul(4), p.y.sub(0.66).mul(-5)).clamp(-0.6, 0.6).mul(vec2(brx, bry))));
    m.colorNode = mix(mix(skin, beak, bill), own, eye);
    m.userData.weathered = true;
  });
}

const uRoast = uniform(0).onObjectUpdate(({ object }) => object.userData.roast?.level ?? 0), uHeat = uniform(0).onObjectUpdate(({ object }) => object.userData.roast?.heat ?? 0);
const roastable = new Map();
/** A skin that browns as a marshmallow does: in patches and from below, tan, then brown, then black, with the last of
 * the fire still in the cracks of the black. */
function toRoast(from) {
  if (roastable.has(from)) return roastable.get(from);
  const m = from.clone(), p = positionLocal, patch = noise(p.mul(4.2)).mul(0.62).add(noise(p.mul(11)).mul(0.28)).mul(0.6).add(0.5), low = float(1).sub(p.y.clamp(0, 1));
  const brown = smoothstep(0.02, 0.5, uRoast.mul(1.6).sub(patch.mul(0.55)).add(low.mul(uRoast).mul(0.3))), black = smoothstep(0, 0.3, uRoast.sub(0.72).mul(1.9).sub(patch.mul(0.38)));
  const own = vec3(from.colorNode ?? (from.map ? texture(from.map).rgb.mul(from.color) : from.color)), light = dot(own, vec3(0.3, 0.59, 0.11));
  const tan = mix(vec3(0.95, 0.56, 0.20), vec3(0.36, 0.135, 0.035), smoothstep(0.4, 0.85, uRoast.add(patch.sub(0.5).mul(0.5))));
  m.colorNode = mix(mix(own, tan.mul(light.mul(0.95).add(0.06)), brown.mul(0.92)), vec3(0.016, 0.012, 0.010), black);
  m.roughnessNode = mix(mix(float(from.roughnessNode ?? (from.roughnessMap ? texture(from.roughnessMap).g.mul(from.roughness) : from.roughness)), float(0.55), brown), float(0.92), black);
  m.metalnessNode = float(from.metalnessNode ?? (from.metalnessMap ? texture(from.metalnessMap).b.mul(from.metalness) : from.metalness)).mul(float(1).sub(brown));
  if (from.clearcoat) m.clearcoatNode = float(from.clearcoat).mul(float(1).sub(brown.mul(0.55))).mul(float(1).sub(black));
  if (from.transparent) m.opacityNode = mix(float(from.opacityNode ?? from.opacity), float(0.96), brown.mul(0.8));
  const crack = smoothstep(0.045, 0, noise(p.mul(7)).abs()).mul(black).mul(smoothstep(-0.1, 0.35, noise(p.mul(3.1).add(5))));
  m.emissiveNode = vec3(from.emissiveNode ?? 0).mul(float(0.22).mul(float(1).sub(brown)))   /* (beside a fire a duck's own glow is next to nothing) */.add(vec3(1, 0.20, 0.025).mul(crack.mul(uHeat.mul(1.6).add(0.10)))).add(vec3(0.30, 0.08, 0.01).mul(uHeat.mul(brown).mul(0.10)));
  m.receivedShadowPositionNode = null; // (no light through it any more: that kept its old colour)
  m.userData.weathered = true;
  roastable.set(from, m);
  return m;
}
/** Make a duck one that can be roasted: how far it has gone (level 0..1) and how hot it is now (heat 0..1) are its own. */
export function roasting(duck) {
  const roast = { level: 0, heat: 0 };
  duck.traverse((o) => { if (o.isMesh) { o.userData.roast = roast; o.material = toRoast(o.material); } });
  return roast;
}
