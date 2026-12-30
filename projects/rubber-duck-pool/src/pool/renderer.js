// Rubber Duck Pool's renderer: the shared diorama renderer in bright midday light, with the courtyard's ground
// (big pale travertine pavers, the colonnade's terracotta floor, white stone coping round the pools, the lawn and
// the planters' grass, the beach's sand outside; under the water small glossy tiles with a darker band at the
// waterline and a mosaic rubber duck on the big pool's floor), its cut faces as a cliff of bedded rock down into
// the water (hidden under the island's ground, island.js, drawn as a layer of its own: sand, turf, rocky banks), in
// place of the studio a sky, and the open sea to the horizon: a mesh of rings round the block raised and pushed by the
// waves (ocean.js, ocean-gpu.js), calmer and turquoise over the shallows, the sky in it, the sun's glitter, whitecaps
// and the surf along the shore. By night the lamps (props.js LAMPS) light the ground, the grass and the props round
// them. Everything else is parts.
import { LIGHT_WGSL, loadLight } from './light.js';
import { createDioramaRenderer, UO } from '@lid/diorama/renderer.js';
import { partsWGSL, partsLayer, MAT } from '@lid/diorama/parts.js';
import { P } from './layout.js';
import { DESIGNS, MAX_DUCKS } from './ducks.js';
import { DUCK_SHAPE } from './duck-shape.js';
import { drawDucks, drawHats } from './scene.js';
import { OCEAN, oceanSpectrum } from './ocean.js';
import { FX_MAX, FX_FLOATS } from './fx.js';
import { CRITTER } from './critters.js';
import { gullMesh } from './gull.js';
import { FEET } from './feet.js';
import { BOTTLE_LINE, OWN, PLACEMENTS, PROP_FLOATS, LAMPS, OAR_RATE, SHAPES, seenRuns } from './props.js';
import { HOUSE, RESTS } from './house-plan.js';
import { inHouse } from './house.js';
import { isleBlades, isleMesh, ISLE_WGSL, JETTY } from './island.js';
import { SHORE, cutAt, shoreField } from './shore.js';
import { ATLAS, CELLS, RING, loadClouds } from './clouds.js';
import { starsWGSL } from './stars.js';
import { POOL_LIGHTS } from './architecture-lighting.js';
import { COOLER_SITES } from './cooler-sites.js';
import { SAND } from './title.js';

// the sea's mesh: rings from under the block's edge out to the horizon, each a little farther apart than the last, but close
// together where the beach's waves break (their fronts are a hand wide)
const OC_SEGS = 384, OC_R0 = P.HALF * 0.9, OC_R1 = 3000, OC_RADII = [OC_R0];
for (let r = OC_R0; r < OC_R1;) OC_RADII.push(r = r > 7.4 && r < 12.4 ? r + 0.055 : r * 1.0205);
const OC_RINGS = OC_RADII.length - 1;
function oceanMesh() {
  const vert = new Float32Array((OC_RINGS + 1) * OC_SEGS * 2), index = new Uint32Array(OC_RINGS * OC_SEGS * 6);
  for (let j = 0; j <= OC_RINGS; j++) {
    const r = OC_RADII[j];
    for (let i = 0; i < OC_SEGS; i++) { const a = (i / OC_SEGS) * Math.PI * 2; vert[2 * (j * OC_SEGS + i)] = r * Math.cos(a); vert[2 * (j * OC_SEGS + i) + 1] = r * Math.sin(a); }
  }
  let k = 0;
  for (let j = 0; j < OC_RINGS; j++) for (let i = 0; i < OC_SEGS; i++) {
    const a = j * OC_SEGS + i, b = j * OC_SEGS + ((i + 1) % OC_SEGS);
    index.set([a, a + OC_SEGS, b, b, a + OC_SEGS, b + OC_SEGS], k); k += 6;
  }
  return { vert, index };
}
const VB_OCEAN = [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }];

// the feet no grass grows through, as discs (x, z, radius): the parasols' bases and two to each cooler
/** The string of bulbs in the pool house, from its middle (written out where they are used: a table looked up in a loop is copied for every pixel). */
const BULBS = [[-0.60, 0.99, 0.25], [-0.42, 0.99, -0.46], [0.0, 1.00, -0.48], [0.42, 0.99, -0.46], [0.60, 0.99, 0.25]].map((b) => `vec3f(${b.map((v) => v.toFixed(3)).join(', ')})`);
/** FEET in bunches of eight neighbours at most, each with the circle round all it can touch: a pixel asks the few bunches first. */
const BUNCHES = (function split(q) {
  if (q.length <= 8) {
    const c = [0, 1].map((k) => (Math.min(...q.map((o) => o[k] - o[2])) + Math.max(...q.map((o) => o[k] + o[2]))) / 2);
    return [{ q, c, r: 0.135 + Math.max(...q.map((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) + o[2])) }];
  }
  const span = [0, 1].map((k) => Math.max(...q.map((o) => o[k])) - Math.min(...q.map((o) => o[k]))), k = span[0] > span[1] ? 0 : 1, by = q.slice().sort((a, b) => a[k] - b[k]);
  return [...split(by.slice(0, by.length >> 1)), ...split(by.slice(by.length >> 1))];
})(FEET);
const LAWN_FEET = [...PLACEMENTS.filter((p) => p.model === 'parasol' && Math.abs(p.at[1] - P.LAWN) < 0.05).map((p) => [p.at[0], p.at[2], 0.165]),
  ...COOLER_SITES.filter((s) => Math.abs(s.at[1] - P.LAWN) < 0.05).flatMap((s) => [-1, 1].map((k) => [s.at[0] + k * 0.085 * Math.cos(s.yaw), s.at[2] - k * 0.085 * Math.sin(s.yaw), 0.115]))];
/** Palette slots beyond the core's ground (0 grass). SKY's w is how far into night it is (0 day, 1 night), HAZE's the
 * sidereal time (radians: how far the stars have turned). */
export const PAL = { TILE: 10, TILE2: 11, GROUT: 12, STONE: 13, STONE2: 14, COPING: 15, MOSAIC: 16, BEAK: 17, CONCRETE: 18, BAND: 19, SAND: 20, TERRACOTTA: 21, TUB: 22,
  SKY: 23, HAZE: 24, SEA: 25, SHALLOW: 26, ROCK: 27, ROCK2: 28, WEED: 29,
  LID: 30, TITLE: 31, AFLOAT: 1, HOUSE: 4, PRESS: 7 };   // PRESS: three things on the grass (where, how wide, how much of their weight is on it); LID: no colour but where the light over the cooler's lid is, and how bright; TITLE: the wave that takes the title (title.js wave)

// The open sea lies at SEA, far below the terrace: the courtyard stands on a cliff out of it. The open sea's shading is
// here (the sea's layer calls it), as is the sea past the end of its mesh, a sliver at the horizon.
const backdrop = (variance) => /* wgsl */ `
${starsWGSL()}
fn fbm(p: vec2f) -> f32 {
  var s = 0.0; var a = 0.5; var q = p;
  for (var i = 0; i < 5; i++) { s += a * vnoise(q); q = mat2x2f(1.62, 1.22, -1.22, 1.62) * q + vec2f(1.7, 9.2); a *= 0.5; }   // each layer turned, so no grid shows through
  return s;
}
// the sky: deep overhead, pale at the horizon, a glow round the sun
fn skyBase(rd: vec3f) -> vec3f {
  let lowS = 1.0 - smoothstep(0.05, 0.4, U.sun.y);
  var c = mix(U.pal[${PAL.HAZE}].rgb, U.pal[${PAL.SKY}].rgb, pow(max(rd.y, 0.0), mix(0.32, 0.75, lowS)));   // a low sun's glow climbs higher up the sky
  let sd = max(dot(rd, U.sun.xyz), 0.0);
  let low = 1.0 - smoothstep(0.05, 0.4, U.sun.y);   // a low sun spreads a wide golden glow
  return c + sunC() * (0.04 * pow(sd, 4.0) + 0.16 * pow(sd, 48.0) + low * vec3f(1.0, 0.74, 0.42) * (0.10 * pow(sd, 3.0) + 0.34 * pow(sd, 24.0)));
}
// the clouds (clouds.js): cards standing round the island, each lit by its six pictures as the sun stands to it. px: how far
// rd turns from one pixel to the next. Its colour comes multiplied by its alpha
const CLOUD_CELL = array<vec4f, ${Object.keys(CELLS).length}>(${Object.values(CELLS).map(([x, y, w]) => `vec4f(${[x / ATLAS[0], y / ATLAS[1], w / ATLAS[0], w / 2 / ATLAS[1]].map((v) => v.toFixed(5)).join(', ')})`).join(', ')});
const CLOUD_RING = array<vec4f, ${RING.length}>(${RING.map(([name, turn, foot, wide, flip]) => `vec4f(${(turn * 2 * Math.PI).toFixed(4)}, ${foot.toFixed(3)}, ${(flip ? -wide : wide).toFixed(3)}, ${Object.keys(CELLS).indexOf(name)}.0)`).join(', ')});
fn clouds(rd: vec3f, px: f32) -> vec4f {
  let L = U.sun.xyz; let night = U.pal[${PAL.SKY}].w; let lowSun = 1.0 - smoothstep(0.06, 0.4, L.y);
  let zen = U.pal[${PAL.SKY}].rgb; let haze = U.pal[${PAL.HAZE}].rgb;
  let through = 0.10 + 2.8 * pow(max(dot(rd, L), 0.0), 10.0);   // thin edges blaze toward the sun
  let tint = mix(vec3f(1.0), haze / max(max(haze.r, haze.g), haze.b), 0.85 * lowSun);   // a low sun's light has come through the glowing air
  var o = vec4f(0.0);
  for (var k = 0; k < ${RING.length}; k++) {
    let q = CLOUD_RING[k]; let az = q.x + U.eye.w * 0.012 * q.y;
    let c = vec2f(cos(az), sin(az)); let d = dot(rd.xz, c);
    if (d < 0.2) { continue; }
    let wide = abs(q.z); let turned = sign(q.z);
    let uv = vec2f(0.5 + turned * dot(rd.xz, vec2f(-c.y, c.x)) / (d * wide), 0.84 - (rd.y / d - q.y) / (0.5 * wide));
    if (any(abs(uv - 0.5) > vec2f(0.5))) { continue; }
    let cell = CLOUD_CELL[i32(q.w)]; let at = cell.xy + uv * cell.zw; let lod = log2(max(px * cell.z * ${ATLAS[0]}.0 / wide, 1.0));
    let a = textureSampleLevel(layerTex, layerS, at, 0, lod); let b = textureSampleLevel(layerTex, layerS, at, 1, lod);
    let l = vec3f(turned * dot(L.xz, vec2f(-c.y, c.x)), L.y, dot(L.xz, c)); let w = l * l;   // the sun: to the card's right, over it, behind it
    let sun = w.x * select(a.g, a.r, l.x > 0.0) + w.y * select(b.r, a.b, l.y > 0.0) + w.z * select(b.g, b.b * 1.5 * through * (1.0 - 0.72 * night), l.z > 0.0);
    let air = a.b * zen * mix(0.60, 0.85, lowSun) + (a.r + a.g + b.g) / 3.0 * haze * mix(0.40, 0.16, lowSun) + b.r * haze * mix(0.22, 0.30, lowSun);   // the sky over it, the glow all round it, the light off the sea
    let far = mix(0.62, 1.0, smoothstep(0.012, 0.045, q.y));   // the air between
    let col = (sunC() * tint * sun * mix(mix(0.70, 0.72, lowSun), 0.24, night) + air * (1.0 + 0.3 * night)) * far;
    o = vec4f(col, a.a * far) + o * (1.0 - a.a * far);
  }
  return o;
}
// drawn before the scene into a picture of their own, which the sky reads (renderer.js: spec.sky)
var<private> CLOUDS: vec4f;
struct SkyOut { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vsSky(@builtin(vertex_index) i: u32) -> SkyOut {
  var o: SkyOut; o.ndc = vec2f(f32(i & 1u), f32(i >> 1u)) * 4.0 - 1.0; o.pos = vec4f(o.ndc, 0.0, 1.0); return o;
}
@fragment fn fsSky(i: SkyOut) -> @location(0) vec4f {
  let a = V.inv * vec4f(i.ndc, 0.0, 1.0); let b = V.inv * vec4f(i.ndc, 1.0, 1.0); let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  let px = length(fwidth(rd));
  if (rd.y <= 0.0) { return vec4f(0.0); }
  return clouds(rd, px);
}
/** A clear noon's blue over c, paler to the horizon, up at y; gone by a low sun and by night. */
fn noon(c: vec3f, y: f32, much: f32) -> vec3f {
  return mix(c, mix(vec3f(0.31, 0.98, 1.90), vec3f(0.04, 0.38, 1.12), smoothstep(0.0, 0.42, y)) * dot(sunC(), vec3f(0.15)), much * smoothstep(0.06, 0.4, U.sun.y) * (1.0 - U.pal[${PAL.SKY}].w));
}
fn sky(rd: vec3f) -> vec3f {
  var c = skyBase(rd);
  if (rd.y > 0.0) {
    let cl = CLOUDS;
    let night = U.pal[${PAL.SKY}].w;
    c = noon(c, rd.y, 0.92);
    if (night > 0.0) { c += starSky(rd, U.pal[${PAL.HAZE}].w, U.eye.w) * smoothstep(0.03, 0.2, rd.y) * smoothstep(0.55, 1.0, night) * (1.0 - cl.a); }
    c = c * (1.0 - cl.a) + cl.rgb;
  }
  let sd = dot(rd, U.sun.xyz);
  return c + sunC() * 5.0 * smoothstep(0.99975, 0.9999, sd) * (1.0 - CLOUDS.a);
}
/** The sky as the sea mirrors it along r: one layer of cloud, placed by where the flat sea would mirror it (flat) — found
 * along r, each ripple would pick its own scrap of cloud, a speckle that crawls. */
fn skyMirrored(r: vec3f, flat: vec3f) -> vec3f {
  var c = noon(skyBase(r), r.y, 0.80);
  let p = flat.xz / (flat.y + 0.1) * 0.9 + vec2f(U.eye.w * 0.004, U.eye.w * 0.0015);   // big clouds
  let d = fbm(p);
  let lowSun = 1.0 - smoothstep(0.06, 0.4, U.sun.y);
  let a = smoothstep(0.34 - 0.14 * lowSun, 0.80 - 0.08 * lowSun, d) * smoothstep(0.0, 0.25, r.y) * 0.8;
  let night = U.pal[${PAL.SKY}].w;
  c = mix(c, mix(U.pal[${PAL.HAZE}].rgb, vec3f(1.25, 1.22, 1.18), 0.6 * (1.0 - night)) * (1.0 - 0.7 * night), a * 0.9);
  let low = lowSun * (1.0 - night);   // clouds toward a low sun catch its light on their edges; their thick middles go dusky violet
  c = mix(c, c * vec3f(0.58, 0.5, 0.66), low * a * (0.45 + 0.4 * smoothstep(0.6, 0.85, d)));   // dusky against the glowing sky
  let toL = max(dot(r, U.sun.xyz), 0.0);
  return c + sunC() * (low * a * (1.0 - smoothstep(0.55, 0.85, d)) * pow(toL, 5.0) * 1.4 + night * 0.10 * pow(toL, 3.0));   // and by night the moon's own glow, wide and faint
}
// what reflections see: the sky above, the sea below the horizon
fn envOpen(r: vec3f) -> vec3f {
  if (r.y > 0.0) { return skyBase(r); }
  return mix(U.pal[${PAL.HAZE}].rgb * 0.8, U.pal[${PAL.SEA}].rgb * 1.5, smoothstep(0.0, -0.3, r.y));
}
${LIGHT_WGSL}
// ----- inside the pool house (house.js houseLight: its palette slots): too small for the light's grid, and lit by what is in it -----
const HOUSE_AT = vec3f(${HOUSE.at.map(f).join(', ')});
const SUNBED = vec3f(${inHouse('tan', [0, 0.17, 0.05]).map((v, i) => f(v - HOUSE.at[i])).join(', ')});
const JUG = vec3f(${inHouse('blend', [-0.1, 0.35, 0]).map((v, i) => f(v - HOUSE.at[i])).join(', ')});
override INDOORS: bool = false;   // the shaders come twice, without all this and with it (the layers' twin): by far most frames never look into the house, and even skipped it costs a millisecond
const RESTS = array<vec4f, ${RESTS.length}>(${RESTS.map((r) => `vec4f(${[r[0], r[1], r[2], r[5]].map(f).join(', ')})`).join(', ')});
const RESTS_OVER = array<vec2f, ${RESTS.length}>(${RESTS.map((r) => `vec2f(${f(r[3])}, ${f(r[4])})`).join(', ')});
/** How much of the room's light reaches a place that looks up, by what stands on it or over it (house-plan.js) and by the duck that sits there. */
fn touched(q: vec3f) -> f32 {
  var s = 1.0;
  for (var k = 0; k < ${RESTS.length}; k++) {
    let e = RESTS[k]; if (abs(q.y - 0.007 - e.y) > 0.009) { continue; }
    let o = abs(q.xz - e.xz) - RESTS_OVER[k]; let d = length(max(o, vec2f(0.0))) + min(max(o.x, o.y), 0.0) - max(e.w, 0.0);
    if (e.w < 0.0) { s *= 1.0 - 0.52 * smoothstep(0.060, -0.075, d); } else if (d < 0.09) { let a = abs(d); s *= 1.0 - 0.46 * exp(-a / 0.0045) - 0.26 * exp(-a / 0.020); }
  }
  let g = U.pal[${PAL.HOUSE + 2}].zw; let up = floor((g.y + 2.0) * 0.25);
  if (!OWN && abs(q.y - 0.010 - up / 200.0) < 0.022) { let a = max(length(q.xz - vec2f(g.x, g.y - 4.0 * up)) - 0.040, 0.0); s *= 1.0 - 0.46 * exp(-a / 0.007) - 0.28 * exp(-a / 0.028); }
  return s;
}
var<private> TOUCHED: f32 = 1.0;
var<private> OWN: bool = false;   // it is the duck itself that is lit: what it stands on is dark, not it
var<private> ROOM: vec4f = vec4f(0.0);   // where in the house this is (its own lengths), and whether it is in it
fn enterRoom(p: vec3f, n: vec3f) {
  if (U.pal[${PAL.HOUSE + 1}].w < 0.5) { return; }
  let q = p - HOUSE_AT + n * 0.004;
  let hole = length(q.yz - vec2f(${f(HOUSE.window.y)}, 0.0)) < ${f(HOUSE.window.r + 0.03)} && q.x < 0.0 && q.x > -0.90;
  let cut = abs(q.x) < 1.12 && q.z > 0.52 && dot(n, vec3f(0.0, 0.0, 1.0)) > -0.5;   // the walls' ends, where its front was taken away
  if ((hole || cut || abs(q.x) < ${f(HOUSE.x + 0.004)}) && q.z > ${f(HOUSE.back - 0.004)} && q.z < ${f(HOUSE.front + 0.10)} && q.y > 0.05 && q.y < 1.62 - 0.52 * abs(q.x)) { ROOM = vec4f(q, select(1.0, 2.0, cut && abs(q.x) > ${f(HOUSE.x + 0.004)})); if (n.y > 0.5) { TOUCHED = touched(q); } }
}
fn falloff(to: vec3f, n: vec3f, k: f32) -> f32 { let d2 = dot(to, to); return max(dot(n, to) * inverseSqrt(d2 + 1e-5) * 0.78 + 0.22, 0.0) / (1.0 + d2 * k); }
/** The light on a face in the house: the open front's sky, the round window's, the string of bulbs, what the ivory walls throw about; less of it in the corners. */
fn roomLight(n: vec3f) -> vec3f {
  let q = ROOM.xyz; let day = 1.0 - U.pal[${PAL.SKY}].w; let air = mix(U.pal[${PAL.SKY}].rgb, U.pal[${PAL.HAZE}].rgb, 0.62);
  if (q.x < -${f(HOUSE.x + 0.006)} && q.z < 0.5) { return air * (1.25 + 0.5 * n.y) + vec3f(1.0, 0.93, 0.80) * 0.45 * day; }   // the round window's reveal: the light of outdoors
  var c = air * (0.62 + 0.34 * n.z + 0.14 * n.y) * smoothstep(-2.1, 0.7, q.z);
  c += air * 1.5 * falloff(vec3f(-${f(HOUSE.x)}, ${f(HOUSE.window.y)}, 0.0) - q, n, 9.0);
  let s = ${BULBS.map((b) => `falloff(${b} - q, n, 5.5)`).join(' + ')};
  c += vec3f(1.0, 0.74, 0.46) * s * mix(0.62, 0.15, day);
  c += vec3f(1.0, 0.94, 0.86) * mix(0.035, 0.40, day);
  let g = vec3f(${f(HOUSE.x)} - abs(q.x), q.z + ${f(-HOUSE.back)}, q.y - ${f(HOUSE.floor)}); let near = exp(-max(g, vec3f(0.0)) * vec3f(13.0, 13.0, 16.0)) * (vec3f(1.0) - abs(vec3f(n.x, n.z, n.y)));
  c *= (1.0 - 0.42 * near.x) * (1.0 - 0.42 * near.y) * (1.0 - 0.46 * near.z) * TOUCHED;
  let h = U.pal[${PAL.HOUSE}];
  c += vec3f(0.34, 0.42, 1.15) * h.x * 2.6 * falloff(SUNBED - q, n, 34.0);
  c += U.pal[${PAL.HOUSE + 1}].rgb * h.w * 0.9 * falloff(JUG - q, n, 60.0);
  return c;
}
/** What else dims the sun at a place: the clouds that drift between, broad and soft, seen on the sea more than on the island. */
fn lightHere(wp: vec3f, n: vec3f) -> f32 {
  let p = (U.Minv * vec4f(wp, 1.0)).xyz;
  lookUpLight(p, (U.Minv * vec4f(n, 0.0)).xyz); if (INDOORS) { enterRoom(p, (U.Minv * vec4f(n, 0.0)).xyz); if (ROOM.w > 1.5) { return 0.25; } if (ROOM.w > 0.5) { return 1.0 - 0.85 * U.pal[${PAL.SKY}].w; } }   // (the moon in at the open side only stains the lamplit wall)
  let q = (p.xz + U.sun.xz * 6.0) * 0.045 + vec2f(U.eye.w * 0.012, U.eye.w * 0.004);
  let shade = smoothstep(0.52, 0.74, vnoise(q) * 0.72 + vnoise(q * 2.7 + 5.0) * 0.28);
  return 1.0 - shade * mix(0.10, 0.34, smoothstep(9.0, 26.0, length(p.xz - vec2f(1.7, 1.0))));
}
// where something stands between, what it throws back in place of the sky
fn env(r: vec3f) -> vec3f {
  if (INDOORS && ROOM.w > 0.5) {
    let q = ROOM.xyz; let day = 1.0 - U.pal[${PAL.SKY}].w; var spots = vec3f(0.0);
    let win = normalize(vec3f(-${f(HOUSE.x)}, ${f(HOUSE.window.y)}, 0.0) - q); spots += U.pal[${PAL.HAZE}].rgb * 1.6 * smoothstep(0.90, 0.97, dot(r, win));
    spots += vec3f(1.0, 0.72, 0.42) * 2.4 * (${BULBS.map((b) => `smoothstep(0.985, 0.998, dot(r, normalize(${b} - q)))`).join(' + ')});
    spots += vec3f(1.0, 0.96, 0.88) * day * 1.1 * smoothstep(0.35, 0.62, r.z) * smoothstep(-0.10, 0.12, r.y) * smoothstep(0.75, 0.45, r.y);
    return spots + mix(roomLight(r) * vec3f(0.92, 0.86, 0.78) * smoothstep(-1.1, 0.5, r.y), envOpen(r), smoothstep(0.30, 0.75, r.z) * 0.7);
  }
  let seen = smoothstep(0.12, 0.72, skySeen(r));
  return mix(thrown(r) * sunC() * 0.55 + U.pal[${PAL.HAZE}].rgb * vec3f(0.20, 0.17, 0.14), envOpen(r), max(seen, 0.0));
}
fn ambient(n: vec3f) -> vec3f {
  if (INDOORS && ROOM.w > 0.5) { return roomLight((U.Minv * vec4f(n, 0.0)).xyz); }
  // the sky's fill, weaker than the sun by about two to one by day (the bright, soft shade of the resort's sheets) and
  // four to one by night; a face turned to the sun sees the glowing haze round it, one turned away the sky's blue
  let toward = dot(n.xz, normalize(U.sun.xz + vec2f(1e-5)));
  let day = 1.0 - U.pal[${PAL.SKY}].w;   // by day the pale stone and sand all round throw warm light into the shade; by night there is none to throw
  let low = day * (1.0 - smoothstep(0.1, 0.5, U.sun.y));   // a low sun reddens the light, not the shade: that keeps the blue overhead
  let up = mix(U.pal[${PAL.SKY}].rgb, U.pal[${PAL.HAZE}].rgb, clamp(0.45 + 0.4 * toward + 0.3 * day - 0.5 * low, 0.0, 1.0)) * mix(vec3f(0.56), mix(vec3f(0.80, 0.735, 0.66), vec3f(1.05, 1.08, 1.12), low), day);
  let down = U.pal[${PAL.HAZE}].rgb * mix(vec3f(0.27, 0.24, 0.19), vec3f(0.54, 0.48, 0.42), day);   // light thrown up off the stone: as bright as the sky makes it
  let seen = skySeen(n);
  let dusk = min(1.0, 2.0 * day) * (1.0 - smoothstep(0.1, 0.5, U.sun.y));   // an orange horizon under a blue sky adds up to pink: calmed, and most on what lies flat, or the sand outshines the sky
  return (1.0 - 0.30 * dusk * max(n.y, 0.0)) * mix(vec3f(1.0), vec3f(0.80, 1.05, 1.0), dusk) * mix(down * (0.55 + 0.45 * SKY_SEEN.x), up, select(n.y * 0.5 + 0.5, seen, SKY_SEEN.x < 0.999)) + thrown(n) * sunC() * 0.55 + (1.0 - day) * vec3f(0.021, 0.029, 0.052) * (0.72 + 0.28 * n.y);   // by night the moonlit air, so that no shade goes black
}
// ----- the open sea: s its slopes (dh/dx, dh/dz) where it is drawn, vr how they spread about s -----
const OC_L: vec4f = vec4f(${OCEAN.L.map(f).join(', ')});   // the cascades' patches
const OC_N: f32 = ${OCEAN.N}.0;
const SEA: f32 = ${f(P.SEA)};   // the open sea's level, far below the terrace
const OC_M: f32 = ${f(OCEAN.M)};   // metres in a unit: the sea's patterns below are sized in metres
const OC_VAR0: vec2f = vec2f(0.006);   // the slopes of the ripples no cascade holds
const OC_VAR: vec2f = OC_VAR0 + vec2f(${f(variance[0])}, ${f(variance[1])});   // all of them: the sea too far off for its waves to show
const OC_FAR: f32 = ${f(OC_R1 * 0.9)};   // where the sea's mesh runs out
const SEA_SEEN: f32 = 9.0;   // how far out from the shore the floor can be made out at all
const OC_FOAM: vec4f = vec4f(1.0, 0.8, 0.35, 0.0);   // how much each cascade's breaking crests whiten the water
// Smith's shadowing for slopes spread by vr, seen along d
fn smithL(d: vec3f, vr: vec2f) -> f32 {
  let h2 = d.x * d.x + d.z * d.z;
  let sig = sqrt((vr.x * d.x * d.x + vr.y * d.z * d.z) / max(h2, 1e-6));
  let a = d.y / max(sqrt(h2) * sig, 1e-4);
  return select(0.0, (1.0 - 1.259 * a + 0.396 * a * a) / (3.535 * a + 2.181 * a * a), a < 1.6);
}
// the sun's glitter: as bright as there are facets tilted to send it to the eye (the slopes, a Gaussian about s)
fn glitter(v: vec3f, l: vec3f, s: vec2f, vr: vec2f) -> f32 {
  if (l.y <= 0.0) { return 0.0; }
  let hv = normalize(v + l);
  let z = vec2f(-hv.x, -hv.z) / hv.y - s;
  let p = exp(-0.5 * (z.x * z.x / vr.x + z.y * z.y / vr.y)) / (2.0 * PI * sqrt(vr.x * vr.y));
  let g = 1.0 / (1.0 + smithL(v, vr) + smithL(l, vr));
  return fres(dot(v, hv), 0.02) * p * g / (4.0 * pow(hv.y, 4.0) * max(v.y, 0.02));
}
// what sea water takes out of light going through it, a metre, and how much of its own colour it gives back
const SEA_ABS: vec3f = vec3f(0.95, 0.12, 0.085);
const SEA_OWN: vec3f = vec3f(0.34, 0.29, 0.31);
/** The water's own colour: light scattered back up out of the deep, greener off the island's shores (dq: metres out). */
fn seaBody(dq: f32, sh: f32) -> vec3f { return mix(U.pal[${PAL.SEA}].rgb, U.pal[${PAL.SHALLOW}].rgb, exp(-dq * 0.10) * 0.74) * (0.72 + 0.28 * sh); }
/** What is seen through d metres of the sea (there and back): what lies behind, dimmed channel by channel, under the water's own colour. */
fn seaThrough(behind: vec3f, d: f32, body: vec3f) -> vec3f { return behind * exp(-SEA_ABS * d) + body * (vec3f(1.0) - exp(-SEA_OWN * d)); }
// the sea's surface over col, what is seen down through it: p, its slopes s and how they spread vr, seen along v from t
// away; foam: its breaking crests; h: how high the water stands; film: 1, less where the water thins to nothing; froth:
// the foam the shore makes
// mirror: what stands over the sea as its surface shows it, and how sure that is
fn seaTop(col: vec3f, p: vec3f, s: vec2f, vr: vec2f, v: vec3f, t: f32, foam: f32, h: f32, film: f32, froth: f32, sh: f32, mirror: vec4f) -> vec3f {
  let n = normalize(vec3f(-s.x, 1.0, -s.y));
  let L = U.sun.xyz;
  // facets lean every way about the mean slope: the mirror they make is dimmer at a glance than one flat pane, and
  // looks higher up the sky (without this each far wave's back is a white line, on and off from one frame to the next)
  let vh = normalize(v.xz + vec2f(1e-5)); let rough = sqrt(dot(vr, vh * vh));
  let F = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * pow(rough, 1.5));
  var r = reflect(-v, n);
  r.y = max(r.y, 0.0) + max(-r.y, 0.0) * 0.4 + rough * 0.55;
  r = normalize(r);
  let hm = h * OC_M;
  let toward = max(dot(-vh, normalize(L.xz + vec2f(1e-5))), 0.0);
  var c = col + U.pal[${PAL.SHALLOW}].rgb * sunC() * pow(toward, 4.0) * clamp(hm * 0.4, 0.0, 1.0) * clamp(L.y * 3.0, 0.0, 1.0) * 0.4 * sh;   // lit through, where a crest stands up between the eye and the sun
  c = mix(c, mix(skyMirrored(r, vec3f(-v.x, max(v.y, 0.0), -v.z)), mirror.rgb, mirror.a), F * film);
  c += sunC() * mix(0.5, 0.12, U.pal[${PAL.SKY}].w) * min(glitter(v, L, s, vr), mix(40.0, 5.0, U.pal[${PAL.SKY}].w)) * sh * film;   // half: at full strength the path of the sun is a blank glare; by night the exposure is long, so less again
  let T = U.eye.w;
  let pm = p.xz * OC_M;
  // here and there a wave throws the sun itself: a spark that swells and goes, a few pixels wide however far off it is
  if (L.y > 0.0 && sh > 0.2 && t < 160.0) {
    let g = 0.10 * exp2(floor(log2(max(t * 0.05, 1.0)) + 0.5)); let cell = floor(p.xz / g); let k = vec2f(hash21(cell), hash21(cell + 17.3));
    let at = (cell + 0.25 + 0.5 * k) * g; let far = length(p.xz - at) / (t * 0.0011);
    let lit = max(sin(T * (0.7 + 1.1 * k.x) + 40.0 * k.y), 0.0);
    c += sunC() * exp(-far * far) * pow(lit, 24.0) * step(0.72, hash21(cell + 5.1)) * smoothstep(0.50, 0.72, vnoise(p.xz * 0.55 + T * 0.05)) * (0.3 + 0.7 * hash21(cell + 9.4)) * (0.5 + 2.5 * pow(max(dot(reflect(-v, vec3f(0.0, 1.0, 0.0)), L), 0.0), 2.0)) * sh * film * (1.0 - 0.75 * U.pal[${PAL.SKY}].w);
  }
  let lace = vnoise(pm * 1.1 + vec2f(T * 0.3, -T * 0.2)) * 0.6 + vnoise(pm * 3.05 - T * 0.25) * 0.4;
  let cap = smoothstep(0.35, 0.85, foam + 0.45 * (lace - 0.5)) * min(foam * 2.5, 1.0) * film;
  let white = vec3f(0.93, 0.95, 0.96) * (ambient(n) * 1.4 + sunC() * max(dot(n, L), 0.0) * 0.5 * sh);   // froth lit by the whole sky
  c = mix(c, white, clamp(max(cap, froth) * 0.92, 0.0, 1.0));
  // the air between: far water fades into the sky that stands over it
  return mix(c, noon(U.pal[${PAL.HAZE}].rgb, 0.0, 0.92) * 0.90, 1.0 - exp(-t * 0.0015));
}
/** The sandy floor past the island's own mesh: where the eye's ray meets it (w: how far off), and its colour there. */
fn seaFloor(ro: vec3f, rd: vec3f, t0: f32) -> vec4f {
  // down from where the ray goes in, bent as water bends it: steep, so that a floor sloping at most 0.4 is closed in on at once and has one answer
  let e = ro + rd * t0; let into = rd.xz * 0.75; let slant = into / sqrt(1.0 - dot(into, into));
  var d = seaDepth(isleSd((U.Minv * vec4f(e, 1.0)).xz));
  for (var k = 0; k < 4; k++) { d = seaDepth(isleSd((U.Minv * vec4f(e.x + slant.x * d, SEA, e.z + slant.y * d, 1.0)).xz)); }
  let p = vec3f(e.x + slant.x * d, SEA - d, e.z + slant.y * d); let up = vec3f(0.0, 1.0, 0.0);
  TILE_FP = t0 * 0.0009 / max(-rd.y, 0.15);
  return vec4f(lit(sandAt((U.Minv * vec4f(p, 1.0)).xz) * 0.64, up, -rd, 0.95, 0.0, shadowAt(p - U.refr.xyz * d / max(-U.refr.y, 0.3), up), 0.1), t0 - d / rd.y);   // (in the shade of what stands over the sea where its sunlight came in; as far off as the straight ray gets that deep, which fsOcean reads)
}
@fragment fn fsBG(@builtin(position) fp: vec4f) -> FOut {
  let uv = fp.xy * U.screen.zw;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let a = V.inv * vec4f(ndc, 0.0, 1.0);
  let b = V.inv * vec4f(ndc, 1.0, 1.0);
  let ro = V.eye.xyz;
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  CLOUDS = textureSampleLevel(sceneTex, linS, uv, 0.0);
  var o: FOut;
  if (rd.y < -1e-4 && ro.y > SEA) {
    let t = (SEA - ro.y) / rd.y;
    let p = ro + rd * t; let sd = isleSd((U.Minv * vec4f(p, 1.0)).xz);
    o.d = vec4f(t, 0.0, 0.0, 1.0);
    if (abs(sd - 0.5 * SEA_SEEN) < 0.5 * SEA_SEEN + 0.2) { let q = seaFloor(ro, rd, t); o.c = vec4f(q.rgb, 1.0); o.d.x = q.w; }   // the floor, seen through the sea's mesh (farther in, the land stands over it)
    else if (t < OC_FAR) { o.c = vec4f(mix(seaBody(sd * OC_M, 1.0), U.pal[${PAL.HAZE}].rgb * 0.93, fres(-rd.y, 0.02)), 1.0); }   // drawn over, but for the edges of things
    else { o.c = vec4f(seaTop(seaBody(sd * OC_M, 1.0), p, vec2f(0.0), OC_VAR, -rd, t, 0.0, 0.0, 1.0, 0.0, 1.0, vec4f(0.0)), 1.0); }
  } else {
    o.c = vec4f(sky(rd), 1.0);
    o.d = vec4f(1e4, 0.0, 0.0, 1.0);
  }
  return o;
}
`;

const f = (v) => v.toFixed(4);
// Decals (weeps, in WGSL): [x, y, z, how far it has run (under 0: brass's green)] in the block's own coordinates, under what is fixed to a wall
const HX = HOUSE.at[0], HY = HOUSE.at[1] + 0.09, HZ = HOUSE.at[2] + 0.67;
const WEEPS = [...PLACEMENTS.filter((p) => p.model === 'sconce').map((p) => [p.at[0], p.at[1] - 0.012 * p.scale, p.at[2], 0.26]),
  ...[-1, 1].map((s) => [HX + s * 0.46, HY + 0.754, HZ, -0.24]), ...[0.16, 0.56].map((y) => [HX - 0.09, HY + y - 0.012, HZ - 0.02, -0.12]), [HX, HY + 0.515, HZ - 0.02, -0.14]];
const DECK = [JETTY.x0 + 0.56, (JETTY.x1 - JETTY.x0 - 0.56) / Math.round((JETTY.x1 - JETTY.x0 - 0.56) / 0.165)];   // where the jetty's planks begin, and how wide they are (buildings.py: pier)
const POSTS = PLACEMENTS.filter((p) => ['signpost', 'torch', 'lantern', 'parasol'].includes(p.model) && p.at[2] > 5.4 && Math.abs(p.at[0]) < 6).map((p) => [p.at[0], p.at[2]]);   // what stands in the way of the title's wave
const WGSL = /* wgsl */ `
const TER: f32 = ${f(P.TER)};
const LAWN_Y: f32 = ${f(P.LAWN)};
const LU: f32 = ${f(P.LU)};
const LL: f32 = ${f(P.LL)};
const FRONT: f32 = ${f(P.FRONT)};
const COLS: f32 = ${f(P.PORCH_Z)};
const MID: vec2f = vec2f(${f(P.HEAD[0])}, ${f(-0.38 * P.K)});
const MOSAIC: f32 = ${f(0.62 * P.K)};   // the mosaic duck's size
// the texture a layer brings (the ducks' atlases, the sea's surface), bound for each layer's draw
@group(3) @binding(0) var layerTex: texture_2d_array<f32>;
@group(3) @binding(1) var layerS: sampler;
const ROUND: vec3f = vec3f(${f(P.ROUND[0])}, ${f(P.ROUND[1])}, ${f(P.ROUND[2])});
// square tiles of side s with grout: each tile's colour varied a little, darker in the joints; where a pixel spans
// a good part of a tile (TILE_FP, set by groundTop: about a pixel's width there) the joints and the variation fade to
// their average, so far or glancing tiling doesn't shimmer into moiré
var<private> TILE_FP: f32 = 0.0;
fn tiles(uv: vec2f, s: f32, c: vec3f, grout: vec3f, j: f32) -> vec3f {
  let g = uv / s; let fc = fract(g); let id = floor(g);
  let joint = 1.0 - smoothstep(j * 0.5, j, min(min(fc.x, 1.0 - fc.x), min(fc.y, 1.0 - fc.y)));
  let k = smoothstep(0.12, 0.5, TILE_FP / s);
  let avg = 1.0 - (1.0 - 1.5 * j) * (1.0 - 1.5 * j);
  return mix(c * mix(0.9 + 0.16 * hash21(id), 0.98, k), grout, mix(joint, avg, k));
}
// marble: big slabs in offset rows, each its own shade, clouded, a soft vein here and there, and on some of them
// thin dark cracks (where a ridged noise peaks)
// what of a slab is not its colour: how its face leans (x, z), how rough it is over the plain stone (z), how wet (w)
var<private> SLAB: vec4f = vec4f(0.0);
// sand in stone: three sizes of grain, each turned its own way, so that no lattice shows
fn grit2(p: vec2f) -> f32 { return 0.42 * vnoise(vec2f(0.83 * p.x + 0.56 * p.y, 0.83 * p.y - 0.56 * p.x) * 71.0) + 0.34 * vnoise(vec2f(0.31 * p.x - 0.95 * p.y, 0.31 * p.y + 0.95 * p.x) * 137.0) + 0.24 * vnoise(vec2f(0.62 * p.x + 0.78 * p.y, 0.62 * p.y - 0.78 * p.x) * 263.0); }
fn travertine(p: vec2f) -> vec3f {
  let S = 0.45;
  let row = floor(p.y / S);
  let q = vec2f(p.x + 0.5 * S * (row - 2.0 * floor(row * 0.5)), p.y);
  let fc = fract(q / S); var id = floor(q / S);
  let two = hash21(id + 2.9) > 0.55; let cut = 0.32 + 0.36 * hash21(id + 4.7);   // about half of them in two pieces, never cut at the same place
  id += select(vec2f(0.0), vec2f(0.37, 0.61), two && fc.x > cut);
  var c = mix(U.pal[${PAL.STONE}].rgb, U.pal[${PAL.STONE2}].rgb, hash21(id)) * (0.955 + 0.075 * hash21(id + 7.7));
  let w = p * 2.3 + id * 3.1;
  c *= 0.93 + 0.08 * vnoise(w * 3.0) + 0.04 * vnoise(w * 11.0);
  let vein = abs(vnoise(w * 1.7 + vec2f(vnoise(w * 4.0) * 1.5, 0.0)) - 0.5);
  c *= 1.0 - 0.1 * (1.0 - smoothstep(0.0, 0.03, vein));
  let cr = abs(vnoise(p * 4.0 + id * 5.3) + 0.5 * vnoise(p * 9.0 + 2.0) - 0.75);
  c = mix(c, vec3f(0.42, 0.3, 0.2), (1.0 - smoothstep(0.0, 0.012, cr)) * 0.12 * step(0.75, hash21(id + 9.1)));
  // travertine's little holes: a few millimetres to a centimetre, longer than wide, strewn along the bands the stone was laid down in; gone where too fine to draw
  let turn = select(p, p.yx, hash21(id + 1.3) > 0.5);
  let bed = smoothstep(0.52, 0.80, vnoise(turn * vec2f(3.0, 17.0) + id * 2.7));
  let g = turn * vec2f(62.0, 135.0) + id * 9.1; let gi = floor(g); let gh = hash21(gi); let gk = hash21(gi + 5.3);
  let hole = length((fract(g) - 0.5 - 0.24 * vec2f(sin(gh * 640.0), cos(gh * 910.0))) / (vec2f(0.10, 0.12) + 0.17 * vec2f(gk, fract(gk * 37.0)) * gk));
  let pit = step(0.60, gh) * (1.0 - smoothstep(0.55, 1.05, hole)) * (1.0 - smoothstep(0.003, 0.009, TILE_FP));
  c *= 1.0 - 0.36 * pit * bed - 0.035 * bed;
  let joint = 1.0 - smoothstep(0.004, 0.012, min(min(min(fc.x, 1.0 - fc.x), min(fc.y, 1.0 - fc.y)), select(1.0, abs(fc.x - cut), two)));
  let near = 1.0 - smoothstep(0.0016, 0.0060, TILE_FP);
  if (near > 0.0) {
    // its arrises eased by feet, more at one end than the other; sand and moss in the joints; its face never quite flat, the pits' lips turned in
    let lo = select(fc.x, fc.x - cut, two && fc.x > cut) * S; let hi = select(1.0 - fc.x, cut - fc.x, two && fc.x <= cut) * S; let up = fc.y * S; let dn = (1.0 - fc.y) * S;
    let ease = 0.008 + 0.012 * vnoise(p * 7.0 + id); let round = vec2f(smoothstep(ease, 0.002, hi) - smoothstep(ease, 0.002, lo), smoothstep(ease, 0.002, dn) - smoothstep(ease, 0.002, up));
    let m0 = vnoise(p * 21.0); let e0 = grit2(p); let swell = vec2f(vnoise(p * 21.0 + vec2f(0.35, 0.0)) - m0, vnoise(p * 21.0 + vec2f(0.0, 0.35)) - m0); let grain = vec2f(grit2(p + vec2f(0.004, 0.0)) - e0, grit2(p + vec2f(0.0, 0.004)) - e0);
    let gap = min(min(lo, hi), min(up, dn)); let green = smoothstep(0.52, 0.66, vnoise(p * 1.7 + 4.0) + 0.3 * (m0 - 0.5));
    c *= 1.0 - near * 0.20 * smoothstep(0.045, 0.004, gap + 0.030 * (m0 - 0.5)); c = mix(c, vec3f(0.17, 0.20, 0.07) * (0.6 + 0.8 * e0), near * 0.75 * green * smoothstep(0.012, 0.004, gap + 0.010 * (e0 - 0.5)));
    c *= 1.0 + near * 0.20 * (e0 - 0.5) + near * 0.10 * length(round);
    SLAB = vec4f(near * (0.55 * round + 0.05 * (vec2f(hash21(id + 3.1), hash21(id + 6.3)) - 0.5) - 0.16 * swell - 0.22 * grain + 0.5 * pit * bed * (fract(g) - 0.5)), near * (0.16 * (e0 - 0.5) + 0.22 * (0.5 - m0) + 0.2 * pit - 0.10 * smoothstep(0.03, 0.09, gap)), 0.0);
  }
  return mix(c, c * 0.62, joint);
}
// the mosaic duck on the big pool's floor, judged at each tile's middle so it comes out in tiles
fn mosaicDuck(p: vec2f) -> f32 {
  let q = (p - MID) / MOSAIC;
  let body = length(q * vec2f(1.0, 1.5)) - 0.45;
  let head = length(q - vec2f(0.38, -0.42)) - 0.22;
  let tail = length((q - vec2f(-0.45, -0.2)) * vec2f(1.4, 1.0)) - 0.16;
  return min(min(body, head), tail);
}
// how far past the lawn's front edge a place is (sand from 0 on): grass gives way to the beach in a wandering line
fn lawnEdge(p: vec2f) -> f32 { return p.y - FRONT + 0.11 + 0.24 * vnoise(vec2f(p.x * 1.4 + 4.0, 2.5)) + 0.07 * vnoise(vec2f(p.x * 6.0, 9.5)); }
// warm sand with wind ripples, the odd shell (the courtyard's beach and the island's, so they meet unseen)
fn sandAt(x: vec2f) -> vec3f {
  var sand = U.pal[${PAL.SAND}].rgb * (0.93 + 0.05 * vnoise(x * 1.7) + 0.05 * vnoise(x * 70.0));
  let close = 1.0 - smoothstep(0.0025, 0.010, TILE_FP);   // each grain its own colour, seen from a chair
  if (close > 0.0) { let g = floor(x * 420.0); let r = hash21(g); let two = hash21(floor(x * 230.0) + 7.0); sand *= 1.0 + close * (0.16 * (r - 0.5) + 0.14 * (two - 0.5)); sand = mix(sand, sand * vec3f(0.66, 0.54, 0.46), close * 0.75 * step(0.955, r)); sand = mix(sand, vec3f(0.98, 0.94, 0.88), close * 0.55 * step(0.975, two)); }
  // the wind's ripples, a hand apart: each side lit as it leans to the sun, in drifts, gone where too fine to draw
  let ph = dot(x, vec2f(14.0, 60.0)) + 6.0 * vnoise(x * 1.7 + 3.0) + 2.4 * vnoise(x * 5.1);
  sand *= 1.0 + 0.27 * (cos(ph) + 0.4 * cos(2.0 * ph + 0.7)) * clamp(dot(vec2f(0.227, 0.974), U.sun.xz) / max(U.sun.y, 0.5), -0.42, 0.42) * smoothstep(0.32, 0.72, vnoise(x * 0.8 + 7.0)) * (1.0 - smoothstep(0.010, 0.032, TILE_FP));
  // crumbs of shell: rounded, each its own size, off its cell's middle
  let c = floor(x * 80.0); let h = hash21(c + 3.7);
  let d = length((x * 80.0 - c - 0.5 - 0.22 * vec2f(sin(h * 640.0), cos(h * 640.0))) * vec2f(1.0 + 0.6 * fract(h * 91.0), 1.0));
  return mix(sand, vec3f(0.95, 0.9, 0.85), 0.8 * step(0.994, hash21(c)) * (1.0 - smoothstep(0.55, 1.0, d / (0.12 + 0.2 * h))));
}
/** The sand's lie: trodden hollows and small heaps, as a slope to lean its normal by; gone where too fine to draw. */
fn sandLie(x: vec2f) -> vec2f {
  let near = 1.0 - smoothstep(0.004, 0.020, TILE_FP); let e = 0.012;
  let a = sandHeight(x, near);
  return vec2f(sandHeight(x + vec2f(e, 0.0), near) - a, sandHeight(x + vec2f(0.0, e), near) - a) / e;
}
/** Round what stands on the ground (feet.js): the slope of the little collar of sand each foot has pushed up, and the shade at its edge. */
fn atFoot(o: vec3f, x: vec2f, q: vec3f) -> vec3f {
  let d = x - q.xy; let l2 = dot(d, d); let far = q.z + 0.13;
  if (l2 > far * far) { return o; }
  let l = sqrt(l2); let t = max(l - q.z, 0.0); let w = 0.020 + 0.10 * min(q.z, 0.12); let u = (t - w) / w;
  let h = (0.55 + 0.9 * vnoise(d / max(l, 1e-3) * 1.7 + q.xy * 5.0)) * 0.42 * w;   // higher here, lower there
  return vec3f(o.xy - d / max(l, 1e-3) * 2.0 * u / w * h * exp(-u * u), max(o.z, exp(-t * 34.0) * smoothstep(0.0, 0.05, q.z + 0.03)));
}
fn atFeet(x: vec2f) -> vec3f {
  var o = vec3f(0.0);
  if (TILE_FP > 0.016) { return o; }   // from afar it is less than a pixel
${BUNCHES.map((b) => `  if (distance(x, vec2f(${b.c.map(f).join(', ')})) < ${f(b.r)}) {${b.q.map((q) => ` o = atFoot(o, x, vec3f(${q.map(f).join(', ')}));`).join('')} }`).join('\n')}
  return o;
}
fn sandHeight(x: vec2f, near: f32) -> f32 {
  let w = x + 0.10 * vec2f(vnoise(x * 3.0), vnoise(x * 3.0 + 8.0));
  let tread = smoothstep(0.45, 0.85, vnoise(w * 7.5)) * smoothstep(0.35, 0.65, vnoise(x * 1.1 + 5.0));   // hollows where feet have gone, in drifts
  let smooth_ = 1.0 - 0.85 * U.pal[${PAL.TITLE}].w * smoothstep(6.25, 6.45, x.y) * (1.0 - smoothstep(7.25, 7.45, x.y));   // the sand under the title was smoothed first
  return smooth_ * (0.032 * vnoise(w * 4.0) - 0.020 * tread) + near * (0.0040 * vnoise(x * 23.0) + 0.0016 * vnoise(x * 61.0));
}
// the lamps' warm light by night (props.js LAMPS: where each lamp's light comes from, and how strong), on a surface at
// lp facing n; nothing by day
const LAMPS: array<vec4f, ${LAMPS.length}> = array<vec4f, ${LAMPS.length}>(${LAMPS.map((l) => `vec4f(${l.map(f).join(', ')})`).join(', ')});
const POOL_LIGHTS: array<vec4f, ${POOL_LIGHTS.length}> = array<vec4f, ${POOL_LIGHTS.length}>(${POOL_LIGHTS.map((l) => `vec4f(${l.map(f).join(', ')})`).join(', ')});
fn poolLight(lp: vec3f, n: vec3f) -> vec3f {
  let on = smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w);
  if (on <= 0.0) { return vec3f(0.0); }
  var s = 0.0;
  for (var k = 0; k < ${POOL_LIGHTS.length}; k++) {
    let q = POOL_LIGHTS[k];let d = q.xyz - lp;let d2 = dot(d,d);
    s += q.w * (0.35 + 0.65 * max(dot(n, d * inverseSqrt(d2 + .001)), 0.0)) / (1.0 + d2 * 8.0) * (1.0 - smoothstep(.4, 2.5, d2));
  }
  return normalize(U.tint.rgb + vec3f(1e-4)) * 0.95 * s * on;   // the pools' glow, its colour drifting by night (index.js)
}
fn lampLight(lp: vec3f, n: vec3f) -> vec3f {
  let on = smoothstep(0.02, 0.4, U.pal[${PAL.SKY}].w);
  if (on <= 0.0 || (INDOORS && ROOM.w > 0.5)) { return vec3f(0.0); }   // (the lamps outside do not shine through the pool house's walls)
  var s = 0.0;
  for (var k = 0; k < ${LAMPS.length}; k++) {
    let q = LAMPS[k];
    let d = q.xyz - lp;
    let d2 = dot(d, d);
    if (d2 > 6.0) { continue; }
    let l = d * inverseSqrt(d2 + 1e-4);
    s += abs(q.w) * select(1.0, 0.74 + 0.52 * vnoise(vec2f(U.eye.w * 4.5, f32(k) * 7.3)), q.w < 0.0) * clamp(dot(n, l) * 0.75 + 0.25, 0.0, 1.0) / (1.0 + d2 * 2.3) * (1.0 - smoothstep(2.0, 6.0, d2));
  }
  let r = U.pal[${PAL.LID}].xyz - lp; let r2 = dot(r, r);   // the small light over the lid of the cooler by the chair sat in
  let near = U.pal[${PAL.LID}].w * (0.3 + 0.7 * max(dot(n, r * inverseSqrt(r2 + 1e-4)), 0.0)) / (1.0 + r2 * 16.0) * (1.0 - smoothstep(0.1, 0.9, r2));
  return (vec3f(1.0, 0.6, 0.28) * s + vec3f(1.0, 0.76, 0.5) * near) * on + poolLight(lp,n);
}
fn groundTop(lp: vec3f, n: vec3f, e: vec4f) -> Surf {
  let x = lp.xz;
  // Physics uses a height field; authored pool shells supply the visible floor. Never draw both.
  let shellP=(x-vec2f(${f(P.POOL.at[0])},${f(P.POOL.at[2])}))/vec2f(${f(P.POOL.scale[0])},${f(P.POOL.scale[2])});
  let shellQ=abs(shellP)-vec2f(3.35,1.85);
  let shellD=length(max(shellQ,vec2f(0.0)))+min(max(shellQ.x,shellQ.y),0.0)-0.645;
  if (shellD<0.0 || distance(x, ROUND.xy)<1.005) { discard; }
  let ws = water(x);
  let under = ws.x - lp.y;
  let nl = normalize((U.Minv * vec4f(n, 0.0)).xyz);
  let wp0 = toWorld(lp);
  TILE_FP = distance(wp0, V.eye.xyz) * 0.0009 / max(abs(dot(normalize(V.eye.xyz - wp0), n)), 0.15);
  let steep = 1.0 - smoothstep(0.35, 0.6, nl.y);
  var s: Surf;
  s.n = n; s.rough = 0.7; s.f0 = 0.03;
  var c = travertine(select(x, vec2f(lp.x + lp.z, lp.y), nl.y < 0.6));   // a step's face has its own stone, not its top's drawn down it
  if (lp.z < COLS - 0.005 && lp.y > TER + 0.03) { let clay = U.pal[${PAL.TERRACOTTA}].rgb; c = select(tiles(x, 0.09, clay * (0.9 + 0.2 * vnoise(x * 31.0)), clay * vec3f(0.62, 0.66, 0.70), 0.045), tiles(vec2f(lp.x, 0.05), 0.3, U.pal[${PAL.COPING}].rgb * 0.94, clay * 0.6, 0.012), lp.z > COLS - 0.062); }   // the colonnade's floor, a stone nosing along its edge
  // grass: the lawn and the planters, two greens and a lighter flush
  let grass = U.pal[0].rgb * (0.78 + 0.28 * vnoise(x * 60.0) + 0.12 * vnoise(x * 9.0));
  let grassLevel = select(0.0, 1.0, abs(lp.y - LAWN_Y) < 0.025 || lp.y > TER + 0.05);   // the lawn and the planters' soil, not the stone faces between
  c = mix(c, mix(grass, grass * vec3f(1.12, 1.08, 0.8), smoothstep(0.6, 0.9, vnoise(x * 2.7 + 5.0)) * 0.5), smoothstep(0.3, 0.7, e.z) * step(0.5, nl.y) * grassLevel);
  // the beach
  let beach = max(e.w, smoothstep(-0.10, 0.05, lawnEdge(x) + 0.20 * (vnoise(x * 8.0) - 0.5) + 0.04 * (vnoise(x * 31.0) - 0.5)) * step(x.x, ${f(P.LAWN_R[2])}) * step(0.0, x.y - FRONT + 0.5) * step(abs(lp.y - LAWN_Y), 0.03));
  let foot = atFeet(x); let sandy = smoothstep(0.3, 0.7, beach);
  if (sandy > 0.0) { let lie = (sandLie(x) + foot.xy) * sandy; s.n = normalize(n - vec3f(lie.x, 0.0, lie.y)); }
  c = mix(c, sandAt(x), sandy) * (1.0 - 0.42 * foot.z); s.rough = mix(s.rough, 0.88, beach); s.dry = max(beach, e.z * grassLevel);
  let paved = (1.0 - smoothstep(0.3, 0.7, max(e.z * grassLevel, beach))) * step(TER - 0.02, lp.y);
  if (nl.y > 0.6 && paved > 0.0) {   // wet where the pools' splashes land: a film by the rim that thins out into the damp stone, and the drops that flew further
    let rim = min(shellD * 1.6, distance(x, ROUND.xy) - 1.0); let reach = 1.0 - smoothstep(0.02, 0.62, rim);
    let lies = 0.40 * vnoise(x * 2.3 + 9.0) + 0.17 * vnoise(x * 7.1 + 3.0) + 0.07 * vnoise(x * 27.0) + 0.42 * reach;
    let g = x * 34.0 + 0.9 * vec2f(vnoise(x * 9.0), vnoise(x * 9.0 + 5.0)); let gi = floor(g); let gh = hash21(gi + 1.7); let gr = 0.06 + 0.26 * gh * fract(gh * 57.0);
    let drop = step(0.90 - 0.50 * reach * reach, hash21(gi + 8.3)) * step(0.001, reach) * smoothstep(gr, gr * 0.72, length(fract(g) - 0.5 - 0.17 * vec2f(sin(gh * 640.0), cos(gh * 640.0)))) * (1.0 - smoothstep(0.004, 0.012, TILE_FP));
    let damp = paved * smoothstep(0.42, 0.68, lies); let wet = paved * max(smoothstep(0.51, 0.68, lies), 0.85 * drop);
    s.n = normalize(s.n + (U.M * vec4f(SLAB.x, 0.0, SLAB.y, 0.0)).xyz / length(U.M[0].xyz) * paved * (1.0 - 0.6 * wet)); c *= 1.0 - 0.13 * damp - 0.20 * wet; s.rough = mix(clamp(s.rough + SLAB.z * paved, 0.35, 0.95), 0.16, wet);
  }
  // the coping round the pools: white stone in lengths
  c = mix(c, tiles(vec2f(lp.x + lp.z, 0.0), 0.12, U.pal[${PAL.COPING}].rgb, U.pal[${PAL.GROUT}].rgb, 0.03), smoothstep(0.2, 0.6, e.x));
  // the pools' shells under the water: small glossy tiles (lilac in the round tub), a band at the waterline, the mosaic duck
  if ((ws.x > ws.w + 0.012 || under > -0.004) && lp.y < TER - 0.03 && lp.z < FRONT) {
    var uv = x;
    if (steep > 0.5) { uv = vec2f(select(lp.x, lp.z, abs(nl.x) > abs(nl.z)), lp.y); }
    let tub = 1.0 - step(ROUND.z + 0.04, length(x - ROUND.xy));
    var t = tiles(uv, 0.042, mix(U.pal[${PAL.TILE}].rgb, U.pal[${PAL.TUB}].rgb, tub), U.pal[${PAL.GROUT}].rgb, 0.08);
    if (steep > 0.5) {
      let band = max(1.0 - smoothstep(0.0, 0.004, abs(lp.y - (LU - 0.02)) - 0.02), 1.0 - smoothstep(0.0, 0.004, abs(lp.y - (LL - 0.02)) - 0.02));
      t = mix(t, tiles(uv, 0.021, U.pal[${PAL.BAND}].rgb, U.pal[${PAL.GROUT}].rgb, 0.1), band);
    } else if (tub > 0.5) {   // the round pool: a whirlpool's three arms of teal tiles swirling in to the drain
      let cell = (floor(x / 0.042) + 0.5) * 0.042;
      let rel = cell - ROUND.xy;
      let sp = fract(atan2(rel.y, rel.x) / 6.2832 * 3.0 + length(rel) * 1.7);
      if (sp < 0.3 && length(rel) > 0.14) { t = tiles(uv, 0.042, U.pal[${PAL.TILE}].rgb, U.pal[${PAL.GROUT}].rgb, 0.08); }
    } else if (tub < 0.5 && lp.y < LU - 0.25) {
      let cell = (floor(x / 0.042) + 0.5) * 0.042;
      let q = (cell - MID) / MOSAIC;
      let d = mosaicDuck(cell);
      if (d < 0.0) { t = tiles(uv, 0.042, U.pal[${PAL.MOSAIC}].rgb, U.pal[${PAL.GROUT}].rgb, 0.08); }
      if (length(q - vec2f(0.62, -0.42)) < 0.09) { t = tiles(uv, 0.042, U.pal[${PAL.BEAK}].rgb, U.pal[${PAL.GROUT}].rgb, 0.08); }
      if (length(q - vec2f(0.42, -0.5)) < 0.05 || abs(d) < 0.03) { t = tiles(uv, 0.042, U.pal[${PAL.TILE2}].rgb * select(1.0, 0.4, abs(d) >= 0.03), U.pal[${PAL.GROUT}].rgb, 0.08); }
    }
    // the bright net the ripples throw on the floor and the walls, where the sun reaches, fading with depth
    let lit = shadowAt(toWorld(lp), n);
    t *= 1.0 + causticNet(x, U.eye.w) * 1.1 * lit * exp(-max(under, 0.0) * 1.2) * step(0.0, under);
    c = t; s.rough = 0.22; s.f0 = 0.05;
  }
  // the lamps by night, through the albedo: the core lights the ground with the sun and the sky alone, so their light
  // is added as the share of that light it would be
  var ll = lampLight(lp, nl);
  // the pools' lights by night: a lamp set in the wall every 0.9 or so, just under the water
  let level = select(LU, LL, length(x - ROUND.xy) < ROUND.z + 0.05);   // the wall's own pool's water (a wall cell isn't wet in the grid)
  let poolWall = select(0.0, 1.0, steep > 0.5 && lp.y < level - 0.03 && lp.y > level - 0.7 && ((x.x > ${f(P.MAIN[0] - 0.2)} && x.x < ${f(P.MAIN[2] + 0.2)} && x.y < ${f(P.MAIN[3] + 0.2)}) || length(x - ROUND.xy) < ROUND.z + 0.2));   // a pool's, not a step of the lawn's
  let along = select(lp.x, lp.z, abs(nl.x) > abs(nl.z)) + select(0.0, atan2(x.y - ROUND.y, x.x - ROUND.x) * ROUND.z, level < LU - 0.01);
  let spot = length(vec2f((fract(along / 0.9) - 0.5) * 0.9, lp.y - (level - 0.14)));
  let lampOn = poolWall * smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w);
  if (lampOn > 0.0 && spot < 0.075) { c = vec3f(0.92, 0.96, 1.0); }   // the lamp's white lens
  ll += vec3f(0.6, 0.95, 1.1) * lampOn * (28.0 * smoothstep(0.075, 0.0, spot) + 2.5 * smoothstep(0.6, 0.0, spot));
  let base = sunC() * 0.55 * max(dot(n, U.sun.xyz), 0.0) + ambient(n);
  if (steep > 0.5 && under > 0.0 && lp.z < FRONT) { ll += sunC() * vec3f(0.17, 0.34, 0.33); }   // a pool's wall in shade: the bright floor lights it
  s.alb = c * (vec3f(1.0) + ll / max(base, vec3f(0.010)));
  return s;
}
// the cliff: beds of pale rock, each its own tone, a dark seam between, cracks down it, wet and weedy at the foot
fn rock(u: f32, y: f32) -> vec3f {
  let w = y * 2.2 + 0.5 * vnoise(vec2f(u * 1.3, y * 1.5)) + 0.2 * sin(u * 0.9);
  var c = mix(U.pal[${PAL.ROCK}].rgb, U.pal[${PAL.ROCK2}].rgb, smoothstep(0.3, 0.7, vnoise(vec2f(u * 0.7, floor(w) * 3.7))));
  c *= 0.86 + 0.14 * smoothstep(0.0, 0.07, fract(w)) * smoothstep(1.0, 0.9, fract(w));
  c *= 0.84 + 0.12 * vnoise(vec2f(u * 18.0, y * 24.0)) + 0.08 * vnoise(vec2f(u * 90.0, y * 120.0));
  c *= 1.0 - 0.14 * smoothstep(0.6, 0.85, vnoise(vec2f(u * 12.0, y * 16.0)));   // pitted, weathered patches
  let wet = 1.0 - smoothstep(0.08, 0.3 + 0.1 * vnoise(vec2f(u * 4.0, 1.0)), y - SEA);   // wet and weedy where the sea reaches
  return mix(c, U.pal[${PAL.WEED}].rgb * (0.7 + 0.35 * vnoise(vec2f(u * 40.0, y * 30.0))), wet);
}
fn section(lp: vec3f, u: f32, top: f32) -> vec3f {
  let d = top - lp.y;
  if (lp.z > FRONT - 0.01 && d < 0.07) { return U.pal[${PAL.SAND}].rgb * (0.85 + 0.2 * hash21(floor(vec2f(u, lp.y) * 150.0))); }   // the beach's sand
  if (d < 0.015) { return select(U.pal[${PAL.STONE}].rgb, U.pal[0].rgb * 0.85, top < TER - 0.03); }   // paving, or the turf
  return rock(u, lp.y);
}
// the parts by night: the lamps' light, and the tube's rings alight in neon blue
fn partsLight(lp: vec3f, n: vec3f, m: u32) -> vec3f {
  return lampLight(lp, n) + select(vec3f(0.0), vec3f(1.2, 1.8, 2.6) * 2.4 * smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w), m == ${MAT.NEON}u);
}
${partsWGSL({ light: 'partsLight' })}
`;

// The ducks: every design a mesh of its own (duck-assets.js: position, normal and kind, uv, colour and roughness), drawn once
// for each run of ducks of one design. A duck's instance data follows the parts' in inst, four vec4 from base: its 3×4
// transform as rows, then (design, 0, 0, look). A skin's two pictures are the layers 2 and 2 + 1 times the design: its colour
// with (1 + metal) / 2 in the alpha, then the normal's x and y (y down the picture) and the roughness.
const duckWGSL = (base) => /* wgsl */ `
const DUCK_BASE: u32 = ${base}u;
const DK_GLOW = array<f32, ${DESIGNS.length}>(${DESIGNS.map((d) => f(d.glow ?? 0)).join(', ')});   // how much each design shines by night
const DK_WOOL = array<f32, ${DESIGNS.length}>(${DESIGNS.map((d) => f(d.wool ?? 0)).join(', ')});
const DK_SHELL = array<f32, ${DESIGNS.length}>(${DESIGNS.map((d) => f(d.clear ? 1 : 0)).join(', ')});   // what is inside a shell stays dry
const DK_STARS = array<f32, ${DESIGNS.length}>(${DESIGNS.map((d) => f(d.stars ? 1 : 0)).join(', ')});
const DK_HEAD: vec3f = vec3f(${DUCK_SHAPE.head.centre.map(f).join(', ')});
const DK_HEAD_R: f32 = ${f(DUCK_SHAPE.head.r)};
// k, a vertex's kind (tools/build_duck_assets.py): 0 a skin with pictures, 1 plain, 2 metal, 3 coloured glass drawn solid (a
// bill), 4 the light caught in an eye; see-through: 10 a blown shell, 11 the water in it, 12 jelly
struct DkOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) lp: vec3f, @location(2) n: vec3f, @location(3) uv: vec2f,
  @location(4) @interpolate(flat) k: u32, @location(5) @interpolate(flat) layer: i32, @location(6) col: vec4f, @location(7) mp: vec3f, @location(8) @interpolate(flat) look: f32 }
@vertex fn vsDuck(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) col: vec4f, @builtin(instance_index) ii: u32) -> DkOut {
  let b = DUCK_BASE + 4u * ii;
  let r0 = inst[b]; let r1 = inst[b + 1u]; let r2 = inst[b + 2u]; let ex = inst[b + 3u];
  let lp = vec3f(dot(r0.xyz, p) + r0.w, dot(r1.xyz, p) + r1.w, dot(r2.xyz, p) + r2.w);
  let w = toWorld(lp);
  var o: DkOut;
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.lp = lp; o.n = nWorld(vec3f(dot(r0.xyz, n.xyz), dot(r1.xyz, n.xyz), dot(r2.xyz, n.xyz))); o.uv = uv;
  o.k = u32(n.w * 32767.0 + 0.5); o.layer = i32(ex.x + 0.5); o.col = vec4f(pow(col.rgb, vec3f(2.2)), col.a); o.mp = p; o.look = ex.w;
  return o;
}
// the sun's map: jelly throws a shadow, a shell and the water in it next to none
@fragment fn fsDuckShadow(i: DkOut) { if (i.k != 12u) { discard; } }
/** A sticker's shape on the duck's flanks, 1 inside: the sun (a disc in a ring of rays) or a star with round points. */
fn stickerAt(p: vec3f, star: bool) -> f32 {
  let q = (p.xy - vec2f(-0.012, 0.066)) / 0.026; let r = length(q); let a = atan2(q.y, q.x);
  let e = 0.05; if (abs(p.z) < 0.02 || r > 1.3) { return 0.0; }
  let sun = max(1.0 - smoothstep(0.50 - e, 0.50 + e, r), (1.0 - smoothstep(0.0, 0.16, abs(sin(a * 4.0)) * r - 0.13 * (1.15 - r))) * smoothstep(0.60, 0.66, r) * (1.0 - smoothstep(0.94, 1.0, r)));
  let point = abs(fract(a / 1.25664 + 0.25 * 1.0) - 0.5) * 2.0;
  return select(sun, 1.0 - smoothstep(-e, e, r - mix(0.46, 1.0, pow(point, 1.25))), star);
}
/** Where sunglasses keep the sun off the face: their two round lenses, the bridge and the arms along the head. */
fn glassesAt(p: vec3f) -> f32 {
  let q = (p - DK_HEAD) / DK_HEAD_R; let z = abs(q.z); let lens = length(vec2f((z - 0.467) / 0.447, (q.y - 0.453) / 0.368)) - 1.0;
  let front = max(1.0 - smoothstep(-0.10, 0.10, lens), 1.0 - smoothstep(0.030, 0.060, abs(q.y - 0.533))) * smoothstep(0.262, 0.461, q.x);
  return max(front, (1.0 - smoothstep(0.040, 0.068, abs(q.y - 0.553))) * smoothstep(0.676, 0.795, z) * smoothstep(-0.493, -0.413, q.x));
}
/** What the pool house made of a duck (house.js lookCode): x-z its colour now, w how rough it has gone. */
fn lookOf(alb0: vec3f, i: DkOut) -> vec4f {
  let code = u32(i.look); let kind = code / 4u; let mark = code % 4u; let s = min(fract(i.look) / 0.98, 1.0); var alb = alb0;
  let under = select(select(0.0, stickerAt(i.mp, mark == 3u), mark > 1u), glassesAt(i.mp), mark == 1u);
  if (kind == 0u) { return vec4f(mix(alb, select(vec3f(1.0, 0.52, 0.02), vec3f(0.03, 0.42, 0.45), mark == 3u), under * step(1.5, f32(mark))), 0.0); }
  if (kind == 3u) { return vec4f(alb, 0.0); }
  let lum = dot(alb, vec3f(0.3, 0.6, 0.1)); let soot = smoothstep(0.42, 0.78, vnoise(i.mp.xz * 34.0 + i.mp.y * 21.0) * 0.6 + 0.5 * smoothstep(0.10, 0.17, i.mp.y));
  let bronze = alb * vec3f(0.60, 0.40, 0.36) + vec3f(0.030, 0.012, 0.0) * lum; let burnt = mix(mix(alb * vec3f(0.80, 0.16, 0.20), vec3f(0.74, 0.085, 0.055), 0.66), vec3f(0.20, 0.035, 0.028), 0.40 * soot);
  let done = select(bronze, burnt, kind == 2u);
  return vec4f(mix(alb, done, s * (1.0 - under)), select(0.10, 0.34, kind == 2u) * s * (1.0 - under));
}
fn unGamma(c: vec3f) -> vec3f { return select(c / 12.92, pow((c + 0.055) / 1.055, vec3f(2.4)), c > vec3f(0.04045)); }
/** A night sky for a skin: navy going to violet, an aurora wound through it, stars of a few sizes. x-z the colour, w how much of it shines. */
fn starrySkin(p: vec3f) -> vec4f {
  let q = p * 17.0; let w = vnoise(q.xy * 0.9 + q.z * 0.7) + 0.5 * vnoise(q.zy * 1.9 + 3.0);
  let a = vnoise(vec2f(q.y * 1.5 - q.x * 0.55 + w * 1.7, q.z * 0.55 + q.x * 0.35)); let b = vnoise(vec2f(q.y * 1.1 + q.x * 0.75 + w * 1.3 + 11.0, q.z * 0.6 - q.x * 0.2));
  let teal = pow(1.0 - abs(2.0 * a - 1.0), 5.0) * smoothstep(0.25, 0.7, vnoise(q.xz * 0.8 + 5.0)); let violet = pow(1.0 - abs(2.0 * b - 1.0), 4.0);
  var c = mix(vec3f(0.010, 0.014, 0.075), vec3f(0.028, 0.012, 0.115), smoothstep(0.3, 0.9, w)) + vec3f(0.010, 0.26, 0.27) * teal + vec3f(0.17, 0.045, 0.30) * violet * 0.62;
  var stars = 0.0;
  for (var k = 0; k < 2; k++) {
    let g = p * select(150.0, 290.0, k == 1); let cell = floor(g); let h = hash21(cell.xy + cell.z * 37.0); let at = vec3f(0.3 + 0.4 * fract(h * 91.7), 0.3 + 0.4 * fract(h * 47.3), 0.3 + 0.4 * fract(h * 13.1));
    stars += step(0.865, h) * (1.0 - smoothstep(0.10, 0.30, length(g - cell - at)));
  }
  let shine = teal * 0.8 + violet * 0.35 + stars * 1.4;
  return vec4f(c + vec3f(0.80, 0.86, 1.0) * stars * 0.8, shine);
}
// in the water: x the water's level there, y how far under it (below 0: over it), z 1 where there is water at all
fn duckWet(lp: vec3f) -> vec3f {
  let ws = water(lp.xz);
  if (ws.x > ws.w + 0.012) { return vec3f(ws.x, ws.x - lp.y, 1.0); }
  if (isleSd(lp.xz) > 0.6) { return vec3f(SEA, SEA - lp.y, 1.0); }
  return vec3f(0.0, -1.0, 0.0);
}
// by night: the lamps nearby, and the glowing pool lighting a floating duck from below and round its sides (with a warm
// share, or the cyan glow turns a yellow duck olive)
fn duckNight(lp: vec3f, n: vec3f, wet: vec3f) -> vec3f {
  return lampLight(lp, n) + (U.tint.rgb * 0.7 + vec3f(0.2, 0.17, 0.12)) * U.pal[${PAL.SKY}].w * step(0.5, wet.z) * smoothstep(-0.20, -0.01, wet.y) * (0.7 - 0.3 * n.y);
}
/** Seen through the water: its red goes first, then the water's own light covers it. */
fn drowned(c: vec3f, under: f32, v: vec3f, sun: f32) -> vec3f {
  let path = under * (1.0 + 1.0 / max(v.y, 0.22));
  let glow = vec3f(0.05, 0.36, 0.37) * (ambient(vec3f(0.0, 1.0, 0.0)) + sunC() * 0.30 * sun) + U.tint.rgb * 0.16 * U.pal[${PAL.SKY}].w;
  return mix(c * exp(-path * vec3f(2.4, 0.45, 0.3)), glow, 0.10 + 0.40 * (1.0 - exp(-path * 2.4)));
}
/** Where the water's skin climbs a body: a thin bright line, broken where it turns from the light. */
fn skinned(c: vec3f, under: f32, lp: vec3f, n: vec3f, wide: f32, sun: f32) -> vec3f {
  let line = 1.0 - smoothstep(wide * 0.5, wide * 1.5, abs(under + 0.0008));
  let sky = env(vec3f(n.x * 0.3, 0.95, n.z * 0.3)) * 1.1;
  return mix(c, mix(sky, vec3f(dot(sky, vec3f(0.3, 0.5, 0.2))), 0.65) + sunC() * 0.20 * sun, line * (0.22 + 0.42 * vnoise(lp.xz * 70.0)));
}
@fragment fn fsDuck(i: DkOut) -> FOut {
  OWN = true;
  let tex = textureSample(layerTex, layerS, i.uv, i.layer * 2);   // out here: derivatives need uniform control flow
  let map = textureSample(layerTex, layerS, i.uv, i.layer * 2 + 1).xyz;
  let px = dpdx(i.wp); let py = dpdy(i.wp); let tx = dpdx(i.uv); let ty = dpdy(i.uv);
  let v = normalize(V.eye.xyz - i.wp);
  let n0 = normalize(i.n);
  let bend = dpdx(n0); let bend2 = dpdy(n0);
  var own = 0.0; var n = n0; var alb = i.col.rgb; var rough = i.col.a; var metal = select(0.0, 1.0, i.k == 2u);
  if (i.k == 0u) {
    alb = unGamma(tex.rgb); metal = smoothstep(0.72, 0.93, tex.a * 2.0 - 1.0); rough = map.z;
    if (DK_STARS[i.layer] > 0.5) {   // its own pictures have a studio's lights baked in: the bill, the moon and the eyes are kept, the rest is painted here
      let eye = 1.0 - smoothstep(0.0098, 0.0112, distance(vec3f(i.mp.xy, abs(i.mp.z)), vec3f(0.0640, 0.1347, 0.0310)));
      let keep = max(smoothstep(-0.01, 0.05, alb.r - alb.b), eye); let night = starrySkin(i.mp);
      alb = mix(mix(night.rgb, vec3f(0.80, 0.52, 0.20) * (0.55 + 0.6 * alb.r), keep), vec3f(0.005), eye); own = night.w * (1.0 - keep); metal = keep * (1.0 - eye); rough = mix(mix(0.07, 0.24, keep), 0.03, eye);
      let caught = 1.0 - smoothstep(0.0016, 0.0024, distance(vec3f(i.mp.xy, abs(i.mp.z)), vec3f(0.0667, 0.1392, 0.0345))); alb = mix(alb, vec3f(2.0), caught);
    }
    let det = sign(tx.x * ty.y - ty.x * tx.y);
    let T = (px * ty.y - py * tx.y) * det; let B = (py * tx.x - px * ty.x) * det;
    let m = map.xy * 2.0 - 1.0; let size = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    n = normalize((T * m.x + B * m.y) * size + n0 * sqrt(max(1.0 - dot(m, m), 0.05)));
    let lost = 1.0 - min(1.0, length(vec3f(m, sqrt(max(1.0 - dot(m, m), 0.0)))));
    rough = clamp(rough + lost, 0.0, 1.0);
  }
  alb = mix(alb, pow(alb, vec3f(1.35)) * 1.12, metal);   // a metal's colour is what it mirrors: deeper than paint
  rough = sqrt(clamp(rough * rough + min(0.5 * (dot(bend, bend) + dot(bend2, bend2)), 0.12), 0.0036, 1.0));   // rounder than a pixel: its highlight spreads instead of flickering
  var sun = shadowAt(i.wp, n0);
  if (i.look > 0.0 && i.k != 4u) { let was = lookOf(alb, i); let skin = 1.0 - smoothstep(0.161, 0.166, i.mp.y);   // what stands on its head keeps its colour
    alb = mix(alb, was.rgb, skin); rough += was.a * skin; metal *= 1.0 - was.a * 2.0 * skin; }
  // in the water: wet and darker, caustics under the surface (as the parts)
  var wet = duckWet(i.lp); let round = wet; if (DK_SHELL[i.layer] > 0.5) { wet = vec3f(0.0, -1.0, 0.0); } let under = wet.y;   // (round: the water about it, whose lamps shine in through a shell)
  if (wet.z > 0.5 && under > -0.012) {
    alb *= 0.74; rough = min(rough, mix(0.2, 0.6, DK_WOOL[i.layer]));
    if (under > 0.0) { sun *= mix(1.0, caustic(i.lp.xz) * 1.1, 0.9 * netK() * exp(-under * 1.3)); }
  }
  let nv = max(dot(n, v), 0.0); let night = U.pal[${PAL.SKY}].w;
  var c: vec3f;
  if (i.k == 4u) { c = vec3f(1.6); }   // bright whatever the light
  else {
    c = lit(alb * (1.0 - metal), n, v, rough, 0.05, sun, 0.2);
    let sky = env(reflect(-v, n)); let grey = vec3f(dot(sky, vec3f(0.3, 0.5, 0.2)));   // a metal keeps its own colour under a blue sky
    c += alb * metal * (mix(sky, grey, 0.62) * (1.15 - 0.5 * rough) + ambient(n) * 0.45 + sunC() * (specGGX(n, v, U.sun.xyz, max(rough, 0.13)) + 0.16 * max(dot(n, U.sun.xyz), 0.0)) * sun + vec3f(0.42, 0.33, 0.23) * night * (0.45 + 0.55 * smoothstep(-0.5, 0.6, reflect(-v, n).y)));   // by night it mirrors the lit colonnade
    if (i.k == 3u) {   // coloured glass: deep where it is thick, the light gathered on the side away from the sun, what it mirrors
      let deep = mix(pow(alb, vec3f(1.6)), alb * vec3f(1.05, 1.0, 0.8) + vec3f(0.03, 0.06, 0.0), smoothstep(0.15, 0.85, nv + 0.25 * vnoise(i.mp.xy * 90.0 + i.mp.z * 60.0) - 0.12)); let far = pow(max(dot(n, -U.sun.xyz) * 0.5 + 0.5, 0.0), 2.0);
      c = deep * (ambient(n) * 0.42 + sunC() * (0.10 + 0.34 * far * pow(1.0 - 0.6 * nv, 2.0)) * sun) + deep * vec3f(0.30, 0.25, 0.2) * night + env(reflect(-v, n)) * fres(nv, 0.05) + sunC() * min(specGGX(n, v, U.sun.xyz, 0.08), 12.0) * 0.06 * sun;
    }
    c += alb * DK_WOOL[i.layer] * pow(1.0 - nv, 2.2) * (ambient(n) + sunC() * 0.35 * sun);   // the fuzz of yarn, lit round its edge
  }
  if (u32(i.look) / 4u == 3u && i.k != 4u) {   // full of the potion, it shines through its rubber
    let g = U.pal[${PAL.HOUSE + 1}].rgb; let s = min(fract(i.look) / 0.98, 1.0); let beat = 0.86 + 0.14 * sin(U.eye.w * 2.6);
    c = mix(c, c * 0.55 + (g * 1.25 + alb * 0.30) * (0.30 + 0.45 * pow(nv, 1.5)) * beat * mix(1.0, 2.0, night), 0.75 * s);
  }
  if (i.k != 4u) { c += alb * duckNight(i.lp, n, round); }
  if (wet.z > 0.5 && under > 0.0) { c = drowned(c, under, v, sun); }
  if (wet.z > 0.5 && i.k != 4u) { c = skinned(c, under, i.lp, n0, 0.0011 + 0.30 * length(px), sun); }
  c += select(vec3f(0.0), alb * (0.35 + alb) * DK_GLOW[i.layer] * night * (0.55 + 0.45 * nv), i.k == 0u) + alb * own * (0.25 + 1.5 * night);
  return opaque(c, i.wp);
}
/** A see-through part, its colour already multiplied by its alpha: the shell's rim and what it mirrors, the water in it and
 * jelly, with the light that comes through them. */
fn duckClear(i: DkOut, wet: vec3f) -> vec4f {
  let v = normalize(V.eye.xyz - i.wp);
  var n = normalize(i.n); let back = dot(n, v) < 0.0; if (back) { n = -n; }
  let sun = shadowAt(i.wp, n); let nv = clamp(dot(n, v), 0.0, 1.0); let rim = 1.0 - nv; let night = U.pal[${PAL.SKY}].w;
  var tint = i.col.rgb;
  let f1 = pow(rim, 5.0); var F = 0.04 + 0.96 * f1; if (wet.z > 0.5 && wet.y > 0.0) { F *= 0.12; }   // glass in water is all but gone
  let glint = sunC() * min(specGGX(n, v, U.sun.xyz, 0.07), 14.0) * (0.04 + 0.96 * pow(1.0 - max(dot(normalize(v + U.sun.xyz), v), 0.0), 5.0)) * sun;
  let shine = env(reflect(-v, n)) * F + glint;
  let light = ambient(n) + sunC() * 0.40 * mix(0.45, 1.0, max(dot(n, U.sun.xyz), 0.0)) * sun + duckNight(i.lp, n, wet);
  let through = sunC() * 0.55 * pow(max(dot(-v, U.sun.xyz), 0.0), 3.0) * sun;   // the sun behind it
  var a: f32; var c: vec3f;
  if (i.k == 10u) {
    if (i.look > 0.0) { tint = lookOf(vec3f(0.72, 0.84, 0.88), i).rgb; } else { tint = vec3f(0.72, 0.84, 0.88); }
    a = select(0.012 + 0.40 * pow(rim, 2.8), 0.006 + 0.14 * pow(rim, 3.0), back) * select(1.0, 0.35, wet.y > 0.0 && wet.z > 0.5);
    c = tint * (light * 0.85 + through) * a + shine * select(1.0, 0.35, back);
    a = clamp(a + F * 0.8, 0.0, 1.0);
  } else if (i.k == 11u) {
    if (back) { discard; }
    let pale = smoothstep(0.1, 0.6, tint.r);   // the pond, clear enough for its fish; the ship's sea, deeper
    a = mix(0.62, 0.10, pale) + mix(0.25, 0.42, pale) * pow(rim, mix(1.0, 1.6, pale));
    c = mix(pow(tint, vec3f(1.35)), vec3f(0.05, 0.50, 0.60), pale) * (light + through) * a + shine * 0.8;
  } else {
    if (back) { discard; }
    if (i.look > 0.0) { tint = lookOf(tint, i).rgb; }
    a = 0.70 + 0.26 * pow(rim, 1.2);
    c = mix(tint, tint * vec3f(0.5, 0.62, 0.5), pow(nv, 2.0)) * (light * 1.2 + through * 2.0 + sunC() * 0.3 * pow(rim, 2.0) * sun) * a + shine;
  }
  if (wet.z > 0.5 && i.k != 11u && !back) {   // the water's skin where it climbs the glass
    let line = (1.0 - smoothstep(0.0009, 0.0026, abs(wet.y + 0.0008))) * (0.30 + 0.40 * vnoise(i.lp.xz * 70.0));
    c = mix(c, env(vec3f(n.x * 0.3, 0.95, n.z * 0.3)) * 1.1 + sunC() * 0.20 * sun, line); a = mix(a, 1.0, line);
  }
  if (u32(i.look) / 4u == 3u) { let g = U.pal[${PAL.HOUSE + 1}].rgb; let s = min(fract(i.look) / 0.98, 1.0); c += g * (0.35 + 0.5 * rim) * s * mix(0.6, 1.6, night); a = max(a, 0.35 * s); }
  return vec4f(c, a);
}
// what is in the water goes into the picture the water is drawn over; what is out of it, over the water
@fragment fn fsDuckUnder(i: DkOut) -> FOut {
  let wet = duckWet(i.lp); if (wet.z < 0.5 || wet.y < 0.0) { discard; }
  var o: FOut; o.c = duckClear(i, wet); o.d = vec4f(0.0); return o;
}
@fragment fn fsDuckOver(i: DkOut) -> FOut {
  let wet = duckWet(i.lp); if (wet.z > 0.5 && wet.y >= 0.0) { discard; }
  var o: FOut; o.c = duckClear(i, wet); o.d = vec4f(0.0); return o;
}
`;
const VB_DUCK = [{ arrayStride: DUCK_SHAPE.stride, attributes: [
  { shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm16x4' },
  { shaderLocation: 2, offset: 20, format: 'unorm16x2' }, { shaderLocation: 3, offset: 24, format: 'unorm8x4' }] }];

// The hats and the propeller's blades (hats.js), drawn instanced only for the ducks that wear them: each
// instance is three vec4 in inst from base (the head's 3x4 transform, or the spun blades'), shaded as the props are.
const VB_HAT = [{ arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' },
  { shaderLocation: 2, offset: 24, format: 'float32x3' }, { shaderLocation: 3, offset: 36, format: 'float32' }] }];
const hatWGSL = (base) => /* wgsl */ `
const HAT_BASE: u32 = ${base}u;
@vertex fn vsHat(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec3f, @location(3) kind: f32, @builtin(instance_index) ii: u32) -> PrOut {
  let b = HAT_BASE + 3u * ii;
  let r0 = inst[b]; let r1 = inst[b + 1u]; let r2 = inst[b + 2u];
  var o: PrOut;
  let lp = vec3f(dot(r0.xyz, p) + r0.w, dot(r1.xyz, p) + r1.w, dot(r2.xyz, p) + r2.w);
  let w = toWorld(lp);
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.lp = lp; o.n = nWorld(vec3f(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
  o.col = c; o.kind = kind; o.defl = 0.0; o.mp = p;
  return o;
}
`;

// The open sea's surface: the rings (oceanMesh) raised and pushed by the waves, each cascade read at the mipmap its
// vertices are spread over; per pixel, the cascades' slopes, their spread and their foam (ocean-gpu.js's layers)
// The pools' water: the sim's surface (its grid 0.04 across) with ripples finer than that, clear turquoise over the
// tiles, the sky in it and the sun's glints off the ripples; the core's light shafts and foam. And the net of
// caustics on the floor under it (groundTop).
/** The pools' water, after minamo's clear tropical water (absorption σa and scattering σs per metre, Jerlov IA–IB): per
 * unit (two metres), deepened DEEP times, so a pool a metre and a half deep reads as clear water a little deeper would. */
const DEEP = 1.5;
export const POOL_WATER = { a: [0.42, 0.065, 0.025].map((v) => v * 2 * DEEP), s: [0.02, 0.03, 0.045].map((v) => v * 2 * DEEP) };
const POOL_WATER_WGSL = /* wgsl */ `
// The water's optics, after minamo (github.com/kanaworksai-hue/minamo, MIT License, (c) 2026 東京AI映像合同会社):
// exact Fresnel, a forward-peaked phase, and the light scattered along a path in the water in closed form.
const WATER_S = vec3f(${POOL_WATER.s.map(f).join(', ')});
const MS_BOOST = 2.0;   // the sky's light scattered more than once
/** Unpolarised dielectric reflectance; eta = n2 / n1; 1 past the critical angle. */
fn fresnelExact(cosi: f32, eta: f32) -> f32 {
  let st2 = (1.0 - cosi * cosi) / (eta * eta);
  if (st2 >= 1.0) { return 1.0; }
  let ct = sqrt(1.0 - st2);
  let rs = (cosi - eta * ct) / (cosi + eta * ct);
  let rp = (eta * cosi - ct) / (eta * cosi + ct);
  return 0.5 * (rs * rs + rp * rp);
}
fn hgPhase(g: f32, mu: f32) -> f32 { let d = 1.0 + g * g - 2.0 * g * mu; return (1.0 - g * g) / (4.0 * PI * d * sqrt(d)); }
fn waterPhase(mu: f32) -> f32 { return 0.85 * hgPhase(0.9, mu) + 0.15 * hgPhase(0.2, mu); }
fn signedSafe(k: vec3f) -> vec3f { return max(abs(k), vec3f(1e-4)) * select(vec3f(-1.0), vec3f(1.0), k >= vec3f(0.0)); }
struct WaterPath { tr: vec3f, light: vec3f }
/** A path dist long through the water from depth0 under its surface, its direction's y dirY: how much of the light
 * behind comes through, and the sun's and the sky's light the water scatters along it toward the eye (mu: the cosine
 * between the path, eye-ward, and the sun's light going down). */
fn waterPath(depth0: f32, dirY: f32, dist0: f32, mu: f32, sunE: vec3f, skyE: vec3f) -> WaterPath {
  let dist = select(dist0, min(dist0, max(depth0, 0.0) / dirY), dirY > 1e-3);   // a path going up leaves at the surface
  let st = U.sigma.rgb;
  let kd = st - 0.75 * WATER_S;   // light going down: the absorption and a quarter of the scattering
  let kds = kd / max(-U.refr.y, 0.2);
  let k = signedSafe(st - kds * dirY);
  let sun = WATER_S * waterPhase(mu) * sunE * exp(-kds * max(depth0, 0.0)) * (1.0 - exp(-k * dist)) / k;
  let ka = signedSafe(st - kd * dirY);
  let sky = WATER_S * skyE * exp(-kd * max(depth0, 0.0)) * (1.0 - exp(-ka * dist)) / ka * MS_BOOST * 0.25;
  var o: WaterPath;
  o.tr = exp(-st * dist); o.light = sun + sky;
  return o;
}
// one train of ripples, gone where a pixel (fp across on the water) holds much of its length
fn rippleWave(p: vec2f, d: vec2f, len: f32, t: f32, ph: f32, fp: f32) -> vec2f {
  let k = 2.0 * PI / len;
  return d * (0.030 * (1.0 - smoothstep(0.10, 0.40, fp / len)) * cos(k * dot(d, p) - sqrt(9.8 * k) * 0.65 * t + ph));
}
/** The slope of small ripples on the pools, moving: four trains and a little noise, so it never repeats. Each train
 * bends and comes and goes across the water: a straight crest from wall to wall is a stripe seen from a low seat. */
fn ripples(p0: vec2f, t: f32, fp: f32) -> vec2f {
  let bend = vec2f(vnoise(p0 * 1.7 + t * 0.11), vnoise(p0 * 1.9 - t * 0.09 + 7.3)) - 0.5;
  let p = p0 + bend * 0.34; let a = vnoise(p0 * 2.6 + vec2f(t * 0.21, 3.1)); let b = vnoise(p0 * 3.4 - vec2f(t * 0.17, 9.4));
  var g = rippleWave(p, vec2f(0.94, 0.34), 0.31, t, 0.0, fp) * (1.5 * a) + rippleWave(p, vec2f(-0.5, 0.87), 0.19, t, 1.7, fp) * (1.5 * b);
  g += rippleWave(p, vec2f(0.2, -0.98), 0.13, t, 3.1, fp) * (1.5 - 1.4 * a) + rippleWave(p, vec2f(-0.83, -0.56), 0.083, t, 4.4, fp) * (1.5 - 1.4 * b);
  let q = p * 9.0 + vec2f(t * 0.35, -t * 0.27);
  let n0 = vnoise(q);
  return g + vec2f(vnoise(q + vec2f(0.03, 0.0)) - n0, vnoise(q + vec2f(0.0, 0.03)) - n0) * 0.13;
}
/** How much of the traced light net is left as the sun goes down: a low sun's rays run so far through the water that its lines smear into streaks. */
fn netK() -> f32 { return smoothstep(0.10, 0.42, U.sun.y); }
/** The caustics' net: two layers of drifting cells, bright along the edges between them (0 to about 1). */
fn causticNet(p: vec2f, t: f32) -> f32 {
  var c = 0.0;
  for (var l = 0; l < 2; l++) {
    let q = p * select(7.0, 11.0, l == 1) + vec2f(0.11, -0.07) * t * f32(l + 1);
    let cell = floor(q);
    var f1 = 9.0;
    var f2 = 9.0;
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        let g = cell + vec2f(f32(x), f32(y));
        let h = vec2f(hash21(g), hash21(g + 17.3));
        let d = length(g + 0.5 + 0.4 * sin(t * (0.6 + h) + h * 6.28) - q);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
      }
    }
    c += 1.0 - smoothstep(0.0, 0.12, f2 - f1);
  }
  return c * 0.5;
}
/** What stands above the pool, in it: the scene followed along a ray from p on the water (a: how much of it was found). */
fn mirrored(p: vec3f, d: vec3f) -> vec4f {
  var was = 0.0; var step = 0.045;
  for (var k = 0; k < 20; k++) {
    let t = was + step; let q = p + d * t; let c = V.vp * vec4f(q, 1.0); let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5;
    if (c.w <= 0.0 || any(abs(uv - 0.5) > vec2f(0.5))) { break; }
    let gap = distance(q, V.eye.xyz) - textureLoad(distTex, vec2i(uv * U.screen.xy), 0).r;
    if (gap > 0.0 && gap < 0.10 + 1.2 * step) {
      var a = was; var b = t; var hit = uv; var there = 0.0; var miss = 0.0;
      for (var j = 0; j < 5; j++) {
        let m = 0.5 * (a + b); let qm = p + d * m; let cm = V.vp * vec4f(qm, 1.0); hit = cm.xy / cm.w * vec2f(0.5, -0.5) + 0.5;
        there = textureLoad(distTex, vec2i(hit * U.screen.xy), 0).r; miss = distance(qm, V.eye.xyz) - there;
        if (miss > 0.0) { b = m; } else { a = m; }
      }
      let rim = smoothstep(0.0, 0.06, min(min(hit.x, 1.0 - hit.x), min(hit.y, 1.0 - hit.y)));
      let e = V.inv * vec4f(hit.x * 2.0 - 1.0, 1.0 - hit.y * 2.0, 1.0, 1.0); let y = V.eye.y + normalize(e.xyz / e.w - V.eye.xyz).y * there;
      if (y > p.y + 0.01 && abs(miss) < 0.04 + 0.03 * step) {   // (not the pool's own wall under the water, nor something it only went by behind the edge of)
        return vec4f(textureSampleLevel(sceneTex, linS, hit, 0.0).rgb, rim * (1.0 - smoothstep(5.0, 9.0, b)));
      }
    }
    was = t; step *= 1.27;
  }
  return vec4f(0.0);
}
@fragment fn fsPoolWater(i: WOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let fd = distance(i.wp, V.eye.xyz);
  let od = textureLoad(distTex, px, 0).r;
  let raw = textureLoad(backTex, px, 0).r;
  let bd = select(raw, raw - 10000.0, raw > 5000.0 && raw < 50000.0);
  let path = max(min(od, bd) - fd, 0.0);
  let v = normalize(V.eye.xyz - i.wp);
  // small rings going out from whatever stands or floats in it, told by how little water lies before its side
  let out = V.right.xyz * dpdx(path) + V.up.xyz * dpdy(path) * -1.0; let away = (U.Minv * vec4f(out, 0.0)).xz; let touch = exp(-path * 15.0) * (1.0 - smoothstep(0.02, 0.08, fwidth(path))) * (1.0 - smoothstep(4.0, 11.0, fd));
  let s = water(i.lp.xz);
  // a wave's own slope, over a few of the simulation's cells and never steep: its fronts are one cell thick, and seen so they are a
  // sheet of cellophane drawn across the pool. Where it is steep the water breaks up in small ripples instead
  let e = 1.6 * GDX; let near4 = 0.25 * (water(i.lp.xz + vec2f(e, 0.0)).yz + water(i.lp.xz - vec2f(e, 0.0)).yz + water(i.lp.xz + vec2f(0.0, e)).yz + water(i.lp.xz - vec2f(0.0, e)).yz);
  let steep = mix(s.yz, near4, 0.7); let hard = length(steep);
  let own = steep / sqrt(1.0 + 30.0 * hard * hard) * smoothstep(0.0, 0.36, s.x - s.w);   // the sim's cells against a wall hold no slope of their own
  let rip = ripples(i.lp.xz, U.eye.w, fd * 0.611 * U.screen.w / max(v.y, 0.05)) * (1.0 + 2.2 * smoothstep(0.03, 0.30, hard)) * smoothstep(0.0, 0.03, s.x - s.w) + away / max(length(away), 1e-5) * 0.10 * touch * (0.5 + vnoise(i.lp.xz * 5.0 + U.eye.w * 0.3)) * cos(path * 74.0 - U.eye.w * 4.2);   // none where the water thins to nothing
  let n = nWorld(normalize(vec3f(-own.x - rip.x, 1.0, -own.y - rip.y)));
  // refraction (after minamo): a screen-space offset from the ripples' lean, bounded by the water's thickness here and
  // shrinking with distance, steady where re-projecting the refracted ray marbles; none on still water, or a thing
  // afloat would show again, shifted, under itself
  let rr = refract(-v, n, 1.0 / 1.333);
  let pl = min(path, 1.2);
  let base = i.pos.xy * U.screen.zw;
  let lean = n - nWorld(vec3f(0.0, 1.0, 0.0)); let nv = vec2f(dot(lean, V.right.xyz), -dot(lean, V.up.xyz));
  let give = nv * 0.075 / max(fd * 0.3, 1.0);   // (stronger than minamo's 0.03: a pool's ripples bend its tiles' lines)
  let first = clamp(base + give * clamp((s.x - s.w) / max(v.y, 0.2) / 1.25, 0.0, 1.0), vec2f(0.001), vec2f(0.999));   // as far as the floor would shift, then as far as what is met there does
  var uv = clamp(base + give * clamp((textureSampleLevel(distTex, linS, first, 0.0).r - fd) / 1.25, 0.0, 1.0), vec2f(0.001), vec2f(0.999));
  let far = V.inv * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 1.0, 1.0); let seen = textureSampleLevel(distTex, linS, uv, 0.0).r;
  if (seen < fd || V.eye.y + normalize(far.xyz / far.w - V.eye.xyz).y * seen > i.wp.y - 0.004) { uv = base; }   // in front of the water there, or over it: straight through
  let behind = textureSampleLevel(sceneTex, linS, uv, 0.0).rgb;
  // along the refracted path: what lies behind, dimmed channel by channel, and the sun's and the sky's light the water
  // scatters toward the eye; by night the pool's lamps light it from within
  let sh = shadowAt(i.wp, n);
  let rdl = normalize((U.Minv * vec4f(rr, 0.0)).xyz);
  let wpath = waterPath(0.0, rdl.y, path, dot(-rdl, U.refr.xyz), sunC() * 0.55 * sh, ambient(vec3f(0.0, 1.0, 0.0)));
  let T = wpath.tr;
  var col = behind * T + wpath.light + U.tint.rgb * (0.9 + 0.5 * sh) * (1.0 - T) * smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w);
  col += poolLight(i.lp, vec3f(0.0,1.0,0.0)) * (vec3f(1.0) - T) * .28;
  // foam: wakes, white water and churn (the simulation's); where the flume falls in, with two broken arcs of it drawn out
  // along the round pool's swirl; and the whirlpool's three arms, wound in to the drain. All of it bubbles, wider apart where it thins
  var much = smoothstep(0.03, 0.95, textureSampleLevel(foamTex, linS, i.lp.xz / (2.0 * HALF) + 0.5, 0.0).r + 0.10 * (vnoise(i.lp.xz * 21.0 + U.eye.w * 0.2) - 0.5));
  var lace = i.lp.xz * 52.0 + vec2f(U.eye.w * 0.25, 0.0); var fine = vec2f(2.3);
  let c = i.lp.xz - ROUND.xy; let far0 = length(c); let whirl = U.pal[${PAL.HOUSE + 2}].y;
  let ql = length((i.lp.xz - vec2f(${f(P.SLIDE[P.SLIDE.length-1][0])}, ${f(P.SLIDE[P.SLIDE.length-1][2])})) * vec2f(1.0, 0.78));
  if (far0 < ROUND.z && (ql < 0.80 || whirl > 0.0)) {
    let turn = atan2(c.y, c.x);
    if (ql < 0.80) {
      let rr0 = far0 + 0.018 * vnoise(vec2f(turn * 9.0 + U.eye.w * 0.5, 1.7));
      let arc = exp(-pow((rr0 - 0.80) * 20.0, 2.0)) + 0.8 * exp(-pow((rr0 - 0.66) * 24.0, 2.0));
      much = max(much, max(smoothstep(0.27, 0.03, ql + 0.08 * vnoise(i.lp.xz * 22.0 - U.eye.w * 1.3)), 0.62 * arc * smoothstep(0.80, 0.12, ql + 0.25 * vnoise(vec2f(turn * 8.0 + U.eye.w * 0.5, rr0 * 9.0)))));
      lace = vec2f(turn * 0.8, rr0) * 56.0 + vec2f(U.eye.w * 2.0, 0.0);
    }
    if (whirl > 0.0) {
      let a = U.eye.w * 1.1; let r = far0 / ROUND.z; let q = vec2f(c.x * cos(a) + c.y * sin(a), c.y * cos(a) - c.x * sin(a));   // turning with it
      let wound = 3.0 * (turn - a + 1.5 * log(r + 0.05)); let arm = 0.5 + 0.5 * sin(wound + 1.6 * (vnoise(q * 5.0) - 0.5));
      much = max(much, whirl * smoothstep(0.62, 1.0, arm + 0.16 * (vnoise(q * 13.0) - 0.5)) * smoothstep(0.05, 0.16, r) * (1.0 - 0.55 * smoothstep(0.55, 1.0, r)));
      let which = round(wound / 6.2831853 - 0.25);   // each arm's lace is laid out from its own middle: what does not meet lies between two arms, where there is no foam
      lace = vec2f((wound - 1.5707963 - 6.2831853 * which) * 3.6 + 9.0 * (which - 3.0 * floor(which / 3.0)), far0 * 34.0) + 2.6 * vec2f(vnoise(q * 7.0), vnoise(q * 7.0 + 5.0)); fine = vec2f(1.4, 2.0);   // drawn out along its way, and bent: straight, it is a ring of dashes; round bubbles, a whole one farther each frame, would only shimmer
    }
  }
  if (much > 0.0) {
    let boil = vnoise(lace * 0.16 - vec2f(U.eye.w * 0.9, 0.0)) * 0.6 + vnoise(lace * 0.41 + vec2f(U.eye.w * 1.4, 5.0)) * 0.4;   // the air driven down with it: a pale cloud under the water, rolling
    let milk = smoothstep(0.15, 1.05, much + 0.9 * (boil - 0.5) + 0.3 * (vnoise(lace * 1.1) - 0.5)) * 0.50;
    col = mix(col, vec3f(0.42, 0.86, 0.88) * (ambient(vec3f(0.0, 1.0, 0.0)) + sunC() * 0.42 * max(sh, 0.35) + U.tint.rgb * 1.1 * smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w)), milk);
    let open = 1.02 - 0.62 * much; let skin = foamed(lace, open) * foamed(lace * fine + 9.0, open * 0.92) * mix(1.0, foamed(lace * fine * 2.2 + 4.0, open * 0.85), 0.7);   // and on it the bubbles it comes up in, small ones in the gaps between large
    let white = smoothstep(0.06, 0.55, much * skin + 0.35 * (boil - 0.5) * much) * (0.74 + 0.22 * boil);
    col = mix(col, vec3f(0.90, 0.97, 0.98) * (ambient(vec3f(0.0, 1.0, 0.0)) + sunC() * 0.5 * max(sh, 0.3) + U.tint.rgb * 1.3 * smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w)), white);
  }
  let dim = smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w); col *= mix(vec3f(1.0), vec3f(0.30, 0.80, 0.90), dim * smoothstep(0.0, 0.30, path)) * mix(vec3f(1.0), vec3f(0.78, 1.22, 1.10), (1.0 - smoothstep(0.05, 0.4, U.sun.y)) * (1.0 - dim) * smoothstep(0.0, 0.30, path));   // by a low sun it stays a pool's turquoise, by night a deep teal, not the pale of its own lit floor
  // the sky in it, as much as exact Fresnel gives back, and the sun glinting off the ripples
  var rf = reflect(-v, n);
  rf.y = abs(rf.y);
  let F = fresnelExact(max(dot(n, v), 1e-3), 1.333);
  let over = mirrored(i.wp, normalize(mix(vec3f(rf.x, max(rf.y, 0.02), rf.z), reflect(-v, vec3f(0.0, 1.0, 0.0)), 0.55)));
  col = mix(col, mix(env(rf), over.rgb, over.a), mix(F, max(F, 0.10), over.a) / (1.0 + 2.4 * F));   // held back at a low angle, so from a seat it is the pool one sees and not the sky
  col += sunC() * min(specGGX(n, v, U.sun.xyz, 0.03), 60.0) * fresnelExact(max(dot(normalize(v + U.sun.xyz), v), 1e-3), 1.333) * sh * 1.5;
  col += ambient(vec3f(0.0, 1.0, 0.0)) * 0.16 * (1.0 - smoothstep(0.004, 0.016, path)) * touch;   // the water climbs a little way up its side, and shines there
  return vec4f(col, 1.0);
}
`;

// The sprites (fx.js, critters.js): facing the camera, each three vec4 in inst from base (position and size, colour
// and alpha, shape, turn, flap and glow), its shape drawn in the fragment (a drop, a bubble, a heart, a star, a petal,
// a bolt: a tapped duck's burst, bright; a fish, lit as the hour is; a spark, a soft glowing point), its edge smoothed
// whatever its size. A butterfly is not: its sprite lies along the way it goes (turn) and folds between its columns, at the
// body, and its scales are drawn on it; a gull's slot is drawn as the bird itself (gull.js, vsGull below)
const fxWGSL = (base) => /* wgsl */ `
const FX_BASE: u32 = ${base}u;
struct FxOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) @interpolate(flat) shape: f32, @location(3) wp: vec3f, @location(4) @interpolate(flat) fg: vec2f }
fn fxPlace(c: vec2f, ii: u32) -> FxOut {
  let b = FX_BASE + 3u * ii;
  let a = inst[b];
  let e = inst[b + 2u];
  let q = vec2f(c.x * cos(e.y) - c.y * sin(e.y), c.x * sin(e.y) + c.y * cos(e.y)) * select(a.w, min(a.w, distance(toWorld(a.xyz), V.eye.xyz) * select(0.012, 0.03, e.x < 7.5)), (e.w > 0.0 && (e.x < 5.5 || e.x > 6.5)) || (e.x > 7.5 && e.x < 8.5));   // a spark or a firefly stays a point however near it comes
  var o: FxOut;
  o.wp = toWorld(a.xyz) + V.right.xyz * q.x + V.up.xyz * q.y;
  if (e.x > 6.5 && e.x < 7.5) {
    let fold = mix(-0.15, 1.35, 0.5 + 0.5 * sin(e.z * 6.2832)); let out = abs(c.x) * cos(fold); let rise = abs(c.x) * sin(fold);
    let fwd = normalize(vec3f(sin(e.y), 0.35, cos(e.y))); let side = normalize(cross(vec3f(0.0, 1.0, 0.0), fwd)); let up = cross(fwd, side);
    o.wp = toWorld(a.xyz + (side * sign(c.x) * out + up * rise + fwd * c.y) * a.w);
  }
  if (e.x > 13.5) {   // a torch's flame: upright, turned to the eye
    let at = toWorld(a.xyz); o.wp = at + (normalize(cross(vec3f(0.0, 1.0, 0.0), V.eye.xyz - at)) * c.x * 0.78 + vec3f(0.0, c.y, 0.0)) * a.w;
  } else if (e.x > 12.5) {   // a splash's crown: a card before it, big enough for all of it (crownAt looks along the ray)
    let k = inst[b + 1u]; let at = toWorld(a.xyz); let big = max(k.x * 1.7, k.y) * 1.2;
    o.wp = at + normalize(V.eye.xyz - at) * k.x * 1.6 + (V.right.xyz * c.x + V.up.xyz * c.y) * big;
  } else if (e.x > 11.5) {   // a bead of water: long the way it flies
    let way = vec3f(cos(e.z) * sin(e.y), sin(e.z), cos(e.z) * cos(e.y)); let side = normalize(cross(way, V.eye.xyz - toWorld(a.xyz)) + vec3f(1e-4, 0.0, 0.0)); let tall = normalize(cross(V.eye.xyz - toWorld(a.xyz), side));
    o.wp = toWorld(a.xyz) + (side * c.x + tall * c.y * mix(1.0, 1.7, abs(dot(way, tall)))) * a.w;
  }
  o.pos = select(V.vp * vec4f(o.wp, 1.0), vec4f(0.0, 0.0, -1.0, 1.0), e.x > 5.5 && e.x < 6.5);   // (a gull: vsGull)
  o.uv = c; o.col = inst[b + 1u]; o.shape = e.x; o.fg = select(e.zw, vec2f(e.y, e.w), e.x < 5.5);
  return o;
}
// a glow (glow over 0) is light added over the finished picture (fsGlow), the rest stands in the scene with everything else
@vertex fn vsFx(@location(0) c: vec2f, @builtin(instance_index) ii: u32) -> FxOut { var o = fxPlace(c, ii); if (o.fg.y > 0.0 || o.shape > 9.5) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); } return o; }
@vertex fn vsGlow(@location(0) c: vec2f, @builtin(instance_index) ii: u32) -> FxOut { var o = fxPlace(c, ii); if (o.fg.y <= 0.0 && o.shape < 9.5) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); } return o; }
/** The sheet of water a splash throws up, a cone open at the top with a torn rim: where the eye's ray goes through its near side and its far. */
fn crownAt(i: FxOut, day: f32) -> vec4f {
  let R = i.col.r; let H = i.col.g; let t = i.col.b; let big = max(R * 1.7, H) * 1.2;
  let card = i.wp - (V.right.xyz * i.uv.x + V.up.xyz * i.uv.y) * big; let o = V.eye.xyz - (card - normalize(V.eye.xyz - card) * R * 1.6); let d = normalize(i.wp - V.eye.xyz);
  let B = 0.46 * R / H; let A = 0.80 * R; let e = A + B * o.y;
  let qa = dot(d.xz, d.xz) - B * B * d.y * d.y; let qb = dot(o.xz, d.xz) - B * d.y * e; let q = qb * qb - qa * (dot(o.xz, o.xz) - e * e);
  if (q <= 0.0) { return vec4f(0.0); }
  let there = textureLoad(distTex, vec2i(i.pos.xy), 0).r; var c = vec4f(0.0);
  for (var k = 0; k < 2; k++) {   // the far side, then the near one over it
    let s = (-qb + select(-1.0, 1.0, k == 0) * sqrt(q)) / qa; let p = o + d * s; let h = p.y / H;
    if (s <= 0.0 || h < 0.0 || h > 1.0 || s > there) { continue; }
    let turn = atan2(p.z, p.x) / 6.2831853 + 0.5; let u = turn * 13.0; let cell = floor(u); let tall = hash21(vec2f(cell, i.fg.x * 91.0)); let f0 = fract(u) - 0.5;
    let edge = 0.50 + 0.10 * hash21(vec2f(min(cell, 12.0 - cell), i.fg.x * 37.0)) + (0.12 + 0.28 * tall) * pow(0.5 + 0.5 * cos(6.2831853 * f0), 1.6);
    let n = normalize(vec3f(p.x, -B * (A + B * p.y), p.z)); let face = abs(dot(n, d));
    let strand = vnoise(vec2f(abs(turn - 0.5) * 60.0 + i.fg.x * 40.0, h * 2.2 - t * 5.0)); let rim = exp(-pow((edge - h) / 0.075, 2.0));
    let torn = smoothstep(0.0, 0.25, strand + 0.9 - 1.1 * t - 0.45 * h * t);   // it comes apart from the top
    let a = clamp(0.10 + 0.34 * pow(1.0 - face, 2.0) + 0.34 * smoothstep(0.45, 0.85, strand) + 0.60 * rim, 0.0, 0.95) * (1.0 - smoothstep(edge - 0.03, edge + 0.05, h)) * torn * i.col.a;
    let lit_ = vec3f(0.62, 0.90, 0.94) * 0.75 + vec3f(0.55) * smoothstep(0.55, 0.9, strand) + vec3f(0.75) * rim * smoothstep(-0.2, 0.9, dot(n * sign(-dot(n, d)), U.sun.xyz));
    c = vec4f(lit_ * day * a, a) + c * (1.0 - a);
  }
  return c;
}
/** A flame of burning oil: tongues that part from its body and are gone, blue where it leaves the oil, white-gold inside, thin at its edges. */
fn flameAt(uv: vec2f, seed: f32) -> vec4f {
  let t = U.eye.w; let y = uv.y * 0.5 + 0.5; let gust = vnoise(vec2f(t * 1.3, seed * 40.0)) - 0.5;
  let lick = vec2f(uv.x * 1.7 + seed * 30.0, y * 2.1 - t * 2.6); let bend = (vnoise(lick) - 0.5) * 0.95 * y + gust * 0.9 * y * y + 0.10 * sin(t * 7.0 + seed * 9.0 - y * 6.0) * y;
  let x = uv.x + bend; let high = 0.74 + 0.26 * vnoise(vec2f(t * 3.1, seed * 17.0 + 3.0));
  let h = y / high; let wide = (0.30 + 0.42 * smoothstep(0.0, 0.22, h)) * pow(clamp(1.0 - h, 0.0, 1.0), 0.80) + 0.001;
  let fine = vnoise(vec2f(x * 4.6 + seed * 11.0, y * 4.2 - t * 4.6)); let split = smoothstep(0.62, 0.20, fine) * smoothstep(0.25, 0.85, h);
  let d = abs(x) / wide + 0.75 * split; let body = smoothstep(1.0, 0.62, d) * step(h, 1.0); let core = smoothstep(0.95, 0.15, d + 0.75 * h);
  let tone = mix(mix(vec3f(1.0, 0.20, 0.02), vec3f(1.0, 0.36, 0.035), body), vec3f(1.0, 0.70, 0.22), core);
  let blue = smoothstep(0.16, 0.02, h) * body; let a = body * mix(0.70, 0.95, core) * smoothstep(0.0, 0.05, h);
  return vec4f(mix(tone * mix(1.0, 0.58, U.pal[${PAL.SKY}].w) * (0.85 + 0.75 * core), vec3f(0.16, 0.30, 0.95) * 0.7, 0.7 * blue) * a, a * mix(0.55, 0.85, core));
}
/** What one sees through, laid over the finished picture (its colour multiplied by its alpha): a soap bubble, smoke, steam. */
fn softSprite(i: FxOut) -> vec4f {
  let r = length(i.uv); let day = mix(1.0, 0.30, U.pal[${PAL.SKY}].w);
  if (i.shape < 10.5) {   // a film of soap: next to nothing face on, colours running round its rim, the sky's window on it twice
    let e = i.uv / 0.96; let r2 = min(dot(e, e), 1.0); let z = sqrt(1.0 - r2); let nb = V.right.xyz * e.x + V.up.xyz * e.y + cross(V.right.xyz, V.up.xyz) * z;
    let thick = 1.2 + 0.8 * e.y + 0.6 * vnoise(e * 1.8 + vec2f(i.fg.x * 7.0, U.eye.w * 0.35)) + 1.3 * r2; let film = 0.5 + 0.5 * cos(6.2832 * (thick * vec3f(1.0, 1.21, 1.46) + vec3f(0.0, 0.10, 0.25)));
    let rim = pow(1.0 - z, 1.5); let a1 = (e - vec2f(-0.44, 0.50)) * vec2f(4.2, 6.4); let a2 = (e - vec2f(0.46, -0.52)) * vec2f(7.0, 10.0); let shine = exp(-dot(a1, a1)) + 0.45 * exp(-dot(a2, a2));
    let skin = (0.05 + 0.50 * rim) * smoothstep(1.0, 0.955, r / 0.96);
    let v = normalize(V.eye.xyz - i.wp);
    return vec4f((film * vec3f(1.10, 0.95, 1.15) * 1.5 * day + envOpen(reflect(-v, nb)) * 0.35) * skin + vec3f(1.9) * day * shine * smoothstep(1.0, 0.9, r2), skin * 0.8 + 0.6 * shine) * i.col.a;
  }
  if (i.shape > 13.5) { return flameAt(i.uv, i.fg.x); }
  if (i.shape > 12.5) { return crownAt(i, day); }
  if (i.shape > 11.5) {   // a bead of water: a bright rim, the sky's light on its shoulder, the rest clear
    let e = vec2f(i.uv.x * (1.0 + 0.35 * i.uv.y), i.uv.y) * 1.08; let q = dot(e, e); let h = e - vec2f(-0.28, 0.42); let shine = exp(-dot(h, h) * 13.0); let on = smoothstep(1.0, 0.80, q);
    let a = (0.30 + 0.45 * smoothstep(0.25, 0.85, q) + 0.8 * shine) * on * i.col.a; return vec4f((vec3f(0.62, 0.88, 0.95) * (0.30 + 0.45 * smoothstep(0.25, 0.85, q)) + vec3f(1.7) * shine) * on * i.col.a * day, min(a, 1.0));
  }
  // smoke or steam: billows folded over one another, thinning out to nothing at the edge
  let seed = vec2f(i.fg.x * 31.0, i.fg.x * 17.0); let slow = vec2f(0.0, -U.eye.w * 0.35); let fold = vec2f(vnoise(i.uv * 1.6 + seed + slow), vnoise(i.uv * 1.6 + seed.yx + 9.0 + slow));
  let puff = 0.62 * vnoise(i.uv * 1.9 + seed + fold * 1.3) + 0.38 * vnoise(i.uv * 4.3 + seed + fold * 2.4);
  let body = pow(max(1.0 - r * r, 0.0), 1.6) * smoothstep(0.12, 0.80, puff + 0.30 * (1.0 - r)); let top = 0.80 + 0.26 * i.uv.y + 0.22 * (puff - 0.5);
  let a = body * i.col.a; return vec4f(i.col.rgb * top * day * a, a);
}
@fragment fn fsGlow(i: FxOut) -> @location(0) vec4f {   // a bright core in a soft halo, enough to bloom
  if (i.shape > 9.5) { return softSprite(i); }
  let r = length(i.uv); let fall = clamp(1.0 - r, 0.0, 1.0); let glint = i.shape > 2.5 && i.shape < 3.5;   // a glint off the sea (a star): four thin rays from a point
  let rays = pow(fall, 3.0) * smoothstep(0.07, 0.0, min(abs(i.uv.x), abs(i.uv.y)) / max(fall, 0.05)) + 0.8 * exp(-r * r * 260.0);
  let a = select(1.0 - smoothstep(0.0, 0.3, r) + 0.35 * pow(fall, 3.0), rays, glint) * min(1.0, i.col.a * i.fg.y);
  return vec4f(i.col.rgb * (1.0 + 3.5 * i.fg.y) * a, a);
}
/** Negative inside the shape (not a distance: the edge is smoothed by its screen-space rate). */
fn fxShape(p: vec2f, s: f32, flap: f32) -> f32 {
  let r = length(p);
  let beat = 0.5 + 0.5 * sin(flap * 6.2832);
  let t0 = vec2f(abs(p.x), p.y + 0.36); let along = dot(t0, vec2f(-0.46, 0.8879)); var f = select(select(dot(t0, vec2f(0.8879, 0.46)) - 0.52, length(t0 - vec2f(0.0, 1.0)) - 0.06, along > 0.8879), length(t0) - 0.52, along < 0.0);   // a drop, its tail up
  if (s > 1.5) { let h = p * 1.2 + vec2f(0.0, -0.2); let x2 = h.x * h.x; f = pow(x2 + h.y * h.y - 1.0, 3.0) - x2 * h.y * h.y * h.y; }   // a heart
  if (s > 2.5) { f = r - (0.38 + 0.52 * pow(0.5 + 0.5 * cos(5.0 * (atan2(p.y, p.x) - 1.5708)), 3.0)); }   // a star, a point up
  if (s > 3.5) { f = length(p * vec2f(2.1, 1.0)) - 0.9; }                     // a petal
  if (s > 4.5) { let z = vec2f(p.x + 0.45 * p.y + 0.3 * sign(p.y) * step(0.15, abs(p.y)), p.y); f = abs(z.x) * 3.6 + abs(z.y) - 1.0; }   // a bolt
  if (s > 7.5) { f = r - 0.4; }   // a spark, a firefly
  if (s > 9.5) { return r - 0.96; }   // a soap bubble or a puff of smoke: shaded in softSprite
  if (s > 8.5) {   // a fish: a slim body, its tail swinging
    let t = p + vec2f(0.0, 0.18 * (beat - 0.5) * smoothstep(-0.3, -0.9, p.x));
    f = min(length(p * vec2f(1.0, 2.7)) - 0.62, max(abs(t.y) - (-t.x - 0.5) * 1.1, max(t.x + 0.5, -t.x - 1.0)));
  }
  return f;
}
/** A butterfly laid open, its head at +y: fore and hind wings with dark veins and a dark rim set with pale spots, round a furred body. */
fn butterflyAt(p: vec2f, base: vec3f, px: f32) -> vec4f {
  let q = vec2f(abs(p.x), p.y);
  let a1 = atan2(q.y - 0.05, q.x); let r1 = length(q - vec2f(0.0, 0.05)); let a2 = atan2(q.y + 0.02, q.x); let r2 = length(q - vec2f(0.0, -0.02));
  let R1 = 0.98 * pow(max(cos((a1 - 0.62) * 1.32), 0.0), 0.42) * (0.985 + 0.015 * cos(a1 * 34.0)); let R2 = 0.80 * pow(max(cos((a2 + 0.72) * 1.25), 0.0), 0.40) * (0.965 + 0.035 * cos(a2 * 22.0));
  let fore = r1 - R1; let hind = r2 - R2; let front = fore < 0.0 || fore < hind;
  let r = select(r2, r1, front); let R = select(R2, R1, front); let a = select(a2, a1, front); let u = r / max(R, 1e-3);
  let fine = 1.0 - smoothstep(0.02, 0.07, px);   // far off, its colour alone
  let vein = 1.0 - smoothstep(0.018, 0.050, abs(fract(a * select(3.2, 2.6, front) + 0.2) - 0.5) * r / select(3.2, 2.6, front) * 2.0);
  let rim = smoothstep(select(0.80, 0.76, front), select(0.86, 0.83, front), u + 0.03 * cos(a * 20.0));
  let spot = 1.0 - smoothstep(0.022, 0.034, length(vec2f((fract(a * 5.2) - 0.5) / 5.2 * r, r - R * 0.915)));
  var c = base * mix(1.25, 0.82, u) + vec3f(0.10, 0.09, 0.05) * (1.0 - smoothstep(0.0, 0.45, u));
  c = mix(c, vec3f(0.030, 0.022, 0.018), max(vein * 0.62 * smoothstep(0.12, 0.35, u) * fine, rim * mix(0.42, 0.93, fine)));
  c = mix(c, vec3f(0.95, 0.92, 0.82), spot * rim * fine);
  let body = length(vec2f(p.x * 17.0, (p.y - 0.02) * 2.1)) - 0.85; let horn = max(abs(abs(p.x) - 0.10 * smoothstep(0.35, 0.85, p.y) - 0.012) - 0.010, max(0.35 - p.y, p.y - 0.80));
  c = mix(c, vec3f(0.05, 0.035, 0.028) * (1.0 + 0.8 * fract(p.y * 9.0)), step(min(body, horn), 0.0));
  return vec4f(c, min(min(fore, hind), min(body * 0.1, horn)));
}
@fragment fn fsFx(i: FxOut) -> FOut {
  var o: FOut;
  // the butterfly, drawn whatever the shape: a rate across the screen may only be taken where every pixel goes
  let v = normalize(V.eye.xyz - i.wp); var n = normalize(cross(dpdx(i.wp), dpdy(i.wp)) + vec3f(0.0, 1e-12, 0.0));
  n = select(n, -n, dot(n, v) < 0.0);
  let k = butterflyAt(i.uv, i.col.rgb, max(fwidth(i.uv.x), fwidth(i.uv.y))); let kw = 0.9 * max(length(vec2f(dpdx(i.uv.x), dpdy(i.uv.x))), length(vec2f(dpdx(i.uv.y), dpdy(i.uv.y))));   // (not fwidth(k.w): it jumps where a wing ends)
  let f = fxShape(i.uv, i.shape, i.fg.x); let fw = fwidth(f);
  if (i.shape > 6.5 && i.shape < 7.5) {
    let through = max(dot(-n, U.sun.xyz), 0.0) * 0.55;   // a wing lit from behind glows
    o.c = vec4f(lit(k.rgb, n, v, 0.45, 0.03, 1.0, 0.3) + k.rgb * sunC() * through * (1.0 - 0.8 * U.pal[${PAL.SKY}].w), clamp(0.5 - k.w / max(kw, 1e-4), 0.0, 1.0) * i.col.a * smoothstep(0.03, 0.22, abs(dot(n, v))));   // (a wing seen edge on is thinner than a pixel)
    o.d = vec4f(distance(i.wp, V.eye.xyz), 0.0, 0.0, 1.0);
    return o;
  }
  if (i.shape < 5.5) {   // a charm: puffed up like a little cushion of glossy vinyl, the light through it a little
    let e = vec2f(0.03, 0.0); let g = vec2f(fxShape(i.uv + e, i.shape, 0.0) - fxShape(i.uv - e, i.shape, 0.0), fxShape(i.uv + e.yx, i.shape, 0.0) - fxShape(i.uv - e.yx, i.shape, 0.0));
    let deep = clamp(select(-f / 0.52, pow(max(-f, 0.0), 0.45), i.shape > 1.5 && i.shape < 2.5), 0.0, 1.0); let out = g / max(length(g), 1e-5) * (1.0 - deep); let q = vec2f(out.x * cos(i.fg.x) - out.y * sin(i.fg.x), out.x * sin(i.fg.x) + out.y * cos(i.fg.x));
    let face = cross(V.right.xyz, V.up.xyz); let m = normalize(V.right.xyz * q.x + V.up.xyz * q.y + face * sqrt(max(1.0 - dot(q, q), 0.02)));
    o.c = vec4f(lit(i.col.rgb, m, v, 0.16, 0.06, 1.0, 0.4) + i.col.rgb * (0.10 + 0.16 * deep), clamp(0.5 - f / max(fw, 1e-4), 0.0, 1.0) * i.col.a);
    o.d = vec4f(distance(i.wp, V.eye.xyz), 0.0, 0.0, 1.0);
    return o;
  }
  let r = length(i.uv);
  if (i.shape > 7.5 && i.shape < 8.5) { discard; }   // a firefly between its flashes is not seen
  let edge = clamp(0.5 - f / max(fw, 1e-4), 0.0, 1.0);
  let lit = select(1.5 - 0.35 * r, mix(1.0, 0.22, U.pal[${PAL.SKY}].w), i.shape > 5.5);   // a creature is lit as the hour is; a burst shines
  o.c = vec4f(i.col.rgb * lit, edge * i.col.a);
  o.d = vec4f(distance(i.wp, V.eye.xyz), 0.0, 0.0, 1.0);
  return o;
}
// The gulls (gull.js), each in its slot of the sprites (critters.js): turn the way it goes, flap 0 to 1 a beat (0: the wings
// held out, gliding), glow how far it leans into its turn. The outer wing follows the inner by a part of the beat and
// folds back as it rises.
struct GullOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) q: vec3f, @location(3) k: vec3f, @location(4) @interpolate(flat) c: vec4f }
@vertex fn vsGull(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) k: vec3f, @builtin(instance_index) ii: u32) -> GullOut {
  let b = FX_BASE + 3u * ii; let a = inst[b]; let e = inst[b + 2u];
  let turn = e.z * 6.2832; let beat = sin(turn + 0.38 * sin(turn)); let late = sin(e.z * 6.2832 - 1.0) + 0.84 * (1.0 - smoothstep(0.0, 0.12, min(e.z, 1.0 - e.z)));
  var q = p; var m = n;
  if (k.x > 0.5 && k.x < 2.5) {
    let sway = 0.03 * sin(U.eye.w * 1.7 + f32(ii) * 2.1);
    let near = 0.16 + sway + 0.42 * beat; let far = -0.20 + sway * 2.0 + 0.36 * late; let s = sign(p.x); let ax = abs(p.x);
    let i1 = min(ax, 0.36); let i2 = clamp(ax - 0.36, 0.0, 0.18); let i3 = max(ax - 0.54, 0.0); let t = mix(near, far, smoothstep(0.36, 0.54, ax)); let h = 0.5 * (near + far);
    let rising = max(cos(e.z * 6.2832), 0.0) * smoothstep(0.0, 0.12, min(e.z, 1.0 - e.z));
    q = vec3f(s * (i1 * cos(near) + i2 * cos(h) + i3 * cos(far) - p.y * sin(t)), i1 * sin(near) + i2 * sin(h) + i3 * sin(far) + p.y * cos(t), p.z - 0.35 * rising * i3);
    m = vec3f(n.x * cos(t) - s * n.y * sin(t), s * n.x * sin(t) + n.y * cos(t), n.z);
  }
  q.y -= 0.055 * beat;   // the body dips as the wings go up
  let fwd = vec3f(sin(e.y), 0.0, cos(e.y)); let left = vec3f(cos(e.y), 0.0, -sin(e.y));
  let side = left * cos(e.w) + vec3f(0.0, sin(e.w), 0.0); let up = vec3f(0.0, cos(e.w), 0.0) - left * sin(e.w);
  var o: GullOut;
  o.wp = toWorld(a.xyz + (side * q.x + up * q.y + fwd * q.z) * a.w); o.pos = V.vp * vec4f(o.wp, 1.0);
  o.n = nWorld(side * m.x + up * m.y + fwd * m.z); o.q = p; o.k = k; o.c = inst[b + 1u];
  return o;
}
@fragment fn fsGull(i: GullOut) -> FOut {
  let v = normalize(V.eye.xyz - i.wp); let n = normalize(i.n); let ax = i.k.y; let part = i.k.x;
  var c = i.c.rgb; var thin = 0.0; var rough = 0.75;
  if (part > 0.5 && part < 2.5) {
    let tip = smoothstep(0.76, 0.84, ax + 0.10 * i.k.z); let spot = 1.0 - smoothstep(0.022, 0.032, length(vec2f(ax - 0.915, (i.k.z - 0.5) * 0.06)));
    if (part < 1.5) { c = mix(c, vec3f(0.30, 0.36, 0.43), smoothstep(0.03, 0.09, i.k.z) * (1.0 - smoothstep(0.80, 0.86, i.k.z)) * smoothstep(0.05, 0.10, ax)); }
    let quill = abs(fract(ax * 13.0) - 0.5) * 2.0;   // the flight feathers, each a little darker where the next one covers it
    c *= 1.0 - 0.20 * smoothstep(0.62, 1.0, quill) * smoothstep(0.42, 0.62, i.k.z) - 0.07 * step(0.5, fract(i.k.z * 5.0 + 0.5 * step(0.5, fract(ax * 13.0)))) * (1.0 - smoothstep(0.42, 0.5, i.k.z)) * step(part, 1.5);
    c = mix(c, vec3f(0.030, 0.034, 0.042), tip * (1.0 - spot) * select(0.62, 1.0, part < 1.5));
    thin = smoothstep(0.35, 0.8, i.k.z) * (1.0 - tip);
  } else if (part > 3.5) { c *= 1.0 - 0.14 * smoothstep(0.7, 1.0, abs(fract((i.k.z - 0.5) * 6.0) - 0.5) * 2.0) * i.k.y; thin = i.k.y; }
  else if (part > 2.5) { c = mix(vec3f(0.93, 0.46, 0.03), vec3f(0.62, 0.05, 0.02), 1.0 - smoothstep(0.010, 0.018, length(i.q - vec3f(0.0, 0.006, 0.695)))); rough = 0.4; }
  else {
    let eye = length(vec2f(i.q.y - 0.062, i.q.z - 0.555)) + 1.0 * step(abs(i.q.x), 0.03);
    c *= mix(0.90, 1.0, smoothstep(-0.07, 0.03, i.q.y));
    c = mix(c, vec3f(0.80, 0.42, 0.05), 1.0 - smoothstep(0.0145, 0.0175, eye)); let pupil = 1.0 - smoothstep(0.0105, 0.0125, eye); c = mix(c, vec3f(0.012), pupil); rough = mix(rough, 0.15, pupil);
  }
  let through = max(dot(-n, U.sun.xyz), 0.0) * 0.35 * thin;   // the feathers' thin edges glow, lit from behind
  var o: FOut;
  o.c = vec4f(lit(c, n, v, rough, 0.03, 1.0, 0.25) + c * sunC() * through * (1.0 - 0.8 * U.pal[${PAL.SKY}].w), i.c.a);
  o.d = vec4f(distance(i.wp, V.eye.xyz), 0.0, 0.0, 1.0);
  return o;
}
`;
// three columns: a wing's tip, the body, the other tip
const FX_SHEET = { vert: new Float32Array([-1, 0, 1].flatMap((x) => [x, -1, x, 1])), index: new Uint32Array([0, 2].flatMap((a) => [a, a + 2, a + 3, a, a + 3, a + 1])) };
const VB_FX = [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }];

// The things for people (props.js: the models made in Blender), one mesh: each vertex its colour, its kind of surface
// and its placement, whose transform (rows) and tint are four vec4 in inst from base. Thin sheets (fronds, slings,
// panels) are lit on whichever side faces the eye; in the pools, wet and lit by the caustics, as the ducks. An
// inflatable's fourth vec4 is its ring (R, r, the side its neck stands on) and how flat it has gone: its tube squashes
// and wrinkles, it settles into the water, its neck folds forward and down until the head lies on the water.
const propWGSL = (base) => /* wgsl */ `
const PROP_BASE: u32 = ${base}u;
// A continuous, advected height field. The normal, reflection and sparse foam move together;
// there are no evenly spaced colour bars painted on the channel.
fn rideHeight(uv: vec2f, t: f32) -> f32 {
  let q = vec2f(uv.x - t*.34, uv.y);
  let bend = vnoise(q * vec2f(6.3,15.0)) * 2.1;
  return .0022*sin(q.x*39.0+q.y*24.0+bend) + .0015*sin(q.x*63.0-q.y*37.0+1.7+bend*.6);
}
struct PrOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) lp: vec3f, @location(2) n: vec3f, @location(3) col: vec3f, @location(4) @interpolate(flat) kind: f32,
  @location(5) defl: f32, @location(6) mp: vec3f, @location(7) shut: f32, @location(8) @interpolate(flat) own: f32 }
/** The one wind that goes over the island: how hard it blows at a place now (0 to 1), in gusts that travel with it along WIND. */
const WIND: vec2f = vec2f(-0.83, -0.56);   // in from the sea
fn gust(x: vec2f) -> f32 {
  let q = x - WIND * U.eye.w * 1.15; let a = vnoise(q * 0.42); let b = vnoise(q * 1.25 + 9.0);
  return smoothstep(0.34, 0.86, a * 0.72 + b * 0.28);
}
@vertex fn vsProp(@location(0) p0: vec3f, @location(1) n0: vec3f, @location(2) c: vec3f, @location(3) kind: f32, @location(4) ix: f32) -> PrOut {
  let b = PROP_BASE + 4u * u32(ix);   // (its fraction: how closed in the vertex is, loadProps)
  let r0 = inst[b]; let r1 = inst[b + 1u]; let r2 = inst[b + 2u]; let ex = inst[b + 3u];
  var p = p0;
  var n = n0;
  if (kind > 13.5 && kind < 14.5) {
    let route=flumeFrame(p0.xz);p.y+=rideHeight(route.uv,U.eye.w);
  }
  if (kind > 4.5 && kind < 5.5) {   // leaves stir in the wind, the further out from the stem the more
    let out = length(p0.xz); let t = U.eye.w * 1.15 + r0.w * 1.7 + r2.w * 1.3; let far = out * out * smoothstep(0.12, 0.8, p0.y) * step(out, 1.2);
    // the whole plant leans, its leaves lift and drop, their edges tremble: each more in a gust, and all of them the way it blows
    let at = vec2f(r0.w, r2.w); let blow = gust(at + p0.xz * 0.6); let push = WIND.x * r0.xyz + WIND.y * r2.xyz;
    p += far * ((0.4 + 0.9 * blow) * vec3f(0.050 * sin(t + p0.y * 2.0), 0.075 * sin(t * 1.4 + p0.x * 3.1), 0.050 * sin(t * 0.83 + p0.x * 2.0))
      + (0.010 + 0.034 * blow) * vec3f(0.0, sin(U.eye.w * 5.3 + p0.z * 9.0 + p0.x * 6.0), 0.0) + push * (0.03 + 0.15 * blow) - vec3f(0.0, 0.05 * blow, 0.0));
    p += push * 0.022 * blow * p0.y * p0.y * smoothstep(0.1, 0.8, p0.y);
  }
  let loose = fract(kind) * 2.5;   // what hangs (props.js HANGS): carried the way the wind blows, swinging back between its gusts, a slow fold running down it
  if (loose > 0.0) {
    let t = U.eye.w; let at = vec2f(r0.w, r2.w); let blow = gust(at + p0.xz * 0.5); let phase = r0.w * 1.7 + r2.w * 2.3 + p0.x * 2.6 + p0.z * 3.4; let push = WIND.x * r0.xyz + WIND.y * r2.xyz;
    p += loose * (push * (0.012 + 0.085 * blow + (0.010 + 0.020 * blow) * sin(t * 1.9 + phase)) + n0 * (0.004 + 0.014 * blow) * sin(t * 3.4 + phase * 2.0 + p0.y * 17.0));
  }
  let d = select(0.0, ex.w, kind < 6.5);   // how flat an inflatable has gone (a tint's w is 0)
  if (d > 0.0) {
    let R = ex.x; let r = ex.y; let side = ex.z;
    let along = side * p0.x;
    if (along > R - r * 0.8 && p0.y > r * 0.55) {   // the neck and the head: folding forward and down, more toward the top
      let rel = vec2f(along - R, p0.y - r * 0.6);
      let ang = d * 1.75 * (0.3 + 0.7 * clamp(rel.y / 0.5, 0.0, 1.0));
      let cs = cos(ang); let sn = sin(ang);
      let q = vec2f(rel.x * cs + rel.y * sn, -rel.x * sn + rel.y * cs);
      p = vec3f(side * (R + q.x), r * 0.6 + q.y, p0.z);
      let nr = vec2f(side * n0.x * cs + n0.y * sn, -side * n0.x * sn + n0.y * cs);
      n = vec3f(side * nr.x, nr.y, n0.z);
    } else {   // the ring (with its wings and tail): its tube squashed flat and wrinkled
      let rho = max(length(p0.xz), 1e-4);
      let a = atan2(p0.z, p0.x);
      let cs0 = vec2f(rho - R, p0.y);
      let wr = d * r * 0.22 * (sin(a * 9.0 + cs0.y * 40.0) * 0.6 + sin(a * 17.0 - cs0.x * 50.0) * 0.4);
      let cs1 = vec2f(cs0.x * (1.0 + 0.3 * d), cs0.y * (1.0 - 0.72 * d)) + normalize(cs0 + vec2f(1e-5)) * wr;
      p = vec3f(p0.x / rho * (R + cs1.x), cs1.y, p0.z / rho * (R + cs1.x));
      n = normalize(vec3f(n0.x, n0.y / (1.0 - 0.72 * d), n0.z));
    }
    p.y -= d * r * 0.55;   // settling lower as it empties
  }
  let lp = vec3f(dot(r0.xyz, p) + r0.w, dot(r1.xyz, p) + r1.w, dot(r2.xyz, p) + r2.w);
  var o: PrOut;
  o.wp = toWorld(lp); o.pos = V.vp * vec4f(o.wp, 1.0); o.lp = lp;
  o.n = nWorld(vec3f(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
  o.col = select(c, c * ex.rgb, kind > 6.5 && kind < 7.5);   // dyed cloth, its own shade baked in
  o.kind = kind; o.defl = select(d, ex.w, ex.w < 0.0); o.mp = p0; o.shut = fract(ix); o.own = floor(ix);   // under 0: part of a bottle (props.js)
  if (kind > 21.5 && kind < 22.5) { o.col = c * ex.rgb; }   // what whirls in the jug: its own mixture's colour
  if (kind > 12.5 && kind < 13.5) { o.col = c * ex.rgb; }   // dyed glass
  if (kind > 7.5 && kind < 8.5) { o.col = c * ex.rgb; }   // a stone: its own shade of the rock
  return o;
}
// what the sea has done to a stone or a post: x how wet it is, y the bright weed at the water's edge, z the dark under it, each with a ragged edge
const WEED_LIT: vec3f = vec3f(0.142, 0.166, 0.040);
const WEED_DEEP: vec3f = vec3f(0.030, 0.095, 0.075);
fn tideMark(p: vec3f) -> vec3f {
  let up = p.y - SEA; if (up > 0.34) { return vec3f(0.0); }
  let rag = noise3(p * vec3f(9.0, 5.0, 9.0)) - 0.5; let fine = noise3(p * vec3f(48.0, 17.0, 48.0)) - 0.5;
  return vec3f(1.0 - smoothstep(0.14, 0.24, up + 0.16 * rag + 0.03 * fine), 0.88 * (1.0 - smoothstep(0.055, 0.095, up + 0.11 * rag + 0.07 * fine)), 0.75 * (1.0 - smoothstep(-0.26, -0.07, up + 0.10 * rag + 0.03 * fine)));
}
/** How far along its front the title's wave runs ahead or hangs back. */
fn waveLobe(x: vec2f) -> f32 { return (1.0 - 0.38 * smoothstep(3.0, 3.8, x.x)) * (0.80 + 0.28 * vnoise(vec2f(x.x * 0.9 + 2.0, 3.0)) + 0.13 * vnoise(vec2f(x.x * 2.9, 8.0)) + 0.030 * vnoise(vec2f(x.x * 11.0, 1.0 + U.eye.w * 0.4))); }   // (short of the towel past the title)
// what stands or lies on the beach while the title's wave is over it (fsIsle's sheet): x how far under its surface (below 0:
// clear of it), y how much sea is over the sand there, z the wet it leaves behind
fn inWave(p: vec3f) -> vec3f {
  let T = U.pal[${PAL.TITLE}];
  if (max(T.x, T.z) <= 0.0 || p.z < 5.2 || p.y > SEA + 0.7) { return vec3f(-1.0, 0.0, 0.0); }
  let sd = isleSd(p.xz); if (sd > -0.12) { return vec3f(-1.0, 0.0, 0.0); }   // on the sand only: the rocks have the sea itself
  let lobe = waveLobe(p.xz); let sand = SEA + 0.36 * clamp(-sd / 2.4, 0.0, 1.0); let behind = sd + T.x * lobe;
  let deep = 1.0 - exp(-max(behind, 0.0) * 1.3);
  let level = sand + 0.016 + 0.060 * deep + 0.010 * (vnoise(p.xz * 16.0 + U.eye.w) - 0.5);
  let wet = smoothstep(0.0, 0.2, sd + T.y * lobe * (0.35 + 0.65 * T.z)) * smoothstep(0.0, 0.25, T.z) * (1.0 - smoothstep(0.05, 0.12, p.y - sand));
  return vec3f(select(-1.0, level - p.y, T.x > 0.0 && behind > 0.0), deep, wet);
}
// What years by the sea have done to a hard thing (Word.md: wear, weathering, grime). bare: the paint chipped or the skin rubbed off, first where
// hands and feet meet an arris, and deep: through the undercoat too; dirt: what has settled in the hollows and splashed up its foot; run: the marks rain leaves down a face; sun: how
// bleached; scuff: hair scratches; big, mid, fine, grit: the thing's own patches (0.3, 0.06, 0.013 and 0.004 units across), each gone before it is a pixel wide;
// h: the relief of it all, in units. A pattern lies on the thing itself (i.mp), another on each of its kind (i.own).
struct Worn { bare: f32, deep: f32, dirt: f32, run: f32, sun: f32, scuff: f32, big: f32, mid: f32, fine: f32, grit: f32, h: f32 }
fn weather(i: PrOut, k: u32, up: f32, edge: f32, px: f32) -> Worn {
  var w: Worn; let q = i.mp + fract(i.own * vec3f(0.618, 0.382, 0.237)) * 9.0; let tall = 1.0 - smoothstep(0.35, 0.75, abs(up));
  w.big = fnoise3(q * 3.3); w.mid = 0.5; w.fine = 0.5; w.grit = 0.5;
  let n1 = 1.0 - smoothstep(0.0035, 0.0075, px); let n2 = 1.0 - smoothstep(0.0016, 0.0050, px); let n3 = 1.0 - smoothstep(0.0005, 0.0016, px);
  if (n1 > 0.0) { w.mid = mix(0.5, fnoise3(q * 16.0), n1); }
  if (n2 > 0.0) { w.fine = mix(0.5, fnoise3(q * 74.0), n2); }
  if (n3 > 0.0) { w.grit = mix(0.5, fnoise3(q * 230.0), n3); }
  let still = distance(i.mp, i.lp) < 0.002; let foot = select(i.mp.y, i.lp.y - TER, still);   // how high over the ground it stands on
  // chips: where the arris is sharp and the patch is a worn one, their rims crisp
  var lot = 0.5; if (n1 > 0.0) { lot = fnoise3(q * 6.7 + 31.0); }   // in lots with sound paint between, or the patch alone would dash every arris like a road
  let loose = select(edge * (0.42 * w.big + 0.52 * lot) + 0.40 * (w.mid - 0.5), edge * (0.34 + 0.26 * lot) + 0.16 * (w.mid - 0.5), k == 23u) + select(0.90, 0.45, k == 23u) * (w.fine - 0.5) + 0.36 * (w.grit - 0.5);   // (the lamps: rubbed all along)
  let soft = select(0.035, 0.16, k == 23u) + 0.10 * smoothstep(0.0008, 0.006, px); w.bare = smoothstep(0.52 - soft, 0.52 + soft, loose) * n1; w.deep = smoothstep(0.62 - soft, 0.62 + soft, loose) * n1;
  w.dirt = clamp(i.shut * (0.45 + 1.1 * w.mid) + 0.55 * (1.0 - smoothstep(0.0, 0.075, foot + 0.09 * (w.mid - 0.5))) * step(-0.02, foot) * (0.4 + w.big), 0.0, 1.0);
  if (tall > 0.0 && n1 > 0.0) { let c = vec2f((q.x + q.z) * 41.0, q.y * 2.1); w.run = tall * n1 * smoothstep(0.60, 0.86, 0.72 * fnoise(c) + 0.28 * fnoise(c * vec2f(3.1, 1.7) + 7.0)) * smoothstep(0.28, 0.62, w.big + 0.25 * (fnoise(vec2f(c.x * 0.5, q.y * 11.0)) - 0.5)); }
  w.sun = clamp(0.35 + 0.65 * up, 0.0, 1.0) * smoothstep(0.30, 0.72, w.big + 0.22 * (w.mid - 0.5));
  if (n3 > 0.0 && (k == 2u || k == 4u || k == 17u)) {   // hair scratches, two ways across each other, short
    let a = vec2f(dot(q, vec3f(0.62, 0.35, 0.70)), dot(q, vec3f(-0.52, 0.81, 0.27))); let b = vec2f(dot(q, vec3f(-0.30, 0.52, 0.80)), dot(q, vec3f(0.79, 0.61, -0.10)));
    w.scuff = n3 * max(smoothstep(0.90, 0.985, 1.0 - abs(2.0 * fnoise(a * vec2f(14.0, 300.0)) - 1.0)) * smoothstep(0.62, 0.72, fnoise(a * vec2f(9.0, 40.0) + 5.0)), smoothstep(0.90, 0.985, 1.0 - abs(2.0 * fnoise(b * vec2f(11.0, 260.0)) - 1.0)) * smoothstep(0.66, 0.76, fnoise(b * vec2f(8.0, 33.0) + 9.0)));
  }
  w.h = -0.00055 * w.bare + 0.00022 * w.dirt * (w.fine - 0.3) + 0.00010 * n2 * (w.fine - 0.5);
  if (k == 6u && n1 > 0.0) {   // plaster: the trowel's sweeps, sand in the lime, a hair crack here and there
    let c = faces(q * vec3f(4.1, 2.7, 4.1) + 0.30 * w.mid + 0.05 * w.fine); w.scuff = n2 * (1.0 - smoothstep(0.004, 0.022, c.x)) * smoothstep(0.62, 0.74, w.big + 0.3 * (w.mid - 0.5));
    w.h += n1 * (0.0011 * (w.mid - 0.5) + 0.00016 * (w.fine - 0.5) + 0.00005 * (w.grit - 0.5)) - 0.0005 * w.scuff;
  }
  if (n2 > 0.0 && (k == 1u || k == 18u || k == 19u)) {   // wood: its soft grain worn lower than its hard
    let g = select(select(vec2f(q.z, q.y + q.x), vec2f(q.x, q.y + q.z), k == 18u), vec2f(q.y, q.x + q.z), k == 1u); w.h += n2 * 0.00034 * (fnoise(vec2f(g.x * 6.0, g.y * 92.0)) - 0.5);
  }
  return w;
}
// Decals: what runs down from a fastening. rust (or, length under 0, verdigris) from an iron plate or a brass one on a wall or a door
const WEEPS = array<vec4f, ${WEEPS.length}>(${WEEPS.map((w) => `vec4f(${w.map(f).join(', ')})`).join(', ')});
const BOAT_EYES = array<vec2f, 4>(vec2f(-0.3800, 0.2004), vec2f(-0.1400, 0.1763), vec2f(0.1000, 0.1778), vec2f(0.3300, 0.2025));   // the rope's eyes along the boat (buildings.py: boat)
fn streak(across: f32, down: f32, long: f32, seed: f32) -> f32 {
  if (down < -0.004 || down > long) { return 0.0; }
  let t = down / long; let a = across + 0.010 * t * (vnoise(vec2f(down * 38.0, seed)) - 0.5); let two = 0.020 * (hash21(vec2f(seed, 2.0)) - 0.5);
  let thread = max(exp(-a * a / (0.000020 + 0.00006 * t)), 0.7 * step(t, 0.7) * exp(-(a - two) * (a - two) / 0.000016)) + 0.35 * exp(-a * a / 0.00035);
  return clamp(thread, 0.0, 1.0) * smoothstep(-0.004, 0.004, down) * pow(1.0 - t, 1.3) * (0.55 + 0.75 * vnoise(vec2f(a * 260.0 + seed, down * 21.0)));
}
fn weeps(p: vec3f, n: vec3f) -> vec2f {
  var got = vec2f(0.0);
  for (var k = 0; k < ${WEEPS.length}; k++) {
    let w = WEEPS[k]; let d = p - w.xyz; if (dot(d, d) > 0.09) { continue; }
    let s = streak(dot(d.xz, normalize(vec2f(-n.z, n.x) + vec2f(1e-4, 0.0))), -d.y, abs(w.w), f32(k) * 3.7) * step(abs(dot(d, n)), 0.05); got = max(got, select(vec2f(0.0, s), vec2f(s, 0.0), w.w > 0.0));
  }
  return got;
}
override KIND: u32 = 99;   // the one kind these shaders are for (props.js OWN); 99: any
fn shadeProp(i: PrOut) -> FOut {
  let v = normalize(V.eye.xyz - i.wp);
  // how the surface turns from this pixel to the next: a bevel narrower than a pixel is as rough as it turns, so that its glint does not flicker; and how sharp an edge it is (1 / its radius)
  let nx = dpdx(i.n); let ny = dpdy(i.n); let wx = dpdx(i.wp); let wy = dpdy(i.wp); let step2 = dot(wx, wx) + dot(wy, wy);
  let turns = min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.18); let sharp = (dot(nx, wx) + dot(ny, wy)) / max(step2, 1e-10);
  let k = select(u32(i.kind + 0.5), KIND, KIND < 99u); let gift = i.defl < -1.5; let bottle = gift && i.defl > -2.5;   // one of the two adrift (props.js giftParts)
  let veinStep = vec2f(dpdx(i.shut), dpdy(i.shut)) * 32.0;
  var n = normalize(i.n); let back = dot(n, v) < 0.0;
  if (back) { n = -n; }
  let smooth_n = n;
  let hard = k == 1u || k == 2u || k == 4u || k == 6u || (k >= 17u && k <= 19u) || k == 23u;
  let scale = length(U.M[0].xyz); let px = sqrt(step2 * 0.5) / scale; let up = (U.Minv * vec4f(n, 0.0)).y * scale; var W: Worn;
  let rim = smoothstep(select(45.0, 18.0, k == 23u), select(150.0, 85.0, k == 23u), sharp * scale) * (1.0 - smoothstep(0.0025, 0.0060, px));   // an arris, as sharp as a finger's width or less
  if (hard) {
    W = weather(i, k, up, rim, px); if (INDOORS) { enterRoom(i.lp, (U.Minv * vec4f(n, 0.0)).xyz); }   // (the light asks it again below, too late for this)
    if (INDOORS && ROOM.w > 0.5) { W.sun *= 0.25; W.run *= 0.35; W.dirt *= 0.35; W.scuff *= 0.35; W.h = 0.5 * (W.h + 0.00055 * W.bare); W.deep = 0.0;   // kept in the dry, and wiped
      // hands have polished its wood along the arrises, more here and less there; paint is off only in small crumbs where it is dark, never off what is pale or small
      let held = rim * smoothstep(0.34, 0.68, W.big + 0.4 * (W.mid - 0.5)); let tone = dot(i.col, vec3f(0.3, 0.6, 0.1)); let dark = (1.0 - smoothstep(0.30, 0.46, tone)) * smoothstep(0.035, 0.07, tone);   // (nor off black rubber)
      W.bare = select(held * dark * smoothstep(0.55, 0.63, 0.45 * W.fine + 0.40 * W.grit + 0.15 * W.mid + 0.10 * (held - 1.0)), held * (0.30 + 0.45 * W.fine), k == 1u || k == 18u || k == 19u || k == 2u || k == 17u);
    }
  }
  let face = normalize(cross(dpdx(i.mp), dpdy(i.mp)) + vec3f(0.0, 1e-20, 0.0));   // the way its face looks, on the thing itself
  let hx = dpdx(W.h) * scale; let hy = dpdy(W.h) * scale;   // its relief, by how it rises to the next pixel over
  if (hard) { let r1 = cross(wy, n); let r2 = cross(n, wx); let det = dot(wx, r1); n = normalize(n * max(abs(det), 1e-12) - sign(det) * clamp((hx * r1 + hy * r2) / max(abs(det), 1e-12), vec3f(-0.6), vec3f(0.6)) * abs(det)); }
  var sun = shadowAt(i.wp, smooth_n);
  let odd = 1.0 - 2.0 * floor(fract(i.pos.xy * 0.5) * 2.0); sun = clamp(sun + 0.5 * (odd.x * dpdxFine(sun) + odd.y * dpdyFine(sun)), 0.0, 1.0);   // the mean of the four pixels of a quad, each of which has turned the sun's disc its own way: a quarter of the grain
  var alb = i.col;
  let wave = inWave(i.lp); let sideways = 1.0 - abs(normalize((U.Minv * vec4f(n, 0.0)).xyz).y);
  var rough = 0.5;
  var f0 = 0.04;
  var wrap = 0.15;
  if (k == 14u) {
    let route=flumeFrame(i.mp.xz);let uv=route.uv;let t=U.eye.w;
    let h=rideHeight(uv,t);let e=.002;
    let slope=vec2f(rideHeight(uv+vec2f(e,0.0),t)-h,rideHeight(uv+vec2f(0.0,e),t)-h)/e;
    let tangent=route.tangent;let side=vec2f(tangent.y,-tangent.x);
    let gradient=tangent*slope.x+side*slope.y;
    n=nWorld(normalize(vec3f(-gradient.x,1.0,-gradient.y)));
    let F=fresnelExact(max(dot(n,v),1e-3),1.333);   // the pools' optics (POOL_WATER_WGSL, after minamo)
    // The shallow ivory bed is visible through the sheet. Distortion is analytic here:
    // this opaque MRT pass cannot read the resolved scene used by the later pool-water pass.
    let adv=vec2f(uv.x-t*.34,uv.y);
    let cells=fnoise(adv*vec2f(28.0,52.0)+slope*.7);
    let caust=pow(1.0-abs(cells-.51)*2.0,9.0);
    let sheet=exp(-U.sigma.rgb*0.06/max(dot(n,v),0.2));   // a few centimetres of the pools' water over the tiled channel
    let bed=vec3f(.22,.62,.64)*sheet*(1.0+1.1*caust);
    var col=lit(bed,n,v,.28,.02,sun,.15);
    var rf=reflect(-v,n);rf.y=abs(rf.y);
    col=mix(col,env(rf),F);
    col+=sunC()*min(12.0,specGGX(n,v,U.sun.xyz,.065))*fresnelExact(max(dot(normalize(v+U.sun.xyz),v),1e-3),1.333)*sun;
    let edge=smoothstep(.064,.094,abs(uv.y));
    let foam=smoothstep(.74,.90,cells)*(.05+.40*edge);
    col=mix(col,vec3f(.88,.96,.96)*(ambient(n)+sunC()*.6),foam);
    // over the rim it falls into the round pool: drawn out in threads, whiter as it goes
    let fall=smoothstep(${f(P.SLIDE[P.SLIDE.length-2][0]+0.03)},${f(P.SLIDE[P.SLIDE.length-1][0])},i.mp.x);
    let thread=.55*fnoise(vec2f(uv.y*260.0,uv.x*9.0-t*3.4))+.45*fnoise(vec2f(uv.y*110.0+7.0,uv.x*5.0-t*2.6));
    let white=fall*smoothstep(.62-.42*fall,.80-.25*fall,thread);
    col=mix(col,vec3f(.90,.97,.98)*(ambient(n)+sunC()*.5*max(sun,.35)),white*.9);
    col+=poolLight(i.lp,vec3f(0.0,1.0,0.0))*.35;
    var out=opaque(col,i.wp);out.c.a=max(.50+F*.5+foam*.4,white*.92)*(1.0-.35*fall*(1.0-white));return out;
  }
  if (k == 0u) {   // vinyl: glossy, a sheen round its edge; crumpled as it goes flat
    if (i.defl > 0.0) {
      let q = i.mp * 26.0;
      let e = 0.05;
      let w0 = fnoise(q.xz + q.y);
      n = normalize(n + i.defl * 0.9 * vec3f(fnoise(q.xz + vec2f(e, 0.0) + q.y) - w0, 0.0, fnoise(q.xz + vec2f(0.0, e) + q.y) - w0) / e * 0.08);
    }
    rough = 0.2 + 0.1 * max(i.defl, 0.0); f0 = 0.05; alb += vec3f(0.12) * pow(1.0 - max(dot(n, v), 0.0), 3.0);
  }
  else if (k == 1u) { let g = i.mp.x + i.mp.z; alb *= (0.84 + 0.22 * fnoise(vec2f(g * 85.0, i.mp.y * 7.0))) * (1.0 - 0.22 * pow(fnoise(vec2f(g * 170.0 + 9.0, i.mp.y * 3.0)), 3.0)); rough = 0.6;
    if (distance(i.mp, i.lp) < 0.002) { let foot = tideMark(i.lp) * step(isleSd(i.lp.xz), 1.6); alb = mix(mix(alb * mix(1.0, 0.45, foot.x), WEED_LIT * 0.9, foot.y), mix(alb * vec3f(0.62, 0.66, 0.42), WEED_LIT * 0.7, 0.35 + 0.5 * fnoise3(i.lp * vec3f(11.0, 6.0, 11.0))) * (1.0 + 1.5 * smoothstep(0.0, 0.5, SEA - i.lp.y)), foot.z);   // (deeper down the lit sand all round shows it, not the sky)
      rough = mix(0.6, 0.35, foot.x); }   // the jetty's posts, in the sea (made in the block's own coordinates)   // (not on an island adrift, which has no tide)
  }   // wood, its grain upright
  else if (k == 18u || k == 19u) {   // the resort's wood: its grain along the piece (x or z), a warm varnish over it
    let q = select(vec3f(i.mp.z, i.mp.y, i.mp.x), i.mp, k == 18u);
    alb *= 0.84 + 0.22 * fnoise(vec2f(q.x * 7.0, (q.y + q.z) * 85.0)) + 0.08 * fnoise(vec2f(q.x * 22.0, (q.y - q.z) * 210.0)); rough = 0.58;
    alb *= 1.0 - 0.26 * pow(fnoise(vec2f(q.x * 2.6 + 5.0, (q.y + q.z) * 150.0)), 3.0);
  }
  else if (k == 2u) { rough = 0.25; f0 = 0.6; alb *= 0.92 + 0.14 * fnoise(vec2f(i.mp.y * 420.0, (i.mp.x + i.mp.z) * 9.0)); }
  else if (k == 3u || k == 7u) {   // cloth: woven, or, where it lies about as a towel does, a thick looped pile
    rough = 0.9; wrap = 0.35; let near = 1.0 - smoothstep(1.2, 5.0, distance(i.wp, V.eye.xyz));
    if (near > 0.0) {
      let nl = abs((U.Minv * vec4f(smooth_n, 0.0)).xyz); let uv = select(select(i.mp.xy, i.mp.zy, nl.x > nl.z), i.mp.xz, nl.y > 0.6);
      if (i.mp.y < 0.05) { let a = fnoise(uv * 210.0); let b = fnoise(uv * 210.0 + 31.0); let deep = 0.6 * fnoise(uv * 230.0 + 7.0) + 0.4 * fnoise(uv * 14.0); alb *= 1.0 + near * (0.30 * deep - 0.15); n = normalize(n + near * 0.34 * nWorld(vec3f(a - 0.5, 0.0, b - 0.5))); }
      else { let w = sin(uv * 900.0 * vec2f(1.0, 1.0)); alb *= 1.0 + near * near * 0.05 * w.x * w.y + near * 0.05 * (fnoise(uv * vec2f(9.0, 240.0)) + fnoise(uv * vec2f(240.0, 9.0)) - 1.0); }
    }
  }
  else if (k == 4u) { rough = 0.4; }
  else if (k == 5u) {   // a leaf: a soft sheen above; beneath it dull, a little darker and cooler (sheet 25); one tree's yellower and the next one's deeper; a dry one gone to straw
    let dry = smoothstep(1.05, 1.55, i.col.r / max(i.col.g, 0.01)); let under = max(select(0.0, 1.0, back), 0.85 * smoothstep(0.08, -0.35, up));
    let tree = mix(vec3f(0.82, 0.93, 1.05), vec3f(1.25, 1.05, 0.81), smoothstep(0.25, 0.75, fnoise(i.lp.xz * 0.75 + 11.0)));
    alb *= (0.91 + 0.18 * fnoise(i.lp.xz * 9.0 + i.lp.y * 7.0)) * mix(tree, vec3f(1.0), 0.55 * dry);
    let q = i.shut * 32.0; let a = length(veinStep);
    if (q > 0.5 && a < 0.5) {   // its side veins (kit.py, vein): pleats, each with a thin pale line in its fold, and finer ones between
      let det = dot(cross(wx, wy), smooth_n); let g = (veinStep.x * cross(wy, smooth_n) + veinStep.y * cross(smooth_n, wx)) * sign(det);
      let near = 1.0 - smoothstep(0.16, 0.45, a); let fine = 1.0 - smoothstep(0.04, 0.11, a); let line = smoothstep(0.80 - a, 0.97, abs(2.0 * fract(q) - 1.0));
      n = normalize(n - g / max(length(g), 1e-9) * (0.17 * near * sin(q * 6.2832) + 0.05 * fine * sin(q * 31.416)));
      alb *= 1.0 + near * (0.16 * line - 0.05) + 0.035 * fine * cos(q * 31.416);
    }
    alb *= mix(vec3f(1.0), vec3f(0.74, 0.86, 1.02), under * (1.0 - dry));
    rough = mix(0.47 + 0.33 * dry, 0.82, under); f0 = mix(0.036, 0.018, max(dry, under)); wrap = mix(0.42, 0.24, dry);
  }
  else if (k == 6u) {   // plaster: trowelled, mottled a little, weathered darker toward its foot
    let q = vec2f(i.lp.x + i.lp.z, i.lp.y);
    alb *= (0.93 + 0.07 * fnoise(q * 9.0) + 0.04 * fnoise(q * 37.0 + 3.0) - 0.035 * smoothstep(0.55, 0.8, fnoise(q * 2.2 + 7.0))) * (0.9 + 0.1 * smoothstep(0.0, 0.35, i.lp.y - TER));
    alb *= vec3f(0.985, 0.915, 0.83); rough = 0.85; wrap = 0.25;   // the warm lime wash of the finished picture
  }
  else if (k == 8u) {   // stone: sea-worn, mottled, bleached on top, dark and weedy where the sea wets it
    let big = fnoise3(i.lp * 4.1); let mid = fnoise3(i.lp * 17.0 + 5.0); let near = 1.0 - smoothstep(2.0, 7.0, distance(i.wp, V.eye.xyz));
    var grit = 0.5; if (near > 0.0) { grit = mix(0.5, 0.55 * fnoise3(i.lp * 78.0) + 0.45 * fnoise3(i.lp.zxy * 171.0), near); }
    alb *= (0.84 + 0.20 * big + 0.12 * mid + 0.16 * grit) * (0.94 + 0.10 * smoothstep(0.1, 0.9, n.y));
    if (near > 0.0) {   // near to, granite: pale and dark grains, and rosettes of lichen
      let seed = fnoise3(i.lp.yzx * 210.0); let rose = 0.62 * fnoise3(i.lp * 21.0 + 40.0) + 0.38 * fnoise3(i.lp * 88.0);
      alb *= 1.0 + near * (0.34 * (grit - 0.5) + 0.12 * smoothstep(0.62, 0.74, seed) - 0.24 * smoothstep(0.36, 0.24, seed));
      alb = mix(alb, vec3f(0.60, 0.59, 0.50) * (0.7 + 0.6 * grit), 0.5 * near * smoothstep(0.66, 0.72, rose) * smoothstep(0.0, 0.5, n.y));
    }
    alb *= mix(vec3f(0.93, 0.95, 1.0), vec3f(1.03, 0.98, 0.93), smoothstep(0.3, 0.7, fnoise3(i.lp * 2.3 + 20.0)));
    // small faces over the big ones (sheet 64), half of them flush with it and half leaning their own way; here and there the edge between two worn pale, or cracked dark; ochre drifting into a violet grey; pits
    let bend = sin(i.mp.yzx * 11.0 + 1.7 * sin(i.mp.zxy * 17.0));
    let hill = step(distance(i.mp, i.lp), 0.01);   // (the hill's own stones, modelled at their size: broader faces)
    let cell = faces(i.mp * vec3f(5.6, 7.4, 5.6) * mix(1.0, 0.36, hill) + 0.16 * bend); let stands = smoothstep(0.42, 0.62, cell.y); let some = fnoise3(i.mp * 7.0 + 30.0);
    let seam = (1.0 - smoothstep(0.0, 0.16, cell.x)) * smoothstep(0.35, 0.75, some); let crack = (1.0 - smoothstep(0.0, 0.035, cell.x)) * smoothstep(0.42, 0.25, some);
    alb *= mix(vec3f(1.07, 1.0, 0.87), vec3f(0.90, 0.93, 1.02), smoothstep(0.30, 0.70, 0.85 * fnoise3(i.mp * 3.4 + 50.0) + 0.15 * cell.y)) * (1.0 + (0.12 * cell.z - 0.06) * stands);
    alb = mix(mix(alb, alb * 1.14 + 0.02, 0.6 * seam), alb * vec3f(0.62, 0.57, 0.55), 0.35 * crack);
    let big3 = n;
    n = normalize(n + (vec3f(cell.w, cell.z, fract(cell.w * 7.3 + cell.z)) - 0.5) * 0.86 * stands * smoothstep(0.0, 0.14, cell.x));
    if (near > 0.0) { alb *= 1.0 - 0.35 * near * smoothstep(0.82, 0.92, fnoise3(i.mp * 41.0 + 3.0)); n = normalize(n + 0.12 * near * (vec3f(fnoise(i.lp.xy * 41.0 + i.lp.z * 9.0), fnoise(i.lp.yz * 41.0 + 7.0), fnoise(i.lp.zx * 41.0 + 17.0)) - 0.5) + 0.26 * near * (vec3f(fnoise3(i.lp * 96.0), fnoise3(i.lp.yzx * 96.0 + 20.0), fnoise3(i.lp.zxy * 96.0 + 40.0)) - 0.5)); }
    let tuft = smoothstep(0.03, 0.30, 1.0 - alb.r / max(alb.g, 0.001));   // the green painted on the stone, broken into ragged moss
    if (tuft > 0.0) {
      let bare = vec3f(dot(alb, vec3f(0.3, 0.6, 0.1))) * vec3f(1.10, 1.0, 0.93);
      alb = mix(bare, alb * (0.72 + 0.5 * fnoise3(i.lp * 95.0)), smoothstep(0.46, 0.56, tuft + 0.55 * (fnoise3(i.lp * 19.0) - 0.5) + 0.35 * (fnoise3(i.lp * 71.0) - 0.5)));
    }
    let moss = smoothstep(0.84, 0.89, big3.y + 0.30 * (fnoise(i.lp.xz * 2.6 + 3.0) - 0.5) + 0.16 * (fnoise(i.lp.xz * 13.0) - 0.5) + 0.07 * (fnoise(i.lp.xz * 60.0) - 0.5)) * smoothstep(1.35, 1.65, i.lp.y) * step(min(i.lp.x, i.lp.z), -5.0);   // over the shoulders of the hill behind the walls
    alb = mix(alb, mix(vec3f(0.075, 0.20, 0.025), vec3f(0.27, 0.42, 0.05), fnoise(i.lp.xz * 15.0 + i.lp.y * 9.0)) * (0.55 + 0.45 * smoothstep(0.3, 1.0, moss) + 1.4 * (grit - 0.5)), 0.94 * moss);   // a cushion: darker at its rim, tufted
    n = normalize(n + (0.10 + 0.5 * moss) * (vec3f(fnoise(i.lp.yz * 21.0), fnoise(i.lp.xz * 21.0 + 5.0), fnoise(i.lp.xy * 21.0 + 9.0)) - 0.5) + 0.10 * (vec3f(fnoise(i.lp.yz * 6.0), fnoise(i.lp.xz * 6.0 + 5.0), fnoise(i.lp.xy * 6.0 + 9.0)) - 0.5));
    let foot = tideMark(i.lp) * step(isleSd(i.lp.xz), 1.6); let tuft2 = 0.6 * fnoise3(i.lp * vec3f(34.0, 13.0, 34.0)) + 0.4 * fnoise3(i.lp * vec3f(97.0, 31.0, 97.0)); alb = mix(alb * mix(1.0, 0.52, foot.x), WEED_LIT * mix(vec3f(0.62, 0.60, 0.70), vec3f(1.25, 1.20, 0.90), tuft2) * (0.35 + 0.9 * grit + 0.35 * tuft2), foot.y * (0.62 + 0.38 * smoothstep(0.30, 0.55, tuft2)));   // (combed downward, thicker here and the stone through it there)
    alb = mix(alb, WEED_DEEP, foot.z);
    rough = mix(0.82, 0.55, foot.x);   // no glossier: the sea's blue would ring its edges
  }
  else if (k == 9u) { rough = 0.12; f0 = 0.04; }   // a lamp's glass (lit by night below)
  else if (k == 10u) {   // still water (a rock pool): clear, pebbles and the sun's net on its floor, the air's breath over it
    let at = i.lp.xz; let time = U.eye.w; let e = 0.01; let h = fnoise(at * 26.0 + time * 0.5);
    n = normalize(n + 0.05 * vec3f(fnoise((at + vec2f(e, 0.0)) * 26.0 + time * 0.5) - h, 0.0, fnoise((at + vec2f(0.0, e)) * 26.0 + time * 0.5) - h) / (e * 26.0));
    let stones = smoothstep(0.56, 0.64, fnoise(at * 34.0 + 0.4 * h)); alb *= 0.62 * mix(1.0, 0.62 + 0.3 * fnoise(at * 11.0), stones) * (0.80 + 1.5 * causticNet(at * 1.1 + 0.03 * h, time * 0.6) * sun);
    rough = 0.05; f0 = 0.03;
  }
  else if (bottle && k == 11u) {   // the gem, so much larger than on the shelf: cut, a table and two rings of facets, some lit and some deep
    let r = length(i.mp.xz) / 0.011; let ring = step(0.42, r) + step(0.75, r); let facet = floor(atan2(i.mp.z, i.mp.x) / (2.0 * PI) * select(8.0, 16.0, ring > 1.5) + 0.5 * ring);
    alb *= select(0.30 + 1.25 * hash21(vec2f(facet, ring) + 5.3), 1.25, ring < 0.5); rough = 0.12; f0 = 0.08;
  }
  else if (k == 11u) { rough = 0.3; f0 = 0.05; wrap = 0.4; }   // a mural's glazed paint: soft, the light wrapping round its raised shapes
  else if (k == 12u) {   // falling water (the spa's brim and its waterfall): glassy, streaks running down it
    let st = fnoise(vec2f(i.mp.x * 46.0 + i.mp.z * 46.0, i.mp.y * 9.0 + U.eye.w * 3.2));
    alb *= 0.82 + 0.4 * smoothstep(0.45, 0.85, st); rough = 0.06; f0 = 0.04; wrap = 0.5;
  }
  else if (k == 13u) { rough = 0.05; f0 = 0.06; alb = select(alb, vec3f(0.74, 0.79, 0.89), !bottle && abs(length(alb.yz * 2.0 - 1.0) - 0.5) < 0.05) * vec3f(0.50, 0.66, 0.70); }
  else if (k == 16u) { rough=.25; }
  else if (k == 21u) { rough = 0.2; }
  else if (k == 22u) {   // water with air driven through it, or fruit going round: strings of bubbles rising by the glass, a head of froth on top
    let h = U.pal[${PAL.HOUSE}]; let jug = i.col.r + i.col.g + i.col.b > 0.0 && distance(i.lp, HOUSE_AT + JUG) < 0.12; let go = select(h.y, h.z, jug); let a = atan2(i.mp.z, i.mp.x); let T = U.eye.w;
    let swirl = select(vec2f(a * 2.5, i.mp.y * 5.0 - T * (0.3 + 2.4 * go)), vec2f(a * 1.6 - T * 9.0 * go + i.mp.y * 2.0, i.mp.y * 3.0), jug);
    let big = vnoise(swirl * vec2f(1.6, 1.0)); let fine = vnoise(swirl * vec2f(3.7, 2.6) + 11.0); let air = smoothstep(0.72 - 0.42 * min(go, 1.0), 0.86 - 0.30 * min(go, 1.0), 0.55 * big + 0.45 * fine);
    let head = smoothstep(0.86, 0.97, i.mp.y + 0.05 * (big - 0.5)) * min(1.0, 0.25 + go);
    alb = mix(mix(alb * (0.72 + 0.4 * big), vec3f(0.93, 0.97, 0.98), select(0.85, 0.20, jug) * air), mix(alb, vec3f(0.96), 0.7), 0.85 * head); rough = 0.12; f0 = 0.04; wrap = 0.6;
  }
  else if (k == 17u) { rough = 0.17; f0 = 0.5; }   // polished brass
  else if (k == 23u) { rough = 0.52; f0 = 0.05; }   // cast iron under dark bronze paint
  else if (k == 24u) {   // a palm's trunk, sheaths and rope: dry, its fibres up the grain (on the dark sheaths crossed, like sacking), with fine cracks and leaf scars; greyer where the sun has bleached it, darker at its damp foot
    let p3 = i.mp + fract(i.own * vec3f(0.618, 0.382, 0.237)) * 7.0; let luma = dot(alb, vec3f(0.3, 0.6, 0.1)); let cloth = 1.0 - smoothstep(0.06, 0.14, luma);
    let n1 = 1.0 - smoothstep(0.0025, 0.0070, px); let n2 = 1.0 - smoothstep(0.0009, 0.0032, px); let broad = fnoise3(p3 * vec3f(5.5, 4.0, 5.5));
    alb = mix(alb, vec3f(luma) * vec3f(1.10, 1.04, 0.96) + 0.008, 0.10 * smoothstep(0.32, 0.76, broad) * smoothstep(0.14, 0.60, i.mp.y) * (1.0 - cloth));
    let damp = 1.0 - smoothstep(0.00, 0.11, i.mp.y + 0.04 * (broad - 0.5)); alb *= 1.0 - 0.08 * damp;
    var crack = 0.0; var fibre = 0.5; var scar = 0.5;
    if (n1 > 0.0) {
      scar = fnoise3(p3 * vec3f(16.0, 62.0, 16.0));
      let c1 = 1.0 - abs(2.0 * fnoise3(p3 * vec3f(42.0, 5.2, 42.0)) - 1.0); let c2 = 1.0 - abs(2.0 * fnoise3(p3 * vec3f(68.0, 8.5, 68.0) + vec3f(9.0, 0.0, 9.0)) - 1.0);
      crack = n1 * max(pow(c1, 6.0), 0.7 * pow(c2, 7.0)) * smoothstep(0.32, 0.68, broad + 0.25 * (scar - 0.5));
    }
    if (n2 > 0.0) { let along = fnoise3(p3 * vec3f(84.0, 14.0, 84.0)); fibre = mix(0.5, mix(along, 0.5 * (along + fnoise3(vec3f((p3.x + p3.y) * 76.0, (p3.z - p3.y) * 76.0, p3.y * 28.0))), cloth), n2); }
    alb *= (0.93 + 0.14 * broad) * (1.0 - 0.15 * crack) * (1.0 + (0.14 * (fibre - 0.5) + 0.06 * (scar - 0.5)) * n1);
    rough = clamp(0.80 + 0.08 * (0.5 - broad) + 0.05 * crack + 0.08 * cloth + 0.04 * damp, 0.72, 0.94); f0 = 0.020; wrap = 0.24;
    let about = normalize(cross(normalize(nWorld(vec3f(0.0, 1.0, 0.0))), n) + vec3f(1e-4, 0.0, 0.0));
    n = normalize(n + about * ((0.18 * (fibre - 0.5) - 0.14 * crack) * n2) + normalize(cross(n, about)) * (0.10 * (scar - 0.5) * n1));
  }
  else if (k == 20u) {   // the pools' small glazed tiles: square on the floor and the walls, in rings round the round pool's drain
    TILE_FP = distance(i.wp, V.eye.xyz) * 0.0009 / max(abs(dot(v, n)), 0.15);
    let nl = abs((U.Minv * vec4f(n, 0.0)).xyz); let rel = i.lp.xz - ROUND.xy; let rr = length(rel);
    var uv = select(select(i.lp.xy, i.lp.zy, nl.x > nl.z), i.lp.xz, nl.y > 0.6 * length(nl));
    if (rr < 1.0) { uv = vec2f(atan2(rel.y, rel.x) / (2.0 * PI) * select(select(96.0, 48.0, rr < 0.52), 24.0, rr < 0.26) * 0.058, rr + i.lp.y * 0.9); }
    let id = floor(uv / 0.058); let glaze = mix(vec3f(0.90, 0.97, 1.0), vec3f(1.08, 1.03, 0.98), hash21(id + 3.7)) * (0.94 + 0.10 * vnoise(uv * 5.0));
    alb = tiles(uv, 0.058, alb * mix(glaze, vec3f(1.0), smoothstep(0.12, 0.5, TILE_FP / 0.058)), vec3f(0.80, 0.93, 0.90), 0.055);
    let deep = water(i.lp.xz).x - i.lp.y; sun *= smoothstep(0.0, 0.22, dot(n, U.sun.xyz));   // a riser turned from the sun is wholly in shade (the map's texels would show on it)
    alb *= 1.0 + 1.5 * causticNet(i.lp.xz * 0.62 + i.lp.y * 0.4, U.eye.w * 0.8) * sun * exp(-max(deep, 0.0) * 0.9) * step(0.0, deep);
    rough = 0.16; f0 = 0.05;
  }
  if (k == 18u || k == 19u) { alb *= vec3f(0.96, 0.89, 0.86); }   // oiled teak, redder than it was modelled
  if (k == 20u) { alb *= vec3f(0.5, 0.92, 0.97); }
  let ws = water(i.lp.xz);
  let under = ws.x - i.lp.y;
  let bathed = ws.x > ws.w + 0.012;
  if (bathed && under > -0.034) {   // wet, and a little above the water too, where it has splashed
    let soaked = smoothstep(-0.034, -0.010, under - 0.014 * (W.mid - 0.5)); alb *= 1.0 - 0.18 * soaked; rough = mix(rough, min(rough, 0.2), soaked);
    if (under > 0.0) { sun *= mix(1.0, caustic(i.lp.xz) * 1.1, 0.9 * netK() * exp(-under * 1.3)); }
  }
  if (!bathed && i.lp.y < SEA + 0.01) {   // in the sea the sun comes bent and weaker the lower it stands: a post's foot must not shine at dusk as its head does
    let into = max(dot(n, -U.refr.xyz), 0.0) * U.sun.y / max(-U.refr.y, 0.3) * (1.0 - pow(1.0 - clamp(U.sun.y, 0.0, 1.0), 5.0));
    sun *= mix(1.0, min(into / max(dot(n, U.sun.xyz), 0.05), 1.0), smoothstep(SEA + 0.01, SEA - 0.03, i.lp.y));
  }
  if (k == 11u) {   // the mural's arrises, worn pale in patches
    let worn = smoothstep(70.0, 260.0, sharp) * (1.0 - smoothstep(1e-5, 6e-5, step2)) * smoothstep(0.30, 0.62, fnoise3(i.lp * 23.0));
    alb = mix(alb, mix(alb, vec3f(dot(alb, vec3f(0.35, 0.5, 0.15))), 0.25) * 1.45 + 0.03, 0.55 * worn); rough = mix(rough, 0.8, 0.5 * worn);
  }
  if (k == 4u && i.lp.y < SEA + 0.05 && distance(i.lp.xz, U.pal[${PAL.AFLOAT}].xy) < 0.75) {   // the boat's paint: a line of scum where the water stands (props.js: BOAT_DRAFT), weed below it
    let up = i.mp.y - 0.057 + 0.014 * (W.mid - 0.5) + 0.010 * (W.fine - 0.5);
    alb = mix(alb, mix(vec3f(0.215, 0.205, 0.075), WEED_DEEP, smoothstep(0.004, -0.03, up)), (0.62 + 0.4 * W.fine) * (1.0 - smoothstep(0.010, 0.017, up)));
  }
  let grey = dot(alb, vec3f(0.3, 0.6, 0.1)); let soil = vec3f(0.105, 0.080, 0.055); var ran = vec2f(0.0);
  if ((k == 6u || k == 4u) && px < 0.006) {
    ran = weeps(i.lp, normalize((U.Minv * vec4f(smooth_n, 0.0)).xyz));
    if (k == 4u && distance(i.lp.xz, U.pal[${PAL.AFLOAT}].xy) < 0.75 && i.lp.y < SEA + 0.4) { for (var e = 0; e < 4; e++) { let eye = BOAT_EYES[e]; ran.y = max(ran.y, 0.9 * streak(i.mp.x - eye.x, eye.y - 0.010 - i.mp.y, 0.105, f32(e) + sign(i.mp.z) * 9.0) * step(0.05, abs(i.mp.z))); } }
  }
  if (k == 4u) {   // paint and moulded plastic: chalky where the sun has it, chipped to a pale undercoat (a pale paint to the brown under it)
    alb = mix(alb, mix(alb, vec3f(grey), 0.35) * 1.10 + 0.035, 0.55 * W.sun) * (1.0 + 0.10 * (W.mid - 0.5) + 0.07 * (W.fine - 0.5));
    alb = mix(alb, mix(soil, vec3f(0.36, 0.27, 0.17), smoothstep(0.3, 0.7, grey)), (0.40 - 0.12 * smoothstep(0.3, 0.7, grey)) * W.dirt * (0.5 + W.fine) + 0.12 * W.run); alb = mix(alb, alb * 1.25 + 0.05, 0.35 * W.scuff);
    alb = mix(alb, select(vec3f(0.40, 0.27, 0.15), vec3f(0.62, 0.55, 0.43), grey < 0.42) * (0.75 + 0.5 * W.fine), 0.85 * W.bare); alb = mix(alb, vec3f(0.27, 0.165, 0.085) * (0.6 + 0.8 * W.grit), 0.8 * W.deep * step(grey, 0.42));
    rough = clamp(rough + 0.16 * W.sun + 0.22 * W.dirt + 0.16 * (W.mid - 0.5) + 0.30 * W.bare + 0.06 * W.run, 0.2, 0.9);
  } else if (k == 23u) {   // the lamps: the paint rubbed to warm bronze along every arris, freckled with rust, pale where rain has dried
    let rust = smoothstep(0.64, 0.70, 0.32 * W.fine + 0.34 * W.mid + 0.40 * W.grit + 0.30 * W.dirt - 0.10 * (1.0 - W.big));
    alb *= 0.80 + 0.26 * W.big + 0.26 * (W.fine - 0.3); alb = mix(alb, vec3f(0.17, 0.165, 0.145), 0.30 * W.run + 0.25 * W.sun);
    alb = mix(alb, vec3f(0.130, 0.056, 0.028) * (0.6 + 0.8 * W.grit), 0.72 * rust); alb = mix(alb, soil * 0.8, 0.45 * W.dirt * (1.0 - rust));
    alb = mix(alb, vec3f(0.44, 0.245, 0.075) * (0.7 + 0.6 * W.fine), 0.72 * W.bare); f0 = mix(f0, 0.14, W.bare); rough = mix(rough + 0.2 * rust + 0.15 * W.run, 0.36, W.bare);
  } else if (k == 2u) {   // steel: water spots, a tea stain by its joints
    let tea = smoothstep(0.56, 0.80, 0.30 * W.fine + 0.30 * W.grit + 0.75 * W.dirt + 0.25 * W.run) * select(1.0, 0.0, INDOORS && ROOM.w > 0.5); alb *= 0.90 + 0.18 * W.mid; alb = mix(alb, vec3f(0.30, 0.145, 0.055) * (0.7 + 0.6 * W.fine), 0.62 * tea);
    alb = mix(alb, alb * 1.2 + 0.05, 0.4 * W.scuff + 0.25 * W.bare); f0 = mix(f0, 0.10, 0.7 * tea); rough = clamp(rough + 0.22 * (W.big - 0.4) + 0.16 * (W.fine - 0.5) + 0.35 * tea + 0.10 * W.run, 0.16, 0.8);
  } else if (k == 17u) {   // brass: gone brown in patches, green in its hollows, bright where hands keep it so
    let old = clamp(smoothstep(0.34, 0.66, W.big + 0.35 * (W.mid - 0.5)) * 0.75 + 0.6 * W.dirt, 0.0, 1.0) * (1.0 - 0.85 * W.bare); let green = smoothstep(0.42, 0.75, W.dirt * (0.55 + 0.9 * W.fine) + 0.25 * W.run);
    alb = mix(alb, alb * vec3f(0.60, 0.52, 0.40), 0.62 * old); alb = mix(alb, vec3f(0.17, 0.36, 0.29) * (0.7 + 0.6 * W.fine), 0.62 * green); alb = mix(alb, alb * 1.25 + 0.04, 0.35 * W.scuff + 0.35 * W.bare);
    f0 = mix(f0, 0.12, 0.8 * green); rough = clamp(rough + 0.15 * old + 0.40 * green + 0.10 * (W.fine - 0.5), 0.16, 0.8);
  } else if (k == 6u) {   // lime plaster and fired clay: rain down its face, grime under its ledges, a chipped arris, salt creeping up from the ground
    alb = mix(alb, alb * vec3f(0.60, 0.56, 0.50), 0.34 * W.run); alb = mix(alb, soil * 1.7, 0.36 * W.dirt * (0.5 + W.fine));
    alb = mix(alb, vec3f(grey) * vec3f(0.80, 0.66, 0.50) * (0.75 + 0.5 * W.fine), 0.62 * W.bare); alb *= (1.0 + 0.07 * (W.fine - 0.5)) * (1.0 - 0.34 * W.scuff);
    let clay = smoothstep(2.2, 3.4, i.col.r / max(i.col.b, 0.01));   // roof tiles and pots: fired unevenly, sooty in the laps, lichen on what faces the sky, salt bloomed out below
    if (clay > 0.0) {
      let crust = smoothstep(0.655, 0.70, 0.30 * W.mid + 0.46 * W.fine + 0.26 * W.grit + 0.14 * W.big) * smoothstep(0.15, 0.6, up);
      alb = mix(alb, alb * mix(vec3f(0.66, 0.60, 0.62), vec3f(1.10, 1.04, 0.98), smoothstep(0.30, 0.70, W.mid)), 0.55 * clay); alb = mix(alb, mix(alb, vec3f(grey) * vec3f(1.15, 1.0, 0.88), 0.5), 0.45 * clay);
      alb = mix(alb, soil * 0.8, 0.40 * clay * clamp(W.dirt * 1.4 + 0.5 * W.run, 0.0, 1.0)); alb = mix(alb, mix(vec3f(0.40, 0.40, 0.29), vec3f(0.47, 0.32, 0.10), smoothstep(0.52, 0.60, W.big)) * (0.65 + 0.7 * W.grit), 0.58 * clay * crust);
      alb = mix(alb, vec3f(0.62, 0.54, 0.46), 0.40 * clay * smoothstep(0.50, 0.72, W.fine * 0.5 + W.mid * 0.5 + 0.2 * (W.dirt - 0.5)) * (1.0 - smoothstep(0.0, 0.5, up)));
    }
  } else if (hard) {   // wood: silvered where the sun and salt have it, checked along its grain, its varnish gone from the arrises, dark in its joints
    let q = select(select(vec3f(i.mp.z, i.mp.y, i.mp.x), i.mp, k == 18u), i.mp.yxz, k == 1u); let cut = abs(select(select(face.z, face.x, k == 18u), face.y, k == 1u)); let end = smoothstep(0.75, 0.92, cut);   // sawn across
    let seen = 1.0 - smoothstep(0.0012, 0.0045, px);
    if (seen > 0.0) {   // its year rings, cut slantwise along a board into long figures, and round on its sawn end; the late wood dark and thin
      let pith = q.yz + vec2f(0.17, 0.09) + 0.05 * vec2f(fnoise(vec2f(q.x * 1.9, 3.0 + i.own)), fnoise(vec2f(q.x * 1.9 + 7.0, 11.0 + i.own))); let year = length(pith) * 88.0 + 0.9 * fnoise(vec2f(q.x * 5.0, dot(q.yz, vec2f(37.0, 29.0))));
      let ring = fract(year); let late = smoothstep(0.30, 0.86, ring) * (1.0 - smoothstep(0.90, 1.0, ring)); alb *= 1.0 + seen * mix(0.24, 0.36, end) * (0.36 - late) * (0.6 + 0.8 * hash21(vec2f(floor(year), 5.0)));
      let split = smoothstep(0.90, 0.985, 1.0 - abs(2.0 * fnoise(vec2f(q.x * 2.7 + 3.0, (q.y + q.z) * 62.0)) - 1.0)) * smoothstep(0.52, 0.66, fnoise(vec2f(q.x * 1.6 + 9.0, (q.y + q.z) * 17.0)) + 0.18 * W.sun);
      alb *= 1.0 - 0.62 * split * seen * (1.0 - end); rough += 0.10 * late * seen;
    }
    alb *= 1.0 - 0.30 * end; rough = mix(rough, 0.85, 0.8 * end);
    if (k == 19u && abs(i.lp.z - ${f(JETTY.z)}) < 0.46 && abs(i.lp.y - ${f(JETTY.y)}) < 0.006 && i.lp.x > ${f(DECK[0])} && i.lp.x < ${f(JETTY.x1)}) {   // the jetty's screws have bled black into the planks, along the grain; feet have worn a paler way down its middle
      let d = vec2f((fract((i.lp.x - ${f(DECK[0])}) / ${f(DECK[1])}) - 0.5) * ${f(DECK[1])}, (abs(i.lp.z - ${f(JETTY.z)}) - 0.395) * 0.42); let bled = smoothstep(0.030, 0.007, length(d) + 0.012 * (W.fine - 0.5)); alb *= 1.0 - 0.62 * bled * (0.6 + 0.6 * W.mid);
      let trod = smoothstep(0.26, 0.05, abs(i.lp.z - ${f(JETTY.z)}) + 0.12 * (W.big - 0.5)); alb = mix(alb, alb * 1.10 + 0.012, trod); rough -= 0.10 * trod;
    }
    alb = mix(alb, vec3f(grey) * vec3f(1.12, 1.04, 0.93) + 0.02, 0.42 * W.sun); alb = mix(alb, soil * 0.7, 0.50 * W.dirt * (0.6 + 0.8 * W.fine)); alb *= 1.0 - 0.10 * W.run;
    alb = mix(alb, mix(alb, vec3f(grey), 0.35) * 1.45 + 0.05, 0.62 * W.bare * smoothstep(0.05, 0.4, rim)); rough = clamp(rough + 0.22 * W.sun + 0.25 * W.dirt + 0.25 * W.bare, 0.3, 0.95);
  }
  if (ran.x + ran.y > 0.0) { alb = mix(alb, mix(vec3f(0.36, 0.13, 0.035), vec3f(0.19, 0.060, 0.018), ran.x), 0.72 * ran.x); alb = mix(alb, alb * vec3f(0.42, 0.66, 0.55) + vec3f(0.0, 0.028, 0.020), 0.80 * ran.y); rough = mix(rough, 0.85, 0.6 * max(ran.x, ran.y)); }
  rough = pow(rough * rough * rough * rough + turns, 0.25);
  var c = lit(alb, n, v, rough, f0, sun, wrap) + alb * lampLight(i.lp, n);
  // a clear coat has its own sharp highlight over the body's soft one: the varnish on wood, the skin of vinyl, moulded plastic, a glazed picture
  let coat = (select(0.0, 0.55, k == 18u || k == 19u) + select(0.0, 0.8, k == 0u) + select(0.0, 0.5, k == 4u) + select(0.0, 0.6, k == 11u) + select(0.0, 0.35, k == 23u)) * (1.0 - 0.9 * clamp(W.bare + W.dirt + 0.6 * W.sun, 0.0, 1.0));
  if (coat > 0.0 && wave.x < -0.03) {
    let cn = normalize(mix(smooth_n, n, 0.3)); let F = fres(max(dot(cn, v), 0.0), 0.04) * coat;
    c = c * (1.0 - F) + env(reflect(-v, cn)) * F * 0.55 + sunC() * min(specGGX(cn, v, U.sun.xyz, pow(0.00015 + turns + 0.004 * W.mid * W.mid, 0.25)), 24.0) * fres(max(dot(normalize(v + U.sun.xyz), v), 0.0), 0.04) * coat * sun * 0.8;
  }
  if (k == 3u || k == 7u) { let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0); c += mix(alb, vec3f(dot(alb, vec3f(0.3, 0.6, 0.1))), 0.3) * rim * 0.45 * (ambient(n) + sunC() * 0.4 * sun * max(dot(n, U.sun.xyz) * 0.6 + 0.4, 0.0)); }   // the fibres standing off cloth catch the light at its edge
  if (k == 2u || k == 17u) {   // drawn metal: its highlight pulled out across the way it was brushed
    let t = normalize(cross(n, nWorld(vec3f(0.0, 1.0, 0.0)) + vec3f(1e-3, 0.0, 2e-3))); let h = normalize(v + U.sun.xyz); let th = dot(t, h); let nh = max(dot(n, h), 0.0);
    c += sunC() * alb * sun * 0.9 * pow(nh, 18.0) * exp(-th * th * 0.9) * smoothstep(0.0, 0.2, dot(n, U.sun.xyz));
  }
  if (k == 5u) {   // the light that comes through it: yellower than what it gives back, most of it looking toward the sun
    let thin = 1.0 - 0.78 * smoothstep(1.05, 1.55, i.col.r / max(i.col.g, 0.01)); let toSun = max(-dot(n, U.sun.xyz), 0.0);
    c += alb * thin * (vec3f(1.22, 1.14, 0.30) * sunC() * sun * toSun * (0.55 + 0.40 * pow(max(-dot(v, U.sun.xyz), 0.0), 3.0)) + vec3f(0.95, 1.08, 0.55) * ambient(-n) * 0.14 * (1.0 - 0.6 * U.pal[${PAL.SKY}].w));
  }
  if (INDOORS && k == 17u && ROOM.w > 0.5) { alb = mix(alb, vec3f(0.46, 0.33, 0.16), 0.62) * (0.80 + 0.34 * fnoise(i.mp.xy * 26.0 + i.mp.z * 19.0)); }   // the pipes in the house: old brass, gone brown in places
  if (k == 17u) {   // brass: what it mirrors takes its colour, over a dim satin body; a bright rim where it turns away
    let shine = 1.0 - smoothstep(0.25, 0.75, rough); let tone = alb * vec3f(0.92, 0.86, 0.95); let r = reflect(-v, n); let ry = (U.Minv * vec4f(r, 0.0)).y * scale; let mirror = env(r) * mix(0.55, 1.45, smoothstep(-0.05, 0.40, ry)) * (1.0 - 0.62 * shine * exp(-pow((ry + 0.02) / 0.13, 2.0)));   // (the dark line of what stands along the horizon is what makes it look polished)
    let F = mix(vec3f(1.0), 1.0 / max(tone, vec3f(0.25)), 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0));
    c = lit(tone * mix(0.62, 0.40, shine), n, v, 1.0, 0.0, sun, 0.3) + alb * 0.9 * lampLight(i.lp, n) + tone * F * (mirror * (0.30 + 0.85 * shine) + sunC() * specGGX(n, v, U.sun.xyz, max(rough, 0.18)) * sun * 0.8);
  }
  if (k == 11u) { c += alb * 0.34 * (1.0 - 0.9 * U.pal[${PAL.SKY}].w); }   // painted colours keep their bloom in the wall's shade (as the Unity look-dev showed), less so by night
  if (k == 12u) { c += alb * (0.18 + U.tint.rgb * 0.6 * U.pal[${PAL.SKY}].w); }   // water lit through, and glowing with the pools by night
  let afloat = select(0.0, 1.0, k == 0u && ws.x > ws.w + 0.012) * exp(-12.0 * max(-under, 0.0));   // a float on a glowing pool by night, as a duck
  let nightK = U.pal[${PAL.SKY}].w;
  c += alb * (U.tint.rgb * 1.15 + vec3f(0.16, 0.14, 0.10)) * nightK * afloat * (0.62 - 0.44 * n.y);   // from below, so less and less up its sides, and little on what looks up
  if (bathed && k != 20u && under > -0.02) { if (under > 0.0) { c = drowned(c, min(under, 0.09), v, sun); } c = skinned(c, under, i.lp, n, 0.0014 + 0.30 * px, sun); }
  c += alb * vec3f(0.16, 0.14, 0.12) * nightK * select(0.0, 1.0, k == 0u);   // vinyl keeps its colour by night: the lamps all round
  if (k == 9u) { c += mix(alb, vec3f(1.0, 0.8, 0.55), 0.5) * vec3f(1.0, 0.72, 0.4) * 3.2 * smoothstep(0.02, 0.4, U.pal[${PAL.SKY}].w); }   // alight, warm whatever its glass
  if (gift) { c += alb * 0.24 * nightK; }
  if (k == 9u) { c += alb * vec3f(0.62, 0.46, 0.22); }   // lit inside by day too (43)
  if (k == 21u) { c = mix(alb * vec3f(0.55, 0.50, 0.46) + c * 0.4, vec3f(0.30, 0.40, 1.0) * 5.0 + 1.1, U.pal[${PAL.HOUSE}].x); }   // the sunbed's lamps: warm at rest, alight a hard blue white
  if (k == 22u) { c += alb * (0.16 + 0.55 * U.pal[${PAL.HOUSE}].w * step(distance(i.lp, HOUSE_AT + JUG), 0.12)); }   // lit through; the potion shines
  if (INDOORS && k == 9u && ROOM.w > 0.5) { c += vec3f(1.0, 0.66, 0.30) * 1.6; }   // the string of bulbs is always lit
  if (k == 16u) { c = mix(c, vec3f(0.12, 0.4, 1.0) * 1.5, smoothstep(0.1, 0.6, U.pal[${PAL.SKY}].w)); }   // LED: its white housing turns to blue neon by night
  c *= mix(vec3f(1.0), select(vec3f(0.86), vec3f(0.62, 0.64, 0.68), k == 3u || k == 7u), wave.z);   // wet where it has been, cloth most
  if (wave.x > -0.03 && k != 13u) {   // under the sheet it takes the water's colour; where it comes out, a collar of foam
    let up = vec3f(0.0, 1.0, 0.0); let sheet = lit(U.pal[${PAL.SAND}].rgb * vec3f(0.45, 1.14, 1.42), nWorld(up), v, 0.2, 0.03, sun, 0.1);
    c = mix(c, sheet, clamp(0.25 + 0.55 * wave.y + wave.x * 3.0, 0.0, 0.92) * smoothstep(-0.004, 0.006, wave.x));
    let ring = (1.0 - smoothstep(0.004, 0.018, abs(wave.x + 0.004))) * smoothstep(0.25, 0.6, fnoise(i.lp.xz * 70.0 + U.eye.w * 0.7) + 0.25);
    c = mix(c, vec3f(0.94, 0.955, 0.95) * (ambient(nWorld(up)) + sunC() * 0.6 * sun), ring * 0.9 * step(0.2, sideways));
  }
  var out = opaque(c, i.wp);
  if (i.defl < 0.0 && i.defl > -2.5 && i.mp.x < 0.125) { out.d.y = 1.0; }   // sealed in a bottle: the sea gathers no froth on it (fsOcean)
  if (k == 13u) {   // clear acrylic and glass: a faint body, denser seen along the wall, the sky and the sun mirrored on it
    let c = max(dot(n, v), 0.0); let F = 0.04 + 0.96 * pow(1.0 - c, 5.0); let edge = pow(1.0 - c, 2.2);
    let shine = 0.55 * pow(max(dot(n, normalize(v + vec3f(0.25, 1.5, 0.35))), 0.0), 70.0) + 0.22 * pow(max(dot(n, normalize(v + vec3f(-0.9, 0.35, -0.6))), 0.0), 45.0);
    let a = 0.12 + select(0.0, 0.20, bottle) + 0.62 * edge; let hot = sunC() * min(specGGX(n, v, U.sun.xyz, pow(0.00007 + turns, 0.25)), 40.0) * 0.06 * sun;
    out.c = vec4f(alb * (ambient(n) + sunC() * 0.35 * sun + lampLight(i.lp, n) + select(0.0, 0.5, bottle) * U.pal[${PAL.SKY}].w) * a + env(reflect(-v, n)) * F * 0.8 + hot + shine * (ambient(n) + sunC() * 0.2), clamp(a + F * 0.8 + shine, 0.0, 1.0));
    let round = i.col.yz * 2.0 - 1.0;
    if (!bottle && abs(length(round) - 0.5) < 0.05) {   // the clear tube: the pump's water runs up its wall in ropes and beads, thick at its foot, thin past the bend
      let s = i.col.x * ${f(P.tube.len)}; let T = U.eye.w; let a = normalize(round); let w = vec3f(a * 1.5, s * 1.6 - T * 1.5);
      let rope = fnoise3(w + vec3f(0.0, 0.0, 0.8 * fnoise3(vec3f(a * 2.0, s * 3.0 - T * 0.8)))); let bead = fnoise3(vec3f(a * 7.0, s * 11.0 - T * 5.2)) * fnoise3(vec3f(a * 4.0 + 5.0, s * 5.0 - T * 3.6));
      let low = (U.Minv * vec4f(n, 0.0)).y;   // lying down, it keeps to the bottom of the tube
      let much = mix(1.0, 0.55, smoothstep(0.3, 1.3, s)) * mix(1.0, smoothstep(0.35, -0.5, low * sign(dot(n, normalize(i.n)))), smoothstep(0.9, 1.4, s));
      let sheet = smoothstep(0.62 - 0.30 * much, 0.78 - 0.18 * much, rope) * much; let foam = clamp(smoothstep(0.30, 0.46, bead) * much + 0.75 * (1.0 - smoothstep(0.02, 0.16, s)) * smoothstep(0.35, 0.6, bead + 0.35 * rope), 0.0, 1.0);
      let lit_ = ambient(n) + sunC() * 0.5 * sun; let film = vec4f(vec3f(0.30, 0.78, 0.80) * lit_ * 0.34 + sunC() * 0.35 * pow(rope, 6.0) * sun, 0.34);
      out.c = mix(out.c, film + out.c * (1.0 - film.a), sheet); out.c = mix(out.c, vec4f(vec3f(0.92, 0.97, 0.98) * lit_, 1.0), foam * 0.62);
    }
    if (i.lp.y < SEA + 0.25 && i.lp.y > SEA - 0.3 && isleSd(i.lp.xz) > 1.0) {   // a bottle adrift (props.js): under its waterline the glass is all but gone, along it the water climbs and froths
      let up = select(i.mp.y + 0.034, (i.mp.y - ${f(BOTTLE_LINE)}) * 3.5, bottle) + 0.004 * (fnoise(i.mp.xz * 60.0 + U.eye.w * 0.9) - 0.5);
      let neck = smoothstep(0.080, 0.112, i.mp.x) * step(abs(i.mp.z), 0.05); out.c = mix(out.c, vec4f(vec3f(0.62, 0.80, 0.80) * (ambient(n) + sunC() * 0.45 * sun) + env(reflect(-v, n)) * 0.10, 1.0), neck * (0.34 + 0.4 * edge));   // the neck's thick glass, so the cork is seen to stop it
      out.c = mix(out.c * 0.22, out.c, smoothstep(-0.003, 0.003, up));
      let line = (1.0 - smoothstep(0.0006, 0.0022, abs(up))) * mix(0.1, 1.0, smoothstep(0.35, 0.6, fnoise(i.mp.xz * 90.0 - U.eye.w))); let white = vec3f(0.90, 0.95, 0.96) * (ambient(nWorld(vec3f(0.0, 1.0, 0.0))) + sunC() * 0.6 * sun);
      out.c = mix(out.c, vec4f(white, 1.0), 0.85 * line);
    }
  }
  return out;
}
// the solid props: nothing here may be cut away, so the graphics chip shades only what ends up in front
@fragment fn fsProp(i: PrOut) -> FOut { return shadeProp(i); }
@fragment fn fsPropClear(i: PrOut, @builtin(front_facing) front: bool) -> FOut {
  if (i.kind > 12.5 && i.kind < 13.5 && !front) { discard; }   // one acrylic surface, no back-wall haze
  var o = shadeProp(i);
  if (i.kind > 13.5) { o.c = vec4f(o.c.rgb * o.c.a, o.c.a); }   // its colour multiplied by its alpha, as the glass's is
  return o;
}
`;
// The ground as drawn: sunk well under the pools' fitted shells (props.js), whose steps and walls its coarse grid would
// otherwise cut through and shade. The world's own ground (P.terrainH) stays.
const planterSkin = (x, z) => ((P.planterL(x, z) || P.planterR(x, z)) && !(P.planterL(x + 0.06, z + 0.06) || P.planterR(x - 0.06, z + 0.06)) ? 0.08 : 0);   // the soil's own edge stays under the kerb, never out through its corner
const groundH = (x, z) => P.terrainH(x, z) - planterSkin(x, z) - (P.mainD(x, z) < 0.09 || P.roundD(x, z) < 0.06 ? 0.5 : 0);
const VB_PROP = [{ arrayStride: 44, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' },
  { shaderLocation: 2, offset: 24, format: 'float32x3' }, { shaderLocation: 3, offset: 36, format: 'float32' }, { shaderLocation: 4, offset: 40, format: 'float32' }] }];

// Grass: blades standing on the lawn and in the planters, one instance each, placed in the vertex stage on a jittered
// grid over each patch (kept only where the ground there is the lawn's or the planters' soil), leaning, swaying in the
// wind, darker at the root
const G_CELL = 0.0185, G_RECTS = [[...P.LAWN_R.slice(0, 2), P.LAWN_R[2], P.FRONT], [P.WALL_L, P.PLANTER[0], P.planterEdge(-1, 0) + 0.3, P.PLANTER[1]], [P.planterEdge(1, 0) - 0.3, P.PLANTER[0], P.HALF, P.PLANTER[1]]];
const G_NX = G_RECTS.map((r) => Math.ceil((r[2] - r[0]) / G_CELL)), G_N = G_RECTS.map((r, i) => G_NX[i] * Math.ceil((r[3] - r[1]) / G_CELL));
export const GRASS_BLADES = G_N.reduce((a, b) => a + b, 0);
const GRASS_WGSL = /* wgsl */ `
struct FlumeFrame { distance: f32, uv: vec2f, tangent: vec2f }
fn flumeFrame(p: vec2f) -> FlumeFrame {
  var out: FlumeFrame;out.distance=100.0;
  ${P.SLIDE.slice(1).map((b,i)=>{const a=P.SLIDE[i],base=P.SLIDE.slice(1,i+1).reduce((s,v,j)=>s+Math.hypot(...v.map((x,k)=>x-P.SLIDE[j][k])),0),len=Math.hypot(...b.map((v,k)=>v-a[k]));return `{let a=vec2f(${f(a[0])},${f(a[2])});let v=vec2f(${f(b[0]-a[0])},${f(b[2]-a[2])});let t=clamp(dot(p-a,v)/dot(v,v),0.0,1.0);let rel=p-a-v*t;let dist=length(rel);if(dist<out.distance){out.distance=dist;out.tangent=normalize(v);out.uv=vec2f(${f(base)}+t*${f(len)},dot(rel,vec2f(out.tangent.y,-out.tangent.x)));}}`;}).join('\n')}
  return out;
}
fn flumePath(p: vec2f) -> vec2f { let frame=flumeFrame(p);return vec2f(frame.distance,frame.uv.x); }
fn onTowel(p: vec2f) -> bool {
  ${P.TOWELS.map(([x,z,yaw])=>`{let d=p-vec2f(${f(x)},${f(z)});let q=vec2f(d.x*${f(Math.cos(yaw))}-d.y*${f(Math.sin(yaw))},d.x*${f(Math.sin(yaw))}+d.y*${f(Math.cos(yaw))});if(all(abs(q)<vec2f(.53,.28))){return true;}}`).join('\n')}
  return false;
}
// under what stands on the lawn on a foot as wide as it: the parasol's base, the coolers
fn kept(p: vec2f) -> bool {
  ${LAWN_FEET.map(([x, z, r]) => `if (length(p - vec2f(${f(x)}, ${f(z)})) < ${f(r)}) { return true; }`).join('\n  ')}
  return false;
}
struct GrOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) col: vec3f }
@vertex fn vsGrass(@location(0) c: vec2f, @builtin(instance_index) ii: u32) -> GrOut {
  var rect = vec4f(${G_RECTS[0].map(f).join(', ')});
  var j = ii;
  var nx = ${G_NX[0]}u;
  var soil = LAWN_Y;
  if (ii >= ${G_N[0]}u) { rect = vec4f(${G_RECTS[1].map(f).join(', ')}); j = ii - ${G_N[0]}u; nx = ${G_NX[1]}u; soil = TER + 0.08; }
  if (ii >= ${G_N[0] + G_N[1]}u) { rect = vec4f(${G_RECTS[2].map(f).join(', ')}); j = ii - ${G_N[0] + G_N[1]}u; nx = ${G_NX[2]}u; }
  let cell = vec2f(f32(j % nx), f32(j / nx));
  let h = vec4f(hash21(cell + rect.xy * 7.1), hash21(cell.yx * 1.3 + 4.7), hash21(cell + 19.3), hash21(cell * 0.7 + 2.9));
  let xz = rect.xy + (cell + h.xy) * ${f(G_CELL)};
  let ground = water(xz).w;
  var o: GrOut;
  if (xz.x > rect.z || xz.y > rect.w || abs(ground - soil) > 0.01 || onTowel(xz) || kept(xz) || flumePath(xz).x < 0.225 || length(xz - vec2f(${f(P.ROUND[0])}, ${f(P.ROUND[1])})) < ${f(P.ROUND[2] + 0.165)}) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  if (soil != LAWN_Y) {   // within the planter's kerb (water.py planters), not up through its stone
    let side = select(1.0, -1.0, rect.x < 0.0); let kerb = side * ${f(P.K)} * (select(1.95, -1.85, side < 0.0) + 0.13 * sin(xz.y * ${f(3.6 / P.K)} + select(1.9, 0.4, side < 0.0)));
    if (min(side * xz.x - kerb, min(xz.y - ${f(P.PLANTER[0])}, ${f(P.PLANTER[1])} - xz.y)) < 0.082) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  }
  let tuft = vnoise(xz * 13.0 + 3.0);
  let edge = select(-1.0, lawnEdge(xz) + 0.20 * (vnoise(xz * 8.0) - 0.5), soil == LAWN_Y);   // thinning out into the sand, in tussocks and never a blade alone
  if (edge > 0.01 || tuft * 0.75 + fract(h.x * 57.0) * 0.25 < smoothstep(-0.20, 0.05, edge)) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  return blade(vec3f(xz.x, ground, xz.y), c, h, (0.036 + 0.052 * h.w * h.w + 0.012 * tuft) * (0.55 + 0.45 * smoothstep(-0.02, 0.24, -edge)), 0.0078 * (1.0 - c.y) * (0.8 + 0.5 * h.x));
}
// the turf beyond the courtyard: rougher, its blades strewn over the land (island.js isleBlades)
@vertex fn vsTurf(@location(0) root: vec3f, @location(1) c0: vec2f) -> GrOut {
  let bank = round(c0.x * 0.25); let c = vec2f(c0.x - 4.0 * bank, c0.y);   // (over 0: on the bank, 33 when its ground lies level)
  if (bank > 0.0 && (bank - 1.0) / 32.0 * 0.62 + 0.40 * noise3(root * 4.0) + 0.22 * noise3(root * 38.0) < 0.655) { var o: GrOut; o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }   // only where bankRock has it green
  let q = root.xz * 97.0;
  let h = vec4f(hash21(q), hash21(q.yx * 1.3 + 4.7), hash21(q + 19.3), hash21(q * 0.7 + 2.9));
  return blade(root, c, h, (0.045 + 0.05 * h.w) * (0.75 + 0.7 * vnoise(root.xz * 2.3)) * select(1.0, 0.8, bank > 0.0), 0.0095 * (0.8 + 0.5 * h.x));
}
// one blade at its root: c its side and how far up it, h four chances, H its height, w half its width there
fn blade(root: vec3f, c: vec2f, h: vec4f, H: f32, w0: f32) -> GrOut {
  let xz = root.xz; let ground = root.y;
  var o: GrOut;
  // from afar a blade is thinner than a pixel: fewer of them, each as much wider, one after another gone to nothing as the eye draws back
  let away = smoothstep(6.0, 15.0, distance(toWorld(root), V.eye.xyz)); let stay = mix(1.0, 0.42, away); let here = clamp((stay * 1.08 - fract(h.w * 91.7 + h.z * 13.1)) / 0.08, 0.0, 1.0);
  if (here <= 0.0) { o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  let yaw = h.z * 6.2832;
  let dir = vec2f(cos(yaw), sin(yaw));
  let side = vec2f(-dir.y, dir.x);
  let t = c.y;
  let blow = gust(xz); let shiver = 0.010 * sin(U.eye.w * (3.4 + 2.0 * h.y) + 30.0 * h.x) * (0.4 + blow);
  let lean = (0.18 + 0.50 * h.x) * H * t * t; let bow = WIND * (H * (0.10 + 0.62 * blow) + shiver) * t * t;
  let w = w0 * here / mix(1.0, 0.5, away) * c.x * mix(0.28, 1.0, smoothstep(0.0, 0.3, t));   // narrow where it leaves the ground, and rooted in it
  var flat = 0.0; var off = vec2f(0.0);   // under something, and round it, the blades lie down away from it
  for (var i = 0u; i < 3u; i++) { let q = U.pal[${PAL.PRESS}u + i]; if (q.w < 0.01) { continue; } let d = xz - q.xy; let r = length(d); let k = q.w * (1.0 - smoothstep(q.z * 0.75, q.z * 1.6, r)); flat = max(flat, k); off += d / max(r, 0.01) * k; }
  let lp = vec3f(xz.x + dir.x * lean + bow.x * (1.0 - flat) + side.x * w + off.x * H * 1.1 * t, ground - 0.010 * (1.0 - t) + H * t * (1.0 - (0.15 * h.x + 0.20 * blow) * t) * (1.0 - 0.70 * flat), xz.y + dir.y * lean + bow.y * (1.0 - flat) + side.y * w + off.y * H * 1.1 * t);
  o.wp = toWorld(lp);
  o.pos = V.vp * vec4f(o.wp, 1.0);
  o.n = nWorld(normalize(vec3f(dir.x * 0.6 + WIND.x * 0.5 * blow, 1.0, dir.y * 0.6 + WIND.y * 0.5 * blow)));
  let g = U.pal[0].rgb * mix(mix(vec3f(0.86, 0.95, 0.92), vec3f(1.0), smoothstep(0.25, 0.55, vnoise(xz * 1.3 + 11.0))), vec3f(1.20, 1.06, 0.74), smoothstep(0.52, 0.86, vnoise(xz * 0.9 + 3.0)) * 0.75);   // cooler and sun-worn patches
  o.col = mix(g * vec3f(0.50, 0.62, 0.46), mix(g * 0.98, g * vec3f(1.26, 1.14, 0.92), h.y * 0.7), t) * (0.84 + 0.26 * h.w) * (1.0 + 0.10 * blow * t);   // a mown lawn's warm green, its tips sunlit
  return o;
}
@fragment fn fsGrass(i: GrOut) -> FOut {
  let v = normalize(V.eye.xyz - i.wp);
  let n = normalize(i.n);
  return opaque(lit(i.col, n, v, 0.75, 0.03, shadowAt(i.wp, n), 0.6) + i.col * lampLight((U.Minv * vec4f(i.wp, 1.0)).xyz, vec3f(0.0, 1.0, 0.0)), i.wp);
}
`;
const GRASS_BLADE = { vert: new Float32Array([-1, 0, 1, 0, -1, 0.35, 1, 0.35, -1, 0.7, 1, 0.7, 0, 1]), index: new Uint32Array([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6]) };

const OCEAN_WGSL = /* wgsl */ `
const OC_REACH: f32 = ${f(Math.log(1.0205))};   // how far apart the mesh's vertices are, over how far out
struct OcOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) x0: vec2f, @location(2) h: f32 }
@vertex fn vsOcean(@location(0) xz: vec2f) -> OcOut {
  let reach = length(xz) * OC_REACH;
  var d = vec3f(0.0);
  for (var c = 0; c < 4; c++) {
    d += textureSampleLevel(layerTex, layerS, xz / OC_L[c] + 0.5 / OC_N, 2 * c, log2(max(reach * OC_N / OC_L[c], 1.0))).xyz;
  }
  let sd = isleSd(xz);
  d *= shoreCalm(xz, sd); if (seaBeach(xz) > 0.0 && sd > 0.1 && sd < 4.0) { d.y += shoreWave(xz, sd).z * seaBeach(xz) * smoothstep(0.1, 0.5, sd); } d.y += 0.009 * seaBeach(xz) * (1.0 - smoothstep(0.0, 0.3, sd));   // (on the beach a hair over the level its sheet of water is drawn to)
  var o: OcOut;
  o.wp = vec3f(xz.x + d.x, SEA + d.y, xz.y + d.z);
  o.pos = V.vp * vec4f(o.wp, 1.0);
  o.x0 = xz; o.h = d.y;
  return o;
}
@group(3) @binding(2) var shoreTex: texture_2d<f32>;   // how far each place is from what stands in the water there (shore.js)
/** Who draws the water on the beach, sd out from the shore: 0 the sand (its sheet, fsIsle), 1 the sea (fsOcean), one into the other. */
fn seaTakes(sd: f32) -> f32 { return smoothstep(-0.04, 0.16, sd); }
fn fromStone(x: vec2f) -> f32 {
  let u = (x - vec2f(${f(SHORE.x)}, ${f(SHORE.z)})) / ${f(SHORE.w)};
  if (min(u.x, u.y) <= 0.0 || max(u.x, u.y) >= 1.0) { return ${f(SHORE.reach)}; }
  return textureSampleLevel(shoreTex, linS, u, 0.0).r * ${f(SHORE.reach)};
}
/** What floats there moves the water: x, y how it leans, z the froth. The boat draws a V of waves after it and a churned track;
 * a thing adrift sends out small rings as it bobs. AFLOAT: the boat (where, its heading, how fast and, over 1, rowed), then two things (where, how big, there or not). */
fn stirred(x: vec2f) -> vec3f {
  var o = vec3f(0.0); let time = U.eye.w;
  let B = U.pal[${PAL.AFLOAT}]; let d = x - B.xy; let r = length(d);
  if (r < 6.0) {
    let ring = max(r - 0.42, 0.0); o += vec3f(d / max(r, 0.01) * cos(ring * 34.0 - time * 3.4) * 0.10 * exp(-ring * 5.0) * smoothstep(0.30, 0.50, r), 0.0);
    if (B.w > 0.01) {
      let way = min(B.w, 1.0); let head = vec2f(cos(B.z), -sin(B.z)); let side = vec2f(-head.y, head.x); let back = 0.55 - dot(d, head); let off = dot(d, side); let out = side * sign(off);
      let arm = 0.05 + 0.33 * back; let e = (abs(off) - arm) / (0.07 + 0.05 * back); let gone = exp(-max(back, 0.0) * 0.45) * smoothstep(0.0, 0.30, back) * way;
      let wave = exp(-e * e) * gone; o += vec3f((out * 0.85 - head * 0.5) * cos((abs(off) * 1.5 + back * 0.55) * 22.0) * wave * 0.55, 0.0);   // short crests in echelon along each arm
      let inside = (1.0 - smoothstep(arm * 0.6, arm + 0.02, abs(off))) * gone; o += vec3f(head * cos(back * 13.0) * 0.16 * inside, 0.0);
      let lace = foamed(x * 34.0 + 0.3 * vnoise(x * 9.0), 0.86) * foamed(x * 71.0 + 3.0, 0.7);   // only at the stem and where the stern leaves the water does a little of it break
      let n = vnoise(x * 13.0 + time * 0.3); let track = (1.0 - smoothstep(0.02, 0.15 + 0.03 * back, abs(off) + 0.10 * (n - 0.5))) * smoothstep(0.95, 1.12, back) * exp(-max(back - 1.05, 0.0) * 2.4);
      o.z = max(smoothstep(0.35, 0.8, wave + 0.5 * n) * smoothstep(0.75, 0.10, back) * 0.8, smoothstep(0.30, 0.75, track + 0.6 * (n - 0.5)) * 0.75) * lace * way * step(0.0, back);
      for (var k = 0; k < 4; k++) {   // and where each stroke let go of the water, a little whirl, its ring widening
        let age = (fract(time * ${f(OAR_RATE)} - 0.5) + f32(k)) / ${f(OAR_RATE)}; let q = (vec2f(back - 0.62 - age, abs(off) - 0.56)); let l = length(q); let R = 0.06 + 0.10 * age;
        let on = clamp(B.w - 1.0, 0.0, 1.0) * exp(-age * 0.75) * smoothstep(0.0, 0.12, age); let lean = cos((l - R) * 48.0) * exp(-pow((l - R) / 0.07, 2.0)) * 0.95 - 0.8 * smoothstep(0.05, 0.0, l) * exp(-age * 1.2);
        o += vec3f((out * q.y - head * q.x) / max(l, 0.01) * lean * on, 0.0);
        let spin = atan2(q.y, q.x) - age * 3.0 + l * 30.0; o.z = max(o.z, on * exp(-age * 1.1) * smoothstep(R + 0.02, R - 0.03, l) * smoothstep(0.35, 0.95, 0.5 + 0.5 * cos(spin * 2.0)) * foamed(x * 60.0, 0.8) * 0.8);
      }
    }
  }
  for (var j = 1; j < 3; j++) {
    let A = U.pal[${PAL.AFLOAT} + j]; if (A.w <= 0.0) { continue; }
    let q = x - A.xy; let l = length(q); let ring = l - A.z; if (l > A.z + 1.6) { continue; }
    let swell = 0.75 + 0.25 * vnoise(q * 3.0 + time * 0.3);
    o += vec3f(q / max(l, 0.01) * cos(ring * 42.0 - time * 4.2) * 0.22 * A.w * swell * exp(-max(ring, 0.0) * 3.4) * smoothstep(-0.05, 0.03, ring), 0.0);
  }
  return o;
}
/** The island, the pier, the boat and what floats, in the sea: the ray thrown back is followed over the picture itself. */
fn seaMirror(p: vec3f, s: vec2f, v: vec3f, t: f32) -> vec4f {
  if (v.y > 0.62 || t > 60.0) { return vec4f(0.0); }   // looked at from above the sea shows its floor
  var r = reflect(-v, normalize(vec3f(-s.x * 0.55, 1.0, -s.y * 0.55))); r.y = max(r.y, 0.02); r = normalize(r);
  // the underside of the jetty, its planks and the beams that carry them, which the picture does not show: without it the open sky lies in the water beneath
  var under = vec4f(0.0); var rise = 0.0;
  if (t < 20.0) {
    let o = (U.Minv * vec4f(p, 1.0)).xyz; let d = (U.Minv * vec4f(r, 0.0)).xyz; rise = max(${f(JETTY.y - 0.17)} - o.y, 0.0) / max(d.y, 0.02); let deck = o.xz + d.xz * rise;
    under = vec4f(vec3f(0.34, 0.20, 0.11) * ambient(vec3f(0.0, -1.0, 0.0)), smoothstep(-0.16, 0.04, min(min(deck.x - ${f(JETTY.x0)}, ${f(JETTY.x1)} - deck.x), 0.46 - abs(deck.y - ${f(JETTY.z)}))) * (1.0 - smoothstep(9.0, 16.0, rise)) * (1.0 - smoothstep(12.0, 20.0, t)));
  }
  var was = 0.0; var step = 0.07 + t * 0.005; var front = true;   // (it goes into a thing where it was before what is seen there and is behind it a step on, however far behind)
  for (var k = 0; k < 18; k++) {
    let at = was + step; let q = p + r * at;
    let c = V.vp * vec4f(q, 1.0); if (c.w <= 0.0) { break; }
    let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5;
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; }
    let behind = distance(q, V.eye.xyz) - textureLoad(distTex, vec2i(uv * U.screen.xy), 0).r;
    let into = front && behind > 0.0; front = behind <= 0.0;
    if (into) {
      var a = was; var b = at; var hit = uv; var there = 0.0; var miss = 0.0;   // where between the two steps it went in
      for (var j = 0; j < 5; j++) {
        let m = 0.5 * (a + b); let qm = p + r * m; let cm = V.vp * vec4f(qm, 1.0); hit = cm.xy / cm.w * vec2f(0.5, -0.5) + 0.5;
        there = textureSampleLevel(distTex, linS, hit, 0.0).r; miss = distance(qm, V.eye.xyz) - there;
        if (miss > 0.0) { b = m; } else { a = m; }
      }
      let e = V.inv * vec4f(hit.x * 2.0 - 1.0, 1.0 - hit.y * 2.0, 1.0, 1.0); let y = V.eye.y + normalize(e.xyz / e.w - V.eye.xyz).y * there;
      if (y > SEA + 0.015 && abs(miss) < 0.05 + 0.02 * t) {   // (not the sea's own floor, nor something it only went by behind the edge of)
        let edge = min(min(hit.x, 1.0 - hit.x), min(hit.y, 1.0 - hit.y)); let px = 0.35 * V.vp[1][1] * 0.03 * b / t;   // the farther off the thing, the more the little waves smear it up and down
        let col = 0.4 * textureSampleLevel(sceneTex, linS, hit, 0.0).rgb + 0.3 * textureSampleLevel(sceneTex, linS, hit + vec2f(0.0, px), 0.0).rgb + 0.3 * textureSampleLevel(sceneTex, linS, hit - vec2f(0.0, px), 0.0).rgb;
        let sure = smoothstep(0.0, 0.08, edge) * (1.0 - smoothstep(9.0, 16.0, b)) * smoothstep(SEA + 0.015, SEA + 0.06, y) * (1.0 - smoothstep(0.15, 0.95, abs(miss) / (0.05 + 0.02 * t))) * select(1.0, 1.0 - under.a, b > rise);   // (surer or less sure, not one or the other from pixel to pixel; and hidden by the planks if it stands beyond them)
        let both = sure + under.a * (1.0 - sure); return vec4f(mix(under.rgb, min(col, vec3f(3.0)), sure / max(both, 1e-4)), both);
      }
    }
    was = at; step *= 1.30;
  }
  return under;
}
@fragment fn fsOcean(i: OcOut) -> @location(0) vec4f {
  var s = vec2f(0.0);
  var vr = OC_VAR0;
  var foam = 0.0;
  for (var c = 0; c < 4; c++) {
    let uv = i.x0 / OC_L[c] + 0.5 / OC_N;
    let q = textureSample(layerTex, layerS, uv, 2 * c + 1);
    s += q.xy;
    vr += max(q.zw - q.xy * q.xy, vec2f(0.0));
    foam += textureSample(layerTex, layerS, uv, 2 * c).w * OC_FOAM[c];
  }
  let up = vec3f(0.0, 1.0, 0.0);
  let t = distance(V.eye.xyz, i.wp); let v = (V.eye.xyz - i.wp) / t;
  let x = (U.Minv * vec4f(i.wp, 1.0)).xz;
  let sd = isleSd(x); let dq = max(sd, 0.0) * OC_M;
  let calm = shoreCalm(x, sd);
  s *= calm; vr = max(vr * calm * calm, vec2f(0.0006)); foam *= calm;
  let stir = stirred(x); s += stir.xy;
  let hull = x - U.pal[${PAL.AFLOAT}].xy; let hd = vec2f(cos(U.pal[${PAL.AFLOAT}].z), -sin(U.pal[${PAL.AFLOAT}].z)); let hu = (dot(hull, hd) + 0.49) / 1.09;   // none in the boat (its section where the sea stands, buildings.py)
  if (hu > 0.0 && hu < 1.0 && abs(hull.y * hd.x - hull.x * hd.y) < 0.216 * pow(max(1.0 - pow(max((hu - 0.42) / 0.58, 0.0), 2.3), 0.0), 0.8) * (0.76 + 0.24 * pow(min(1.0, hu / 0.35), 0.7)) - 0.004) { return vec4f(textureLoad(sceneTex, vec2i(i.pos.xy), 0).rgb, 1.0); }   // (not a discard: with one, all the sea behind the island would be shaded)
  let sh = shadowAt(i.wp, up);
  let body = seaBody(dq, mix(1.0, sh, smoothstep(0.08, 0.45, U.sun.y)));   // a low sun lights the water's depth no more: the walls' long shadow must not lie on it like a ruled line
  if (sd > SEA_SEEN) { return vec4f(seaTop(body, i.wp, s, vr, v, t, foam, i.h, 1.0, 0.0, sh, vec4f(0.0)), 1.0); }
  let time = U.eye.w; let fp = t * 0.0009 / max(v.y, 0.05);   // about a pixel's width on the water
  // the shore's own waves and foam
  var froth = stir.z; var rise = 0.0;
  let beach = seaBeach(x);
  if (beach > 0.0 && sd < 4.5) {
    let w = shoreWave(x, sd);
    let e = 0.05; let g = vec2f(isleSd(x + vec2f(e, 0.0)) - sd, isleSd(x + vec2f(0.0, e)) - sd) / e;
    s += g * w.y * beach; froth = w.x * beach; rise = w.z * beach;
    let sheet = sheetAt(x, sd, beach);
    froth = max(froth, sheet.froth); rise += sheet.depth;
  }
  if (sd < 1.4) {   // round each stone and post, a thin line that comes and goes, and a fainter one it sent out before
    let d = min(fromStone(x), mix(max(sd, 0.0), 1.0, beach));
    if (d < 0.39) {
      let a = vnoise(x * 5.0 + vec2f(time * 0.22, 3.0)); let b = vnoise(x * 19.0 - vec2f(time * 0.31, 0.0)); let c = vnoise(x * 47.0 + 5.0 + time * 0.2);
      let pulse = 0.5 + 0.5 * sin(time * 0.95 + 9.0 * vnoise(x * 0.9));
      let some = smoothstep(0.30, 0.66, 0.75 * vnoise(x * 2.7 + vec2f(3.0, time * 0.07)) + 0.25 * b);   // here it breaks white, there it only wets the stone
      let at = d + 0.030 * (b - 0.5) + 0.014 * (c - 0.5); let wide = 0.006 + (0.012 + 0.055 * a * a + 0.018 * pulse) * some;
      let line = (1.0 - smoothstep(wide * 0.6, wide + 0.012, at)) * (0.30 + 0.70 * some);
      let ring = 0.085 + 0.13 * fract(time * 0.13 + 2.0 * vnoise(x * 0.7 + 4.0)); let k = fract(time * 0.13 + 2.0 * vnoise(x * 0.7 + 4.0));
      let second = (1.0 - smoothstep(0.004, 0.016, abs(at - ring))) * smoothstep(0.50, 0.66, vnoise(x * 11.0 + 9.0)) * (1.0 - k) * smoothstep(0.0, 0.2, k);
      // whole only where it touches; further out it opens into a lace of bubbles, great and small, that thins away
      let out = smoothstep(0.0, 0.7, at / (wide + 0.012)); let lace = foamed(x * 23.0 + 0.4 * b, 0.80 + 0.22 * out) * foamed(x * 52.0 + 3.0, 0.66 + 0.30 * out) * mix(1.0, foamed(x * 118.0 + 7.0, 0.80), 0.6);
      froth = max(froth, max(line * mix(1.0, lace, 0.62 + 0.38 * out) * (1.0 - 0.45 * out), 0.6 * second * lace));
    }
  }
  // down through the water, by the way its surface leans (as the pools do): what lies there, and how deep
  let n = normalize(vec3f(-s.x, 1.0, -s.y));
  let px = vec2i(i.pos.xy); let base = i.pos.xy * U.screen.zw;
  var uv = base; let thing = textureLoad(distTex, px, 0); var seen = thing.r;
  if (sd > 0.3 && seen > t && thing.g < 0.5) {   // a boat's side, a post, a thing adrift: a thin line of froth where the water touches it
    let next = textureLoad(distTex, px + vec2i(0, 3), 0).r;   // (not at the edge of a thing in front of the water, where the floor is next)
    let gap = i.wp.y - (V.eye.y - v.y * seen) + 9.0 * step(0.08, i.wp.y - (V.eye.y - v.y * next)); let some = smoothstep(0.34, 0.66, 0.7 * vnoise(x * 6.0 + vec2f(3.0, time * 0.15)) + 0.3 * vnoise(x * 23.0 - vec2f(time * 0.3, 0.0))); let wide = (0.003 + 0.016 * some * vnoise(x * 31.0 + vec2f(time * 0.5, 0.0))) * smoothstep(0.3, 0.8, sd);   // here it breaks, there it only wets the side
    froth = max(froth, (0.22 + 0.63 * some) * (1.0 - smoothstep(wide * 0.4, wide + 0.003, gap)) * (1.0 - smoothstep(12.0, 26.0, t)));
  }
  let nv = vec2f(n.x * V.right.x + n.z * V.right.z, -(n.x * V.up.x + n.z * V.up.z));
  let give = nv * 0.10 / max(t * 0.3, 1.0); let first = clamp(base + give * clamp(seaDepth(sd) / max(v.y, 0.2) / 0.8, 0.0, 1.0), vec2f(0.001), vec2f(0.999));   // as far as the floor would shift, then as far as what is met there does (by what stands at this pixel itself, a post's straight sides would show in the water)
  let bent = clamp(base + give * clamp((textureSampleLevel(distTex, linS, first, 0.0).r - t) / 0.8, 0.0, 1.0), vec2f(0.001), vec2f(0.999));
  let far = V.inv * vec4f(bent.x * 2.0 - 1.0, 1.0 - bent.y * 2.0, 1.0, 1.0); let dir = normalize(far.xyz / far.w - V.eye.xyz); let there = textureSampleLevel(distTex, linS, bent, 0.0).r;
  if (there > t && V.eye.y + dir.y * there < i.wp.y - 0.004) { uv = bent; seen = there; }
  let q = V.eye.xyz + select(-v, dir, uv.x != base.x || uv.y != base.y) * seen;
  let depth = max(i.wp.y - q.y, seaDepth(sd) * smoothstep(4.0, 6.0, sd));   // (far out the floor behind may be the next stretch's, or none)
  var under = textureSampleLevel(sceneTex, linS, uv, 0.0).rgb * (1.0 - smoothstep(5.0, SEA_SEEN, sd));
  // the sun's net on what lies under it, sharpest a little way down, gone by night
  let rs = U.refr.xz / max(-U.refr.y, 0.3); let day = 1.0 - U.pal[${PAL.SKY}].w;
  if (day > 0.0 && depth < 1.6 && fp < 0.09) {
    let at = (U.Minv * vec4f(q, 1.0)).xz - rs * depth;
    let warp = 0.30 * vec2f(vnoise(at * 1.9 + time * 0.13), vnoise(at * 1.9 + 7.7 - time * 0.11)) + 0.05 * vec2f(vnoise(at * 8.0 - time * 0.3), vnoise(at * 8.0 + 3.1 + time * 0.27));
    let wide = smoothstep(0.35, 0.65, vnoise(at * 0.45 + 3.0 - time * 0.03));   // here a wide net, there a fine one
    let net = mix(pow(causticNet((at + warp) * 0.31, time * 0.7), 1.6), pow(causticNet((at + warp) * 0.19 + 5.0, time * 0.5), 1.6), wide) * (0.25 + 1.5 * vnoise(at * 0.8 + time * 0.06));   // brighter in drifts
    under *= 1.0 + (1.15 * net - 0.12) * smoothstep(0.03, 0.22, depth) * exp(-depth * 2.3) * (1.0 - smoothstep(0.03, 0.09, fp)) * day * sh * clamp(U.sun.y * 2.5, 0.0, 1.0);
  }
  let path = (depth + rise) * OC_M * (1.0 / max(sqrt(1.0 - (1.0 - v.y * v.y) * 0.5625), 0.6) + 1.0 / max(-U.refr.y, 0.6));
  let film = smoothstep(0.0, 0.035, depth + rise);
  var mine = 1.0;   // on the sand by the shore part of this water is drawn already, as fsIsle has it where the eye's ray meets the sand
  var own = path;   // how much of the sea's own colour comes in on the way: on a stone's foot, a hand under, next to none, or it stands in a teal sleeve
  if (sd < 1.4) { let qs = isleSd((U.Minv * vec4f(q, 1.0)).xz); if (beach > 0.0) { mine = mix(1.0, seaTakes(qs), beach); } own *= mix(1.0, smoothstep(0.03, 0.45, depth), mix(smoothstep(0.0, 0.012, seaDepth(qs) - depth), 1.0 - smoothstep(0.35, 1.4, sd), beach)); }   // (on the beach by how far out it is: the sand lies now over, now under what seaDepth says)
  let rest = exp(-SEA_ABS * path * mine);
  // thrown back off waves too small to draw: looked for twice, one way steeper than the other
  let m1 = seaMirror(i.wp, s * 0.6 + vec2f(0.03, -0.02), v, t); let m2 = seaMirror(i.wp, s * 1.2 - vec2f(0.03, -0.02), v, t);
  let mirror = vec4f((m1.rgb * m1.a + m2.rgb * m2.a) / max(m1.a + m2.a, 1e-3), 0.5 * (m1.a + m2.a));
  let below = mix(under * rest + body * (vec3f(1.0) - exp(-SEA_OWN * own) - (vec3f(1.0) - exp(-SEA_OWN * own * (1.0 - mine))) * rest), body, smoothstep(5.0, SEA_SEEN, sd));   // seaThrough, less what the sand's part has given
  return vec4f(mix(below, seaTop(below, i.wp, s, vr, v, t, foam, i.h, film, froth, sh, mirror), mine), 1.0);
}
`;

// The island beyond the courtyard (island.js): sand, turf and rock as its cover says, darker and glossier where the sea
// wets it, and the lamps' light by night
const ISLE_LAYER_WGSL = /* wgsl */ `
// the banks between the boulders: dark earth in uneven beds, small stones stuck in it, moss on what lies flat, wet and
// weedy where the sea reaches (the stones themselves are models, props.js)
fn hash33(p: vec3f) -> vec3f { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
/** A stone's faces: space cut into uneven cells one unit wide. How far in from the cell's edge q is, and three numbers of its own. */
fn faces(q: vec3f) -> vec4f {
  let c0 = floor(q - 0.5);   // the eight cells round q: a cell's middle strays 0.22 at most, so its nearest two are among them, near enough
  var d1 = 9.0; var d2 = 9.0; var id = vec3f(0.0);
  for (var i = 0u; i < 8u; i++) {
    let c = c0 + vec3f(f32(i & 1u), f32((i >> 1u) & 1u), f32(i >> 2u));
    let r = c + 0.28 + 0.44 * hash33(c + 40.0) - q; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = c; } else if (d < d2) { d2 = d; }
  }
  return vec4f(sqrt(d2) - sqrt(d1), hash33(id + 71.0));
}
struct Bank { alb: vec3f, n: vec3f }
fn bankRock(p: vec3f, n: vec3f) -> Bank {
  let bend = vec3f(noise3(p * 5.0), noise3(p * 5.0 + 17.0), noise3(p * 5.0 + 31.0)) - 0.5; let grit = noise3(p * 38.0); let lump = noise3(p * 13.0 + 3.0);
  let bed = noise3(vec3f(p.x * 1.3, p.y * 9.0 + 1.6 * bend.x, p.z * 1.3) + 21.0);
  let cell = faces(p * 9.0 + bend * 0.9); let h = cell.yzw; let stone = smoothstep(0.16, 0.30, cell.x) * step(0.66, h.x);   // one in a few cells holds a stone
  let near = 1.0 - smoothstep(0.003, 0.009, TILE_FP); var crumb = vec3f(0.5); if (near > 0.0) { crumb = vec3f(noise3(p * 62.0), noise3(p * 62.0 + 19.0), noise3(p * 62.0 + 43.0)) * 0.6 + vec3f(noise3(p * 150.0), noise3(p * 150.0 + 11.0), noise3(p * 150.0 + 29.0)) * 0.4; }   // the earth's crumbs, seen from close by
  var o: Bank;
  o.alb = mix(vec3f(0.115, 0.074, 0.042), vec3f(0.235, 0.160, 0.094), smoothstep(0.30, 0.70, bed)) * (0.62 + 0.42 * lump + 0.34 * grit) * (1.0 + near * 1.3 * (crumb.x - 0.5));
  o.alb = mix(o.alb, mix(U.pal[${PAL.ROCK}].rgb, U.pal[${PAL.ROCK2}].rgb, h.y) * (0.40 + 0.28 * h.z + 0.20 * grit) * mix(0.6, 1.0, smoothstep(0.16, 0.42, cell.x)), stone);
  o.n = normalize(n + mix(vec3f(bend * 0.9 + (vec3f(lump, grit, noise3(p * 13.0 + 40.0)) - 0.5) * 0.8 + (crumb - 0.5) * 1.5 * near), (h - 0.5) * 0.9, stone));
  let moss = smoothstep(0.60, 0.74, n.y * 0.62 + 0.40 * noise3(p * 4.0) + 0.22 * grit) * smoothstep(SEA + 0.22, SEA + 0.45, p.y);
  o.alb = mix(o.alb, U.pal[0].rgb * (0.62 + 0.4 * vnoise(p.xz * 43.0)) * (1.0 + near * 0.9 * (noise3(p * vec3f(120.0, 60.0, 120.0)) - 0.5)), moss * 0.9);
  let wet = 1.0 - smoothstep(0.05, 0.2 + 0.08 * vnoise(p.xz * 4.0), p.y - SEA);
  o.alb = mix(o.alb, U.pal[${PAL.WEED}].rgb * (0.7 + 0.35 * vnoise(p.xz * 30.0)), wet * 0.7);
  return o;
}
// ----- the title in the sand, and the wave that takes it (title.js): pal[TITLE] is how far up the beach the water stands, how
// far up it has been, how wet it left the sand, and how deep the letters are
const POSTS: array<vec2f, ${POSTS.length}> = array<vec2f, ${POSTS.length}>(${POSTS.map((p) => `vec2f(${p.map(f).join(', ')})`).join(', ')});   // what stands in its way
const LETTERS: vec4f = vec4f(${SAND.box.map(f).join(', ')});
fn pressed(x: vec2f) -> vec3f {   // how much of a fingertip's stroke covers a place, at three softnesses
  let u = (x - LETTERS.xy) / (LETTERS.zw - LETTERS.xy);
  if (min(u.x, u.y) <= 0.0 || max(u.x, u.y) >= 1.0) { return vec3f(0.0); }
  return textureSampleLevel(layerTex, layerS, u, 0, 0.0).rgb;
}
fn dent(x: vec2f) -> f32 {   // the sand's height there: the groove, what the finger pushed up beside it, crumbs
  let t = pressed(x + (vec2f(vnoise(x * 52.0), vnoise(x * 52.0 + 9.0)) - 0.5) * 0.008);
  let rim = smoothstep(0.02, 0.5, t.g) * (1.0 - smoothstep(0.10, 0.75, t.r));
  return 0.034 * (rim * 0.42 * (0.5 + vnoise(x * 46.0)) - smoothstep(0.0, 1.0, t.r) * (0.92 + 0.16 * vnoise(x * 26.0)))
    + 0.0030 * (0.5 * vnoise(x * 150.0) + 0.5 * vnoise(x * 90.0 + 3.0) - 0.5) * smoothstep(0.05, 0.5, t.g);
}
// foam with holes in it: 1 where it is, 0 in the round holes, no two the same size; open: how far they have opened (0 shut, 1 strands between)
fn foamed(p: vec2f, open: f32) -> f32 {
  let c = floor(p); var k = 1.0;
  for (var i = 0; i < 9; i++) {
    let q = c + vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0); let h = hash21(q.yx + 8.3);
    let d = length((q + 0.15 + 0.7 * vec2f(hash21(q + 1.7), h) - p) * vec2f(1.0, 0.8 + 0.5 * h));
    let R = (0.25 + 0.75 * fract(h * 37.0)) * open;
    k = min(k, smoothstep(R * 0.80, R + 0.05, d));
  }
  return k;
}
// ----- the beach's own waves: every few seconds one comes in over the shallows, breaks, runs up the sand as a sheet of
// water and slides back; the title's wave is the same sheet, larger -----
const SWASH: f32 = 7.0;      // seconds from one to the next
const SWASH_L: f32 = 2.1;    // how far apart they are, coming in
/** How much of a place is the beach, where the sea comes in over sand. */
fn seaBeach(x: vec2f) -> f32 { return smoothstep(4.7, 6.0, x.y) * (1.0 - smoothstep(5.2, 6.6, x.x)); }
fn swashAt(x: vec2f) -> f32 { return U.eye.w / SWASH + 1.3 * vnoise(x * 0.23 + 3.0) + 0.22 * vnoise(x * 0.9); }
/** A wave on the sand: how far up it stands now, how far up it came, and how far through its time it is. */
fn swash(x: vec2f) -> vec3f {
  let at = swashAt(x); let k = floor(at); let f = at - k;
  let top = 0.16 + 0.34 * vnoise(vec2f(x.x * 0.55 + k * 5.3, k * 7.7 + x.y * 0.3)) + 0.05 * vnoise(x * 3.7 + k);
  let up = select(1.0 - smoothstep(0.0, 1.0, (f - 0.30) / 0.70), sin(f / 0.30 * 1.5708), f < 0.30);
  return vec3f(top * up, top, f);
}
/** The waves on their way in, sd out from the shore: x their foam, y how the water leans over them, z how much higher it stands. */
fn shoreWave(x: vec2f, sd: f32) -> vec3f {
  let at = swashAt(x); let k = floor(at); let f = at - k; var o = vec3f(0.0);
  let ragged = 0.10 * (vnoise(x * 2.7) - 0.5) + 0.05 * (vnoise(x * 9.0 + U.eye.w * 0.2) - 0.5);
  for (var j = 0; j < 2; j++) {
    let id = k + 1.0 + f32(j); let e = sd + ragged - SWASH_L * (f32(j) + 1.0 - f);   // e: behind its front, toward the sea
    let whole = smoothstep(0.30, 0.62, vnoise(vec2f(x.x * 0.8 + id * 3.1, x.y * 0.8 + id * 1.7)));   // it comes in pieces, not one line along the whole beach
    let near = 1.0 - smoothstep(0.5, 3.4, sd);
    let high = 0.052 * near * (0.35 + 0.65 * whole); let w = select(0.24, 0.10, e < 0.0);
    let bump = high * exp(-e * e / (w * w)); o.y += bump * -2.0 * e / (w * w); o.z += bump;
    let broken = whole * (1.0 - smoothstep(0.7, 2.6, sd + 0.8 * vnoise(x * 1.9 + id)));
    let tail = 0.06 + 0.30 * broken * vnoise(x * 3.3 + id * 2.0);
    if (broken > 0.01 && e > -0.03 && e < tail) {
      let open = clamp(0.25 + 0.9 * e / tail, 0.0, 1.0);
      let web = foamed(vec2f(x.x, e + x.y * 0.2) * 13.0 + id * 3.0, open) * foamed(x * 27.0 + id, open * 0.9);
      o.x = max(o.x, broken * smoothstep(-0.015, 0.004, e) * max(1.0 - smoothstep(0.012, 0.045, e), web * (1.0 - smoothstep(0.4 * tail, tail, e))));
    }
  }
  return o;
}
struct Sheet { under: f32, on: f32, froth: f32, depth: f32, lip: f32, back: f32, flow: vec2f, wet: f32 }
/** The sheet of water over a place on the beach, sd out from the shore: how far behind its front, whether it is there, its
 * foam (its front a roll of froth, opening into lace behind it), how deep it stands and how wet it leaves the sand. */
fn sheetAt(x: vec2f, sd: f32, beach: f32) -> Sheet {
  let T = U.pal[${PAL.TITLE}]; let time = U.eye.w; let w = swash(x); let lobe = waveLobe(x);
  let great = T.x * lobe > w.x; let reach = max(T.x * lobe, w.x) * beach; let k = select(2.6, 1.0, great);   // k: the everyday wave is the great one in small
  var o: Sheet;
  if (beach <= 0.0) { o.under = -9.0; return o; }   // no sheet comes here, nor the shade before its lip
  o.under = sd + reach;
  o.wet = smoothstep(0.0, 0.10 + 0.25 * w.z, sd + w.y * select(w.x / max(w.y, 0.01), 1.0, w.z > 0.30)) * (1.0 - smoothstep(0.55, 1.0, w.z)) * beach;
  if (o.under < -0.06) { return o; }
  o.back = select(select(0.0, 1.0 - w.x / max(w.y, 0.01), w.z > 0.30), clamp((T.y - T.x) / max(T.y, 0.01), 0.0, 1.0), great);
  let warp = 0.16 * vec2f(vnoise(x * 2.6 + 4.0), vnoise(x * 2.6 + 19.0)) + 0.045 * vec2f(vnoise(x * 9.0 + time * 0.25), vnoise(x * 9.0 + 7.0 - time * 0.2));
  o.flow = vec2f(x.x, o.under * (0.8 - 0.3 * o.back)) + warp;
  o.lip = o.under + (0.050 * (vnoise(o.flow * 17.0) - 0.5) + 0.020 * (vnoise(o.flow * 47.0) - 0.5)) / sqrt(k);
  o.on = smoothstep(0.0, 0.010, o.lip);
  let behind = max(o.under, 0.0);
  o.depth = 0.15 * min(behind, reach) * o.on;   // the sand's own slope under it
  let patchy = 0.75 * vnoise(o.flow * vec2f(1.7, 2.4) + 11.0) + 0.35 * vnoise(o.flow * 5.5);
  let open = clamp(0.20 + behind * k * 0.62 + 0.55 * (patchy - 0.5) + 0.30 * o.back, 0.12, 1.0);   // the foam's holes grow as it is left behind
  let z = select(1.7, 1.0, great);
  let left = 1.0 - smoothstep(0.15, 1.25, behind * k + 0.7 * (patchy - 0.5) + 0.35 * o.back);
  if (left > 0.0) { o.froth = foamed(o.flow * 6.5 * z, open) * foamed(o.flow * 15.0 * z + 3.0, open * 0.92) * mix(1.0, foamed(o.flow * 34.0 * z + 9.0, open * 0.8), 0.6) * left; }
  if (great) { for (var j = 0; j < ${POSTS.length}; j++) {   // it breaks round each post, and trails from it toward the sea
    let d = x - POSTS[j]; let r = length(vec2f(d.x, d.y * select(1.0, 0.42, d.y > 0.0))) + 0.030 * (vnoise(x * 34.0 + time * 0.6) - 0.5);
    o.froth = max(o.froth, smoothstep(0.17, 0.09, r) * smoothstep(0.35, 0.60, vnoise(x * 24.0 - vec2f(0.0, time * 0.9)) + 0.35 * smoothstep(0.13, 0.06, r)) * o.on);
  } }
  o.froth = max(o.froth, (1.0 - smoothstep(0.03 / k, 0.10 / k, o.lip)) * (1.0 - 0.5 * o.back)) * o.on * (0.94 - 0.30 * o.back) * select(smoothstep(0.0, 0.12, w.z) * (1.0 - smoothstep(0.75, 1.0, w.z)), 1.0, great);
  return o;
}
struct IsOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) lp: vec3f, @location(2) n: vec3f, @location(3) cov: vec3f }
@vertex fn vsIsle(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) cov: vec3f) -> IsOut {
  var o: IsOut;
  o.wp = toWorld(p); o.pos = V.vp * vec4f(o.wp, 1.0); o.lp = p; o.n = nWorld(n); o.cov = cov;
  return o;
}
@fragment fn fsIsle(i: IsOut) -> FOut {
  let v = normalize(V.eye.xyz - i.wp);
  var n = normalize(i.n);
  let x = i.lp.xz;
  // each ground ends in a ragged edge against the next, not a blur
  let rag = 0.34 * (vnoise(x * 3.1) - 0.5) + 0.16 * (vnoise(x * 27.0) - 0.5);
  TILE_FP = distance(i.wp, V.eye.xyz) * 0.0009 / max(abs(dot(v, n)), 0.15);
  let stony = smoothstep(0.38, 0.6, i.cov.z + rag * 0.6 * step(0.3, i.cov.z)) * smoothstep(SEA - 0.30, SEA - 0.12, i.lp.y + rag * 0.12); let green = smoothstep(0.36, 0.64, i.cov.y / max(i.cov.x + i.cov.y, 0.001) + rag * 0.8);
  var alb = vec3f(0.0);
  if (green < 1.0) { let foot = atFeet(x); alb = sandAt(x) * (1.0 - 0.42 * foot.z); let lie = (sandLie(x) + foot.xy) * (1.0 - green) * (1.0 - stony) * smoothstep(SEA + 0.06, SEA + 0.20, i.lp.y); n = normalize(n - vec3f(lie.x, 0.0, lie.y)); }
  if (green > 0.0) { alb = mix(alb, U.pal[0].rgb * (0.74 + 0.3 * vnoise(x * 60.0) + 0.16 * vnoise(x * 7.0)) * mix(vec3f(1.0), vec3f(1.1, 1.05, 0.75), smoothstep(0.55, 0.85, vnoise(x * 1.9 + 3.0)) * 0.6), green); }
  if (stony > 0.003) { let b = bankRock(i.lp, n); alb = mix(alb, b.alb, stony); n = normalize(mix(n, b.n, stony)); }
  let wet = 1.0 - smoothstep(SEA + 0.03, SEA + 0.17 + 0.05 * vnoise(x * 3.0), i.lp.y);
  var damp = wet;
  var sun = shadowAt(i.wp, n);
  let T = U.pal[${PAL.TITLE}];
  let sand = smoothstep(5.2, 6.0, x.y) * (1.0 - green) * (1.0 - stony);
  var sd = -9.0; var lobe = 0.0;
  if (sand > 0.0 && (i.lp.y < SEA + 0.12 || max(T.x, max(T.z, T.w)) > 0.0)) {   // where a wave comes, while the title and its wave are there or by the water
    sd = isleSd(x); lobe = waveLobe(x);
  }
  var sheet: Sheet; sheet.under = -9.0;
  if (sd > -9.0) { sheet = sheetAt(x, sd, select(sand * seaBeach(x), sand, T.x > 0.0)); }
  let under = sheet.under;   // how far behind the water's front this is: covered from 0 on
  if (T.w > 0.0) {
    let d = T.w * (1.0 - smoothstep(-0.02, 0.45, under));   // the water smooths them as it stands over them
    let t = pressed(x);
    if (t.b * d > 0.004) {
      let h = dent(x); let e = 0.0035; let S = U.sunL.xyz;
      let dir = normalize(S.xz) * 0.0036; let climb = 0.0036 * S.y / max(length(S.xz), 0.05);
      var sh = 0.0;
      for (var k = 1; k <= 16; k++) { sh = max(sh, (dent(x + dir * f32(k)) - h - climb * f32(k)) / 0.0032); }
      n = normalize(n - d * vec3f(dent(x + vec2f(e, 0.0)) - dent(x - vec2f(e, 0.0)), 0.0, dent(x + vec2f(0.0, e)) - dent(x - vec2f(0.0, e))) / (2.0 * e));
      sun *= 1.0 - d * clamp(sh, 0.0, 1.0);
      alb *= mix(vec3f(1.0), vec3f(0.64, 0.60, 0.56), d * smoothstep(0.1, 0.9, t.r));   // down to the damp sand
    }
  }
  if (T.z > 0.0) {   // where the wave has been: wet, drying from its edge in
    let been = sd + T.y * lobe * sand * (0.35 + 0.65 * T.z);
    damp = max(damp, sand * smoothstep(0.0, 0.10 + 0.5 * (1.0 - T.z), been + 0.10 * (vnoise(x * 6.0) - 0.5) * (1.0 - T.z)) * smoothstep(0.0, 0.25, T.z));
  }
  alb *= mix(vec3f(1.0), vec3f(0.66, 0.60, 0.54), damp);
  n = normalize(mix(vec3f(0.0, 1.0, 0.0), n, smoothstep(SEA - 0.31, SEA - 0.14, i.lp.y)));   // level by its rim, as the floor past it is lit (seaFloor)
  let sunk = select(smoothstep(SEA + 0.004, SEA - 0.012, i.lp.y), seaTakes(sd), sd > -9.0);   // under the sea itself, which has its own surface (fsOcean)
  var rough = mix(mix(0.88, 0.24, damp * damp), 0.08, sheet.wet); var f0 = mix(0.03, 0.05, damp) + 0.03 * sheet.wet; let on = sheet.on; let froth = sheet.froth; let deep = sheet.depth * OC_M * 2.3;
  let floor = lit(alb, n, v, 0.95, 0.0, sun, 0.1) + alb * lampLight(i.lp, n);   // as the sea finds it under itself
  if (sheet.under > -0.06) {
    alb *= 1.0 - 0.30 * (1.0 - sheet.on) * smoothstep(-0.055, 0.0, sheet.lip);   // the shade before the lip
    let time = U.eye.w; let r = vec2f(vnoise(sheet.flow * 11.0 + time * 0.8), vnoise(sheet.flow * 11.0 + 7.0 - time * 0.7)) - 0.5;
    n = normalize(n + on * vec3f(r.x, 0.0, r.y) * 0.16 * (1.0 - froth) + froth * vec3f(vnoise(sheet.flow * 60.0) - 0.5, 0.0, vnoise(sheet.flow * 60.0 + 5.0) - 0.5) * 0.5);
    let net = 1.0 - abs(2.0 * vnoise(sheet.flow * 9.0 + vec2f(time * 0.35, 0.0)) - 1.0); let net2 = 1.0 - abs(2.0 * vnoise(sheet.flow * 13.0 - vec2f(0.0, time * 0.4)) - 1.0);
    alb *= exp(-SEA_ABS * deep) * (1.0 + 0.35 * pow(net * net2, 4.0) * sun * on);   // the sun's net on the sand under it
    alb = mix(alb, vec3f(0.94, 0.955, 0.95), froth);
    rough = mix(mix(rough, 0.12, on), 0.95, froth); f0 = mix(mix(f0, 0.03, on), 0.02, froth);
  }
  var c = lit(alb, n, v, rough, f0, sun, 0.1) + alb * lampLight(i.lp, n);
  c += seaBody(0.0, sun) * (vec3f(1.0) - exp(-SEA_OWN * deep)) * (1.0 - froth);   // and the water's own colour, as the sea has it
  c = mix(c, floor, sunk);   // the sand's share of the water: the sea draws the rest (fsOcean), and mirrors as much more of the sky as this does less, so no dark line lies where they meet
  var out = opaque(c, i.wp);
  let toFloor = smoothstep(SEA - 0.01, SEA - 0.23, i.lp.y);   // by its rim it has turned into the floor that goes on past it, so its last jagged cells are not seen; from the water's edge on, or the one, bent by the water, meets the other in a step that takes a shade along the whole beach
  if (toFloor > 0.0 && v.y > 0.01) { let q = seaFloor(V.eye.xyz, -v, (V.eye.y - SEA) / v.y); out.c = mix(out.c, vec4f(q.rgb, 1.0), toFloor); out.d.x = mix(out.d.x, q.w, toFloor); }
  return out;
}
`;
const VB_TURF = [{ arrayStride: 20, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }] }];
// no grass on the stepping stones, under the pool house or on the jetty's steps
const FOOT = { poolhouse: [[[-1.0, 0, -0.74], [1.0, 0, 0.74]], [[-0.43, 0, 0.7], [0.43, 0, 1.01]]], potflower: [[[-0.09, 0, -0.09], [0.09, 0, 0.09]]] };   // narrower at the foot than all of it is
const BARE = PLACEMENTS.filter((p) => /^(stepstone|poolhouse|potflower|lantern|driftwood)$/.test(p.model)).flatMap((p) => (FOOT[p.model] ?? [SHAPES[p.model].bounds.map((b, i) => b.map((v) => v + (i ? 0.03 : -0.03)))]).map(([lo, hi]) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return (x, z) => { const X = ((x - p.at[0]) * c - (z - p.at[2]) * s) / p.scale, Z = ((x - p.at[0]) * s + (z - p.at[2]) * c) / p.scale; return X > lo[0] && X < hi[0] && Z > lo[2] && Z < hi[2]; }; }));
const bare = (x, z) => (x > JETTY.x0 - 0.02 && Math.abs(z - JETTY.z) < 0.45) || BARE.some((f) => f(x, z));
const VB_ISLE = [{ arrayStride: 36, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' },
  { shaderLocation: 2, offset: 24, format: 'float32x3' }] }];

/** gpu: { device, context, format } from the page; mesh: the parts; ducks: the duck assets (duck-assets.js); ocean: the
 * sea's surface (ocean-gpu.js); props: the props' mesh (props.js loadProps); quality: the finishing pass's ('high' or 'low',
 * @lid/diorama/post.js). Its press(bytes) puts the title's letters (title.js pressLetters) in the sand. The ducks' instance data starts at duckBase(mesh) floats in inst; a frame's f.nDucks says how many
 * to draw, its f.post the look (daylight.js). */
export async function createRenderer(gpu, canvas, mesh, ducks, ocean, props, quality = 'high') {
  const title = gpu.device.createTexture({ size: SAND.size, format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const shore = gpu.device.createTexture({ size: [SHORE.n, SHORE.n], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  gpu.device.queue.writeTexture({ texture: shore }, shoreField(cutAt(P.SEA, props)), { bytesPerRow: SHORE.n }, [SHORE.n, SHORE.n]);
  const sea = oceanMesh(), isle = isleMesh(), gull = gullMesh(), turf = isleBlades(isle, 1750, bare);
  const twin = { constants: { INDOORS: 1 }, when: (f) => f.U[UO.PAL + 4 * (PAL.HOUSE + 1) + 3] >= 0.5 };   // the pool house is open to look into (house.js houseLight)
  const solids = { vs: 'vsProp', fs: 'fsProp', buffers: VB_PROP, vert: props.vert, index: props.index, solid: true };
  const drawProps = (p, view, f) => { const s = seenRuns(props.runs, f.inst, propBase(mesh), ...view); for (let i = 0; i < s.length; i += 2) p.drawIndexed(s[i + 1], 1, s[i]); };   // only what the camera, or the sun's map, takes in
  const renderer = await createDioramaRenderer(gpu, canvas, {
    N: P.GN, half: P.HALF, terrainH: groundH, terrainNormal: P.terrainNormal, groundMask: P.zones, base: P.SEA - 1.5,
    wgsl: WGSL + duckWGSL(duckBase(mesh) / 4) + hatWGSL(hatBase(mesh) / 4) + fxWGSL(fxBase(mesh) / 4) + propWGSL(propBase(mesh) / 4) + GRASS_WGSL + POOL_WATER_WGSL + OCEAN_WGSL + ISLE_WGSL + ISLE_LAYER_WGSL, waterFS: 'fsPoolWater', backdrop: backdrop(oceanSpectrum().variance),
    instFloats: instFloats(mesh), shadowTexels: 2.5, cascades: true, volume: await loadLight(gpu.device), sky: { vs: 'vsSky', fs: 'fsSky', texture: await loadClouds(gpu.device) }, sunColor: [2.35, 2.25, 2.05], maxBubbles: 400, post: { quality },
    layers: [{ vs: 'vsIsle', fs: 'fsIsle', buffers: VB_ISLE, vert: isle.vert, index: isle.index, texture: title, shadow: true, solid: true }, partsLayer(mesh),
      { vs: 'vsDuck', fs: 'fsDuck', twin, buffers: VB_DUCK, ...ducks.solid, texture: ducks.texture, shadow: true, solid: true, count: (f) => f.nDucks, draw: (p, f) => drawDucks(p, f) },
      { vs: 'vsDuck', fs: 'fsDuckUnder', twin, shadowFs: 'fsDuckShadow', buffers: VB_DUCK, ...ducks.clear, shadow: true, under: true, count: (f) => f.nDucks, draw: (p, f) => drawDucks(p, f, 'clear') },
      { vs: 'vsDuck', fs: 'fsDuckOver', twin, buffers: VB_DUCK, ...ducks.clear, over: true, count: (f) => f.nDucks, draw: (p, f) => drawDucks(p, f, 'clear') },
      { vs: 'vsHat', fs: 'fsProp', twin, buffers: VB_HAT, ...props.hats, shadow: true, solid: true, count: (f) => f.hatRuns?.length || 0, draw: (p, f) => drawHats(p, f) },
      { vs: 'vsOcean', fs: 'fsOcean', buffers: VB_OCEAN, vert: sea.vert, index: sea.index, texture: ocean.texture, map: shore, water: true },
      { ...solids, twin, shadow: true, draw: (p, f, n, sun) => drawProps(p, sun ? [f.U, sun, f.U, UO.M] : [f.cam, 0, f.U, UO.M, canvas.height, twin.when(f) ? -1 : OWN.length], f) },
      ...OWN.map((KIND, own) => ({ ...solids, constants: { KIND }, count: (f) => (twin.when(f) ? 0 : 1), draw: (p, f) => drawProps(p, [f.cam, 0, f.U, UO.M, canvas.height, own], f) })),
      { vs: 'vsGrass', fs: 'fsGrass', buffers: VB_FX, vert: GRASS_BLADE.vert, index: GRASS_BLADE.index, count: () => GRASS_BLADES, solid: true },
      { vs: 'vsTurf', fs: 'fsGrass', buffers: VB_TURF, vert: turf.vert, index: turf.index, solid: true },
      { vs: 'vsProp', fs: 'fsPropClear', twin, buffers: VB_PROP, vert: props.glassVert, index: props.glassIndex, over: true },
      { vs: 'vsGull', fs: 'fsGull', buffers: VB_ISLE, vert: gull.vert, index: gull.index, shadow: true,   // (high up it throws none: the sun's disc blurs it to nothing)
        draw: (p, f, n, sun) => { for (let i = 0, o = fxBase(mesh); i < f.nFx; i++, o += FX_FLOATS) if (f.inst[o + 8] === CRITTER.gull && f.inst[o + 7] > 0 && !(sun && f.inst[o + 1] > P.TER + 1)) p.drawIndexed(gull.index.length, 1, 0, 0, i); } },
      { vs: 'vsFx', fs: 'fsFx', buffers: VB_FX, vert: FX_SHEET.vert, index: FX_SHEET.index, count: (f) => f.nFx },
      { vs: 'vsGlow', fs: 'fsGlow', buffers: VB_FX, vert: FX_SHEET.vert, index: FX_SHEET.index, count: (f) => f.nFx, over: true }],
  });
  return Object.assign(renderer, { press: (bytes) => gpu.device.queue.writeTexture({ texture: title }, bytes, { bytesPerRow: SAND.size[0] * 4 }, SAND.size) });
}
/** Where each layer's instance data starts in inst (floats): after every part's 12, the ducks (16 each), the worn hats
 * and propeller blades (up to 2 * MAX_DUCKS * 12), the fx sprites, and the props' placements. */
export const HAT_FLOATS = 12;
export const duckBase = (mesh) => mesh.nParts * 12;
export const hatBase = (mesh) => duckBase(mesh) + MAX_DUCKS * 16;
export const fxBase = (mesh) => hatBase(mesh) + MAX_DUCKS * 2 * HAT_FLOATS;
export const propBase = (mesh) => fxBase(mesh) + FX_MAX * FX_FLOATS;
export const instFloats = (mesh) => propBase(mesh) + PLACEMENTS.length * PROP_FLOATS;
