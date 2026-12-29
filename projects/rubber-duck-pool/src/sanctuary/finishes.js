// What the sanctuary is built of: cream limestone, green glazed tile with gold grout, painted cast iron, brass, clay brick,
// cedar and sea-worn boulders. Every finish reads `stuff` from shapes.js: where a point lies on its own piece (metres),
// which piece that is, and how the place wears. Each block, plank and casting so gets its own patch of a scan, its own shade
// and its own dirt, and nothing repeats.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, cameraPosition, cameraViewMatrix, clamp, cos, cross, dFdx, dFdy, diffuseColor, dot, exp2, float, floor, fract,
  fwidth, inverseSqrt, length, materialEmissive, max, min, mix, mod, normalWorld, normalWorldGeometry, normalize, positionWorld, pow, property, screenUV,
  select, sign, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { noise } from './noise.js';
import { GroundedLighting, SHADOW_SKIN, lampPools, mossGrowth, uStylizedNight, uStylizedWet, whereItReaches } from './stylized-look.js';
import { HOUSE, POSTS } from './conservatory.js';
import { SITE, siteMap } from './grounds.js';
import { inPlan, rainOn } from './weather-fx.js';

const stuff = () => attribute('stuff', 'vec4');
const bump = property('vec3', 'laidNormal'), metal = property('float', 'laidMetal'), extra = property('vec3', 'laidGlow'), veil = property('float', 'laidVeil');
export const fade = (from, to, x) => float(1).sub(smoothstep(from, to, x));
const own = (id, k = 0) => fract(id.mul([0.6180339, 0.7548777, 0.5698403, 0.8191725][k & 3]).add(k * 0.137));
const hash2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const pixelSize = () => length(fwidth(positionWorld));
/** How sharply a loaded model turns here, as wear: 1 on an arris, 0 on a face or a post. Nothing once a bevel is finer than a pixel. */
const turned = () => { const pixel = pixelSize(); return smoothstep(70, 330, length(fwidth(normalWorldGeometry)).div(max(pixel, 1e-6))).mul(fade(0.0012, 0.0045, pixel)); };

/** N leaning by `slope` along the directions in which `at` (metres on the piece) grows. */
export const leaning = (N, slope, at) => {
  const p = positionWorld, q0 = dFdx(p), q1 = dFdy(p), s0 = dFdx(at), s1 = dFdy(at), a = cross(q1, N), b = cross(N, q0);
  const T = a.mul(s0.x).add(b.mul(s1.x)), B = a.mul(s0.y).add(b.mul(s1.y));
  return normalize(N.add(T.mul(slope.x).add(B.mul(slope.y)).mul(inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-18)))));
};

/** The box about the copper slide where it goes through the terrace's edge. */
export const SLIT = { x0: -2.1, x1: -0.8, z0: 6.0, z1: 8.2 };

/** Turns `look` (a Fn giving colour and roughness, and assigning bump, metal and glow on its way) into a material. */
function finish(name, look, { glows = false, lamps = true, slit = false, ...params } = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({ name, ...params });
  const out = look().toVar();
  mat.colorNode = out.xyz;
  mat.roughnessNode = out.w;
  mat.metalnessNode = metal;
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(bump, 0)).xyz);
  mat.setupLightingModel = () => whereItReaches(new GroundedLighting(false));
  mat.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.sub(normalWorld).mul(SHADOW_SKIN));
  const near = lamps ? diffuseColor.rgb.mul(vec3(0.318, 0.165, 0.048)).mul(lampPools()) : null;
  if (near || glows) mat.emissiveNode = near && glows ? near.add(extra) : near ?? extra;
  // the terrace's edge is cut away under the copper slide, whose bed lies a hand lower than the flags there (within SLIT). A finish
  // that drops pixels is slow over a whole floor: only the triangles about the slide wear it (`lipOf`, estate.js)
  if (slit) {
    const along = positionWorld.xz.sub(vec2(-1.22, 6.45)), way = vec2(-0.45, 1.33), off = along.sub(way.mul(dot(along, way).div(1.972).clamp(0, 1))).length();
    mat.maskNode = abs(positionWorld.y).lessThan(0.09).and(off.lessThan(0.37)).not();
  }
  mat.userData.weathered = true;
  return mat;
}

// ---------------------------------------------------------------------------------------------- limestone

const MEAN = { limestone: [0.7027, 0.463, 0.2718], ironpaint: [0.0557, 0.1599, 0.091], boulder: [0.3998, 0.3379, 0.2721], 'wood-grain': [0.0542, 0.035, 0.0279], bark: [0.3678, 0.2466, 0.1632] };
const over = (name, tone) => vec3(...tone.map((c, k) => c / MEAN[name][k]));
const SLAB = 0.62; // metres that one of the scan's slabs covers

/** One of the scan's 36 slabs on a block: colour (over the scan's mean), then slope (xy) and roughness (z). `at`: metres from
 * the block's middle. Past the slab's edge it is read back mirrored, so its sawn joints never show. */
const slab = (maps, at, id) => {
  const pick = floor(vec2(own(id, 0), own(id, 1)).mul(6)), turn = step(0.5, own(id, 2)), m = select(turn.greaterThan(0.5), at.yx, at);
  const x = m.div(SLAB * 2).add(0.75), f = fract(x).mul(2).sub(1), uv = pick.add(abs(f).mul(0.93).add(0.035)).div(6);
  // (from one block to the next `at` jumps: no farther than the point itself has moved, or every joint is dotted with the scan's mean)
  const walked = (g, moved) => g.mul(min(1, length(moved).div(max(length(g), 1e-9)))).div(SLAB * 6), gx = walked(dFdx(at), dFdx(positionWorld)), gy = walked(dFdy(at), dFdy(positionWorld)), r = texture(maps.normal, uv).grad(gx, gy).toVar(), s = r.xy.mul(2).sub(1).mul(sign(f)).mul(vec2(1, -1));
  return { color: texture(maps.color, uv).grad(gx, gy).rgb, slope: select(turn.greaterThan(0.5), s.yx, s), rough: r.z };
};

/** Cream limestone at a point. `gap`: metres to the nearest joint (or a large number); `damp` 0..1; `deck`: trodden on. */
const limestone = (maps, { at, id, gap, wear, tone, damp = float(0), deck = false, N }) => {
  const p = positionWorld, pixel = pixelSize(), near = fade(0.003, 0.014, pixel), s = slab(maps, at, id);
  const h = own(id, 3), h2 = own(id, 5), up = smoothstep(0.35, 0.85, normalWorldGeometry.y);
  const c = s.color.mul(tone).toVar();
  // every block came from its own bed of the quarry: rose, straw or grey
  c.mulAssign(mix(vec3(1.09, 0.93, 0.85), vec3(0.91, 1.0, 1.03), h).mul(h2.mul(0.38).add(0.77)));
  // rain carries dirt down the faces and leaves it under every ledge
  const stain = noise(p.mul(0.9)).mul(0.6).add(noise(p.mul(3.7).add(7)).mul(0.4)), runs = noise(vec3(p.x.mul(9), p.y.mul(0.55), p.z.mul(9)));
  const dirt = deck ? smoothstep(-0.30, 0.62, stain.add(noise(p.mul(11)).mul(0.25)))
    : smoothstep(-0.12, 0.80, stain.add(runs.mul(0.75).mul(float(1).sub(up))));
  c.mulAssign(mix(vec3(1.05), deck ? vec3(0.66, 0.60, 0.52) : vec3(0.60, 0.545, 0.46), dirt.mul(0.80)));
  if (!deck) { // splashed earth, and damp that climbs from the ground
    const above = p.y.greaterThan(-0.05), foot = p.y.sub(select(above, float(0), float(-2.1))), stands = select(above, step(0.04, onSite().y), float(1)); // (what rises past the upper floor's edge has no foot there)
    c.mulAssign(mix(vec3(1), vec3(0.47, 0.42, 0.33), fade(0.0, 0.42, foot.add(stain.mul(0.26)).add(runs.mul(0.07))).mul(step(-0.04, foot)).mul(stands).mul(float(1).sub(up)).mul(0.80)));
  }
  // arrises rubbed pale, hollows black with soot and lichen
  const hollow = clamp(wear.negate(), 0, 1), arris = clamp(wear, 0, 1);
  c.mulAssign(float(1).add(arris.mul(noise(p.mul(23)).mul(0.20).add(0.10))));
  c.mulAssign(mix(vec3(1), vec3(0.42, 0.37, 0.30), hollow.mul(noise(p.mul(6)).mul(0.35).add(0.62))));
  // lichen: grey-green and mustard rosettes where it stays damp
  const spots = smoothstep(0.30, 0.48, noise(p.mul(15).add(3)).mul(0.6).add(noise(p.mul(2.3)).mul(0.75))).mul(near.mul(0.5).add(0.5));
  c.assign(mix(c, mix(vec3(0.30, 0.31, 0.22), vec3(0.42, 0.30, 0.10), step(0.35, noise(p.mul(1.1).add(20)))), spots.mul(deck ? 0.16 : 0.34)));
  if (gap) {
    const grit = noise(p.mul(37)).mul(0.0022).mul(near), aa = max(pixel.mul(0.7), 0.0009), face = smoothstep(float(0.0026).sub(aa), float(0.0026).add(aa), gap.add(grit)).toVar();
    face.assign(mix(face, 0.93, smoothstep(0.02, 0.09, pixel)));
    c.mulAssign(mix(vec3(0.62, 0.56, 0.48), vec3(1), smoothstep(0.0, 0.035, gap.add(noise(p.mul(13)).mul(0.012)))).mul(0.16).add(0.84));
    c.assign(mix(deck ? vec3(0.155, 0.115, 0.075) : vec3(0.20, 0.165, 0.12), c, face));
  }
  const moss = mossGrowth().toVar();
  c.assign(mix(c, moss.xyz, moss.w.mul(clamp(hollow.add(deck ? 0 : 0.18), 0, 1)).mul(0.85)));
  const wet = clamp(damp, 0, 1);
  c.mulAssign(mix(vec3(1), vec3(0.34, 0.275, 0.215), smoothstep(0.0, 0.85, wet)));
  const slope = s.slope.mul(mix(float(0.62), float(0.10), wet)).mul(fade(0.004, 0.03, pixel));
  return { c, rough: mix(clamp(s.rough.mul(0.35).add(0.52), 0.4, 0.95), 0.12, wet), slope };
};

const STONE = over('limestone', [0.535, 0.392, 0.262]), PAVED = over('limestone', [0.480, 0.330, 0.216]);

/** Cut and moulded limestone: copings, balusters, steps, plinths. */
export const cutStone = (maps, params) => finish('M_Limestone_Cut', Fn(() => {
  const s = stuff(), N = normalize(normalWorldGeometry), p = positionWorld, rain = rainOn(p).mul(smoothstep(0.2, 0.8, N.y).mul(0.6).add(0.2)), over = p.y.sub(select(p.y.lessThan(-1), float(-2.1), float(0)));
  const splash = float(0).toVar(), far = onSite().x; If(abs(over).lessThan(0.34), () => { splash.assign(splashed(far).mul(fade(0.16, 0.34, abs(over))).mul(smoothstep(-0.2, 0.7, N.y).mul(0.7).add(0.3))); });
  const l = limestone(maps, { at: s.xy, id: s.z, wear: s.w, tone: STONE, damp: max(rain, splash), N });
  bump.assign(leaning(N, l.slope, s.xy)); metal.assign(0);
  return vec4(l.c, l.rough);
}), params);

/** How blocks lie in a wall: along (u) and up (v), metres. Gives the point's place in its block (xy), the metres to the nearest
 * joint, signed toward it (zw), and the block's number through `id`. */
const COURSE = 0.36;
const coursed = (u, v, id) => {
  const row = floor(v.div(COURSE)), y = fract(v.div(COURSE)), x = u.div(0.84).add(hash2(vec2(row, 7.7)).mul(5)), k = floor(x);
  const split = hash2(vec2(k, row)).mul(0.44).add(0.28), right = step(split, fract(x));
  const start = select(right.greaterThan(0.5), split, hash2(vec2(k.sub(1), row)).mul(0.44).add(0.28).sub(1)), end = select(right.greaterThan(0.5), hash2(vec2(k.add(1), row)).mul(0.44).add(1.28), split);
  id.assign(floor(hash2(vec2(k.add(right.mul(0.37)), row.add(0.5))).mul(4096)));
  const a = fract(x).sub(start).mul(0.84), b = end.sub(fract(x)).mul(0.84), c = y.mul(COURSE), d = float(1).sub(y).mul(COURSE);
  return vec4(a.sub(b).mul(0.5), c.sub(d).mul(0.5), select(a.lessThan(b), a.negate(), b), select(c.lessThan(d), c.negate(), d));
};

/** Walls of coursed limestone. `sea`: they stand in the tide, and are black, slick and crusted up to its line. */
export const wallStone = (maps, { sea = false } = {}) => finish(sea ? 'M_Limestone_Seawall' : 'M_Limestone_Wall', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), id = float(0).toVar(), q = coursed(s.x, s.y, id).toVar();
  const gap = min(abs(q.z), abs(q.w)), pixel = pixelSize();
  const l = limestone(maps, { at: q.xy, id, gap, wear: s.w, tone: STONE, N });
  const c = l.c.toVar(), rough = l.rough.toVar();
  if (sea) {
    const grain = noise(p.mul(17)), line = p.y.add(noise(p.xz.mul(0.7)).mul(0.20)).add(grain.mul(0.10)).add(noise(p.mul(vec3(5, 1, 5))).mul(0.16));
    // damp creeps up from the sea; weed and slime below the tide, barnacles at its line
    c.mulAssign(mix(vec3(0.52, 0.47, 0.38), vec3(1), smoothstep(-3.9, -2.75, line)));
    c.assign(mix(c, vec3(0.42, 0.40, 0.34), smoothstep(-3.86, -3.78, line).mul(fade(-3.72, -3.52, line)).mul(smoothstep(0.05, 0.35, noise(p.mul(41)).add(noise(p.mul(4)).mul(0.6)))).mul(0.6)));
    const soaked = fade(-3.90, -3.66, line);
    c.assign(mix(c, mix(vec3(0.030, 0.034, 0.016), vec3(0.052, 0.046, 0.026), grain.mul(0.5).add(0.5)), soaked.mul(0.92)));
    rough.assign(mix(rough, 0.2, soaked));
  }
  // each block swells a little from its joints
  const swell = (d) => sign(d).mul(fade(0.004, 0.030, abs(d))).mul(0.55).mul(fade(0.012, 0.05, pixel));
  bump.assign(leaning(N, l.slope.add(vec2(swell(q.z), swell(q.w))), s.xy)); metal.assign(0);
  return vec4(c, rough);
}));

// ---------------------------------------------------------------------------------------------- the floors

const LOWER_POOL = [0.2, 13.2];
let site = null;
/** Metres from this spot of the floor to the water (x) and to the nearest wall or post (y), up to 1.6. */
const onSite = () => {
  if (!site) { site = new THREE.DataTexture(siteMap(POSTS), SITE.w, SITE.h); site.minFilter = site.magFilter = THREE.LinearFilter; site.needsUpdate = true; }
  const p = positionWorld, s = texture(site, p.xz.sub(vec2(SITE.x, SITE.z)).div(vec2(SITE.wide, SITE.deep))).level(0);
  return select(p.y.lessThan(-1), s.zw, s.xy).mul(SITE.REACH);
};
/** What ducks and bathers have thrown over the pools' edges, 0 to 1: a ragged film that thins outward, small puddles in it. */
const splashed = (far) => {
  const p = positionWorld, ragged = noise(p.xz.mul(1.45).add(5)).mul(0.62).add(noise(p.xz.mul(4.6)).mul(0.26)).add(noise(p.xz.mul(15)).mul(0.09)), near = far.mul(-0.82).add(1.06), drops = noise(p.xz.mul(21).add(3)).add(noise(p.xz.mul(2.2)).mul(0.5));
  const film = smoothstep(0.0, 0.09, near.add(ragged)).mul(0.60).add(smoothstep(0.1, 0.8, near.add(ragged)).mul(0.16)), pool = smoothstep(0.74, 0.84, near.add(ragged)), spots = smoothstep(0.46, 0.54, drops).mul(fade(0.5, 1.5, far)).mul(0.6);
  return max(max(film, pool), spots);
};
/** Where water stands or a film of it lies on the floor, 0 to 1. */
const wetPatches = () => {
  const p = positionWorld;
  const low = noise(p.xz.mul(0.34).add(17)).add(noise(p.xz.mul(1.3)).mul(0.4)).add(noise(p.xz.mul(6)).mul(0.10)).add(noise(p.xz.mul(19)).mul(0.03));
  const rain = rainOn(p), full = max(uStylizedWet.mul(0.9), rain), brim = mix(float(0.41), float(-0.12), full).toVar();
  const standing = smoothstep(brim, brim.add(0.30), low), damp = smoothstep(brim.sub(0.62), brim.add(0.08), low).mul(0.62);
  return max(max(standing, damp).mul(smoothstep(0, 0.08, full)), rain.mul(0.80));
};

const MODULE = 2.02, FRAME = 0.23, BRICK = (MODULE - FRAME) / 16; // eight pairs of bricks across a panel
/** The terraces' paving: limestone flags in rows above, in rings round the lower pool below; under the glass, panels of clay
 * brick laid as basket weave in limestone frames, a green tile where the frames cross. `mirrors` show in the wet. */
export const paving = (maps, mirrors, params) => finish('M_Limestone_Paving', Fn(() => {
  const p = positionWorld, pixel = pixelSize(), near = fade(0.003, 0.014, pixel), N = normalize(normalWorldGeometry);
  const at = vec2(0).toVar(), id = float(0).toVar(), T = vec2(1, 0).toVar(), to = vec2(1, 1).toVar(), clay = float(0).toVar(), glaze = float(0).toVar(); // `to`: signed metres to the joints
  const inside = inPlan(p.xz, -0.42).toVar();
  const signed = (a, b) => select(a.lessThan(b), a.negate(), b);
  If(p.y.lessThan(-1), () => {
    // rings: every row is a circle, its flags about as long as they are deep
    const d = p.xz.sub(vec2(...LOWER_POOL)), r = length(d), DEEP = 0.50, row = floor(r.div(DEEP)), mid = row.add(0.5).mul(DEEP);
    const count = floor(mid.mul(6.2831853 / 0.74)).max(3), turn = atan(d.y, d.x).div(6.2831853).add(0.5).mul(count).add(hash2(vec2(row, 3.3))), k = mod(floor(turn), count);
    const wide = mid.mul(6.2831853).div(count), u = fract(turn).mul(wide), v = fract(r.div(DEEP)).mul(DEEP);
    at.assign(vec2(u.sub(wide.mul(0.5)), v.sub(DEEP / 2))); id.assign(floor(hash2(vec2(k, row.add(0.5))).mul(4096)));
    T.assign(vec2(d.y.negate(), d.x).div(r)); to.assign(vec2(signed(u, wide.sub(u)), signed(v, float(DEEP).sub(v))));
  }).ElseIf(inside.greaterThan(0), () => {
    // rows across the terrace, but one ring of border stones follows the glasshouse
    const DEEP = 0.52, row = floor(p.z.div(DEEP)), v = fract(p.z.div(DEEP)).mul(DEEP), x = p.x.div(0.86).add(hash2(vec2(row, 7.7)).mul(5)), k = floor(x), split = hash2(vec2(k, row)).mul(0.4).add(0.3), right = step(split, fract(x));
    const start = select(right.greaterThan(0.5), split, hash2(vec2(k.sub(1), row)).mul(0.4).add(0.3).sub(1)), end = select(right.greaterThan(0.5), hash2(vec2(k.add(1), row)).mul(0.4).add(1.3), split);
    const a = fract(x).sub(start).mul(0.86), b = end.sub(fract(x)).mul(0.86);
    at.assign(vec2(a.sub(b).mul(0.5), v.sub(DEEP / 2))); id.assign(floor(hash2(vec2(k.add(right.mul(0.37)), row.add(0.5))).mul(4096))); to.assign(vec2(signed(a, b), signed(v, float(DEEP).sub(v))));
  }).Else(() => {
    const m = p.xz.sub(vec2(HOUSE.x, HOUSE.z)).add(MODULE * 40.5), cell = floor(m.div(MODULE)), q = fract(m.div(MODULE)).mul(MODULE), f = q.sub(FRAME);
    If(f.x.lessThan(0).and(f.y.lessThan(0)), () => {
      at.assign(q.sub(FRAME / 2)); to.assign(vec2(signed(q.x, float(FRAME).sub(q.x)), signed(q.y, float(FRAME).sub(q.y)))); glaze.assign(1); id.assign(floor(hash2(cell).mul(4096)));
    }).ElseIf(f.x.lessThan(0).or(f.y.lessThan(0)), () => {
      const down = f.x.lessThan(0), long = select(down, f.y, f.x), side = select(down, q.x, q.y), LONG = (MODULE - FRAME) / 3, k = floor(long.div(LONG)), u = fract(long.div(LONG)).mul(LONG);
      const l = vec2(u.sub(LONG / 2), side.sub(FRAME / 2)), g = vec2(signed(u, float(LONG).sub(u)), signed(side, float(FRAME).sub(side)));
      at.assign(select(down, l.yx, l)); to.assign(select(down, g.yx, g)); id.assign(floor(hash2(cell.add(vec2(k.mul(0.31), select(down, float(0.7), float(0.2))))).mul(4096)));
    }).Else(() => {
      const PAIR = BRICK * 2, w = floor(f.div(PAIR)), e = fract(f.div(PAIR)).mul(PAIR), lies = mod(w.x.add(w.y), 2).lessThan(0.5), a = select(lies, e, e.yx), k = step(BRICK, a.y), v = a.y.sub(k.mul(BRICK));
      const l = vec2(a.x.sub(PAIR / 2), v.sub(BRICK / 2)), g = vec2(signed(a.x, float(PAIR).sub(a.x)), signed(v, float(BRICK).sub(v)));
      at.assign(select(lies, l, l.yx)); to.assign(select(lies, g, g.yx)); id.assign(floor(hash2(cell.mul(8).add(w).add(k.mul(0.37))).mul(4096))); clay.assign(1);
    });
  });
  const lies = onSite().toVar(), wet = max(wetPatches(), splashed(lies.x)).toVar(), gap = min(abs(to.x), abs(to.y));
  const l = limestone(maps, { at, id, gap, wear: float(0), tone: PAVED, damp: wet, deck: true, N });
  const c = l.c.toVar(), rough = l.rough.toVar(), slope = l.slope.toVar(), mid = fade(0.012, 0.05, pixel);
  If(clay.greaterThan(0.5), () => {
    const h = own(id, 0), h2 = own(id, 1), grain = noise(p.xz.mul(61)).mul(near), blotch = noise(p.xz.mul(8).add(id));
    const b = mix(vec3(0.245, 0.092, 0.046), vec3(0.435, 0.190, 0.098), h).toVar();
    b.assign(mix(b, vec3(0.50, 0.295, 0.175), smoothstep(0.82, 0.95, h2))); b.assign(mix(b, vec3(0.115, 0.050, 0.040), fade(0.05, 0.16, h2).mul(0.8)));
    b.mulAssign(blotch.mul(0.20).add(grain.mul(0.18)).add(1));
    const corner = gap.add(noise(p.xz.mul(29)).mul(0.0026).mul(near)), aa = max(pixel.mul(0.7), 0.0008), face = mix(smoothstep(float(0.0038).sub(aa), float(0.0038).add(aa), corner), 0.88, smoothstep(0.02, 0.07, pixel));
    b.mulAssign(float(1).add(fade(0.006, 0.014, corner).mul(0.25).mul(near)));
    b.mulAssign(mix(vec3(1.06), vec3(0.62, 0.58, 0.54), smoothstep(-0.25, 0.6, noise(p.xz.mul(0.7).add(11)).add(noise(p.xz.mul(3)).mul(0.5))).mul(0.7)));
    c.assign(mix(vec3(0.27, 0.21, 0.145).mul(grain.mul(0.4).add(1)), b, face).mul(mix(vec3(1), vec3(0.42, 0.37, 0.34), smoothstep(0.0, 0.85, wet))));
    rough.assign(mix(mix(float(0.9), h2.mul(0.2).add(0.66), face), 0.12, wet));
    slope.assign(vec2(noise(p.xz.mul(71)), noise(p.xz.mul(71).add(40))).mul(0.16).mul(near).add(vec2(h, h2).sub(0.5).mul(0.05)));
  });
  If(glaze.greaterThan(0.5), () => {
    // the tile where the frames cross: green, a brass ring let into it
    const r = length(at), ring = smoothstep(0.052, 0.054, r).mul(fade(0.064, 0.066, r)), cut = fade(0.006, 0.004, gap);
    c.assign(mix(mix(vec3(0.012, 0.115, 0.075), vec3(0.030, 0.205, 0.130), noise(p.xz.mul(21)).mul(0.5).add(0.5)), vec3(0.72, 0.50, 0.20), ring)); c.assign(mix(c, vec3(0.42, 0.33, 0.18), cut));
    rough.assign(mix(mix(float(0.16), 0.32, ring), 0.7, cut)); metal.assign(ring); slope.assign(vec2(noise(p.xz.mul(16)), noise(p.xz.mul(16).add(9))).mul(0.03));
  }).Else(() => { metal.assign(0); });
  // what the broom misses gathers against the walls and round the posts
  const swept = noise(p.xz.mul(2.6)).mul(0.13).add(noise(p.xz.mul(9)).mul(0.06)), grime = fade(0.0, 0.34, lies.y.add(swept)).mul(0.85).add(fade(0.1, 1.2, lies.y.add(swept.mul(3))).mul(0.25)).toVar();
  c.mulAssign(mix(vec3(1), vec3(0.42, 0.36, 0.28), grime.mul(noise(p.xz.mul(34)).mul(0.25).mul(near).add(0.85)))); rough.assign(mix(rough, 0.9, grime.mul(wet.oneMinus()).mul(0.6)));
  // arrises eased by feet, and flags that settled a little askew
  const roll = (d) => sign(d).mul(fade(0.003, 0.013, abs(d))).mul(0.34).mul(fade(0.004, 0.016, pixel)); // (gone before it is finer than a pixel, or it glints in dashes)
  slope.addAssign(vec2(roll(to.x), roll(to.y)).add(vec2(own(id, 6), own(id, 7)).sub(0.5).mul(0.028)));
  slope.mulAssign(float(1).sub(wet.mul(0.86)));
  bump.assign(normalize(vec3(T.x.mul(slope.x).sub(T.y.mul(slope.y)), 1, T.y.mul(slope.x).add(T.x.mul(slope.y)))));
  extra.assign(vec3(0));
  if (mirrors) If(wet.greaterThan(0.05), () => {
    // sharp in standing water, smeared by the grain of stone that is only damp
    const ruffle = vec2(noise(p.xz.mul(9)), noise(p.xz.mul(9).add(40))).mul(0.35).add(vec2(noise(p.xz.mul(150)), noise(p.xz.mul(150).add(40))).mul(0.65)).mul(mix(float(0.016), float(0.0025), smoothstep(0.4, 0.95, wet))), sharp = smoothstep(0.70, 1.0, wet), blur = mix(float(4.4), float(0.4), sharp), drawn = mix(float(0.034), float(0.002), sharp), room = vec3(0).toVar();
    const drawnOut = (mirror) => () => { for (const [k, w] of [[-1.5, 0.16], [-0.5, 0.34], [0.5, 0.34], [1.5, 0.16]]) room.addAssign(mirror.sample(clamp(screenUV.flipX().add(ruffle).add(vec2(0, drawn.mul(k))), 0.001, 0.999)).level(blur).rgb.mul(w)); };
    If(p.y.greaterThan(-1), drawnOut(mirrors.upper)).Else(drawnOut(mirrors.lower));
    const facing = clamp(normalize(cameraPosition.sub(p)).y, 0, 1);
    extra.assign(room.mul(float(0.022).add(pow(float(1).sub(facing), 4.4).mul(0.9))).mul(wet));
  });
  return vec4(c, rough);
}), { glows: true, ...params });

// ---------------------------------------------------------------------------------------------- glazed tile

/** Green tiles under thick glaze, in gold grout. `size`: metres; `drowned`: the pools' own, whose light pool-light.js throws. */
export const glazedTile = (size = 0.1, { drowned = false, name = 'M_Glazed_Tile' } = {}) => finish(drowned ? 'M_Emerald_Tile' : name, Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.003, 0.014, pixel), mid = fade(size * 0.10, size * 0.4, pixel);
  const g = s.xy.div(size), cell = floor(g), q = fract(g).sub(0.5), id = hash2(cell.add(s.z.mul(7.3))), h = hash2(cell.add(31.7));
  const d = vec2(0.5).sub(abs(q)).mul(size), gap = min(d.x, d.y), aa = max(pixel.mul(0.7), 0.0008), JOINT = size * 0.022 + 0.0006;
  const face = mix(smoothstep(float(JOINT).sub(aa), float(JOINT).add(aa), gap), 0.92, smoothstep(size * 0.16, size * 0.6, pixel)).toVar();
  // the glaze pools: deep in the middle of a tile, thin and bright at its edges, and no two firings alike
  const cloud = noise(p.mul(9)).mul(0.5).add(noise(p.mul(31)).mul(0.3).mul(near)), pool = smoothstep(0, size * 0.34, gap);
  const c = mix(vec3(0.010, 0.088, 0.062), vec3(0.028, 0.215, 0.148), clamp(id.mul(0.85).add(cloud.mul(0.35)), 0, 1)).toVar();
  c.assign(mix(c, vec3(0.012, 0.150, 0.150), smoothstep(0.78, 0.96, h).mul(0.7)));
  c.mulAssign(mix(float(1.5), float(0.94), pool)); if (drowned) c.mulAssign(1.7);
  // crazing: hair cracks that caught the dirt
  const craze = fade(0.0, 0.022, abs(noise(p.mul(26).add(id.mul(9))))).mul(step(0.55, h)).mul(near);
  c.mulAssign(float(1).sub(craze.mul(0.35)));
  const film = smoothstep(0.1, 0.7, noise(p.mul(1.7)).add(noise(p.mul(6)).mul(0.5))); // lime left by drying water
  if (!drowned) c.assign(mix(c, vec3(0.30, 0.33, 0.28), film.mul(0.10)));
  const grout = vec3(0.47, 0.36, 0.185).mul(noise(p.mul(43)).mul(0.25).add(noise(p.mul(2.2)).mul(0.35)).add(0.95));
  const slope = sign(q).mul(fade(JOINT, size * 0.16, d)).mul(0.42).mul(mid).add(vec2(id, h).sub(0.5).mul(0.05)).add(vec2(noise(p.mul(19)), noise(p.mul(19).add(9))).mul(0.035).mul(mid)).mul(face);
  bump.assign(leaning(N, slope, s.xy)); metal.assign(0);
  return vec4(mix(grout, c, face), mix(float(0.75), float(0.09).add(film.mul(drowned ? 0 : 0.16)).add(craze.mul(0.2)), face));
}));

// ---------------------------------------------------------------------------------------------- metals

/** Cast iron in deep green gloss paint, chipped to rust where water sits. `flat` skips the scan, for thin bars. */
export const paintedIron = (maps, { thin = false } = {}) => finish(thin ? 'M_Iron_Bars' : 'M_Iron_Green', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.003, 0.014, pixel);
  const cloud = noise(p.mul(2.1)).mul(0.6).add(noise(p.mul(9)).mul(0.4)), runs = noise(vec3(p.x.mul(8), p.y.mul(0.7), p.z.mul(8)));
  const c = mix(vec3(0.0085, 0.048, 0.034), vec3(0.021, 0.098, 0.068), clamp(cloud.mul(0.6).add(0.45), 0, 1)).toVar();
  c.mulAssign(float(1).add(clamp(s.w, 0, 1).mul(0.45)));
  const rough = float(0.30).add(cloud.mul(0.07)).toVar(), slope = vec2(0).toVar();
  if (!thin) {
    const at = s.xy.mul(1.15).add(vec2(own(s.z, 0), own(s.z, 1)).mul(7)), k = texture(maps.color, at).rgb, r = texture(maps.normal, at).toVar();
    // the scan is a wreck: only its deepest scabs, and those in patches, in corners and along edges
    const rust = smoothstep(0.58, 0.86, r.z).mul(smoothstep(0.34, 0.72, noise(p.mul(1.4).add(own(s.z, 2).mul(9))).add(runs.mul(0.4)).add(abs(s.w).mul(0.26)).sub(0.05))).toVar();
    c.mulAssign(dot(k, vec3(0.3, 0.6, 0.1)).div(0.125).clamp(0.5, 1.6).mul(0.35).add(0.65).mul(float(1).sub(rust)).add(rust));
    c.assign(mix(c, k.mul(vec3(0.34, 0.25, 0.22)).add(vec3(0.010, 0.005, 0.002)), rust.mul(0.86)));
    rough.assign(mix(rough.add(r.z.sub(0.4).mul(0.2)), 0.86, rust)); slope.assign(r.xy.mul(2).sub(1).mul(vec2(1, -1)).mul(mix(float(0.35), float(1.0), rust)).mul(near));
  }
  // hollows hold grime and a bloom of verdigris from the brass above
  const hollow = clamp(s.w.negate(), 0, 1);
  c.mulAssign(float(1).sub(hollow.mul(0.45)));
  c.assign(mix(c, vec3(0.115, 0.215, 0.170), smoothstep(0.30, 0.85, runs.add(noise(p.mul(5)).mul(0.4))).mul(0.30)));
  bump.assign(leaning(N, slope.add(vec2(noise(p.mul(27)), noise(p.mul(27).add(9))).mul(0.035).mul(near)), s.xy)); metal.assign(0);
  return vec4(c, clamp(rough.add(hollow.mul(0.3)), 0.16, 0.95));
}));

/** Brass handled for years: bright on every edge, brown in the hollows, green where water has run. */
export const agedBrass = (tint = [0.80, 0.545, 0.215], name = 'M_Brass_Aged', { handled = false } = {}) => finish(name, Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.003, 0.014, pixel), mid = fade(0.006, 0.022, pixel); // what is finer than a pixel is not drawn: it would glitter like foil
  const cloud = noise(p.mul(4.3)).mul(0.6).add(noise(p.mul(17)).mul(0.4).mul(mid)), hollow = clamp(s.w.negate(), 0, 1), arris = handled ? turned() : clamp(s.w, 0, 1);
  const runs = noise(vec3(p.x.mul(12), p.y.mul(0.9), p.z.mul(12))).mul(mid.mul(0.8).add(0.2)), old = clamp(cloud.mul(0.26).add(0.30).add(hollow.mul(0.6)).sub(arris.mul(0.5)), 0, 1).toVar();
  const c = mix(vec3(...tint), vec3(...tint).mul(vec3(0.46, 0.37, 0.27)), old).toVar();
  const green = smoothstep(0.55, 1.05, runs.mul(0.7).add(hollow.mul(0.55)).add(noise(p.mul(2.4).add(9)).mul(0.5)).add(noise(p.mul(31)).mul(0.22).mul(mid))).toVar();
  c.assign(mix(c, mix(vec3(0.045, 0.105, 0.080), vec3(0.090, 0.205, 0.160), noise(p.mul(19)).mul(0.5).add(0.5)), green.mul(0.75)));
  const scratch = pow(abs(noise(vec3(p.x.mul(9), p.y.mul(140), p.z.mul(9)))), 0.5).mul(near);
  if (handled) { // fingers leave dull brown spots, and thumbs rub them off again
    const spot = smoothstep(0.24, 0.50, noise(p.mul(61)).mul(0.6).add(noise(p.mul(23).add(5)).mul(0.6))).mul(fade(0.0015, 0.006, pixel)).mul(float(1).sub(arris));
    c.mulAssign(mix(vec3(1), vec3(0.52, 0.42, 0.33), spot.mul(0.6))); old.assign(clamp(old.add(spot.mul(0.5)), 0, 1));
  }
  bump.assign(leaning(N, vec2(noise(p.mul(13)), noise(p.mul(13).add(9))).mul(0.05).mul(near), s.xy)); metal.assign(float(1).sub(green.mul(0.8)));
  return vec4(c, clamp(mix(float(0.20), float(0.46), old).add(scratch.mul(0.08)).add(green.mul(0.35)), 0.12, 0.9));
}));

/** Wrought and cast iron, blacked with oil: hammer marks, rust in freckles, bare metal where it is gripped. */
export const blackIron = () => finish('M_Iron_Black', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.002, 0.009, pixel), cloud = noise(p.mul(5)).mul(0.6).add(noise(p.mul(19)).mul(0.4));
  const rust = smoothstep(0.20, 0.52, noise(p.mul(37)).mul(0.55).add(noise(p.mul(6.1).add(3)).mul(0.60)).add(noise(p.mul(120)).mul(0.20).mul(near))).toVar(), bare = turned().mul(smoothstep(-0.25, 0.35, noise(p.mul(41)))).toVar();
  const c = mix(vec3(0.020, 0.019, 0.019), vec3(0.042, 0.038, 0.035), cloud.mul(0.5).add(0.5)).toVar();
  c.assign(mix(c, mix(vec3(0.050, 0.017, 0.006), vec3(0.165, 0.058, 0.017), noise(p.mul(83)).mul(0.5).add(0.5)), rust.mul(0.72))); c.assign(mix(c, vec3(0.33, 0.31, 0.285), bare.mul(0.7)));
  bump.assign(leaning(N, vec2(noise(p.mul(24)), noise(p.mul(24).add(9))).mul(0.20).add(vec2(noise(p.mul(110)), noise(p.mul(110).add(9))).mul(0.12).mul(near)), s.xy)); metal.assign(mix(float(0.70), float(0.10), rust).max(bare.mul(0.9)));
  return vec4(c, clamp(float(0.50).add(cloud.mul(0.10)).add(rust.mul(0.32)).sub(bare.mul(0.20)), 0.2, 0.95));
}));

/** Glazed clay in `tone`: the glaze breaks thin and brown on every lip, crazes, and is specked with iron. `steel`: enamel on
 * sheet steel, chipped black and rusty there instead. `outdoors`: dust and moss lie on it. */
export const glazedWare = (name, tone, { steel = false, outdoors = false, specks = 0.6 } = {}) => finish(name, Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.0008, 0.004, pixel), cloud = noise(p.mul(13)).mul(0.6).add(noise(p.mul(47)).mul(0.4));
  const lip = turned().mul(smoothstep(steel ? 0.0 : -0.6, steel ? 0.2 : 0.3, noise(p.mul(steel ? 90 : 33)))).toVar(), speck = smoothstep(0.52, 0.60, noise(p.mul(210)).add(noise(p.mul(31)).mul(0.2))).mul(near), craze = fade(0.0, 0.03, abs(noise(p.mul(95).add(own(s.z, 1).mul(9))))).mul(smoothstep(-0.1, 0.4, noise(p.mul(17)))).mul(near);
  const c = vec3(...tone).mul(cloud.mul(0.16).add(own(s.z, 0).mul(0.16)).add(0.94)).toVar();
  c.mulAssign(float(1).sub(craze.mul(0.28))); c.assign(mix(c, vec3(0.110, 0.060, 0.028), speck.mul(steel ? 0 : specks)));
  c.assign(mix(c, steel ? mix(vec3(0.016), vec3(0.110, 0.038, 0.013), smoothstep(0, 0.4, noise(p.mul(150)))) : vec3(...tone).mul(vec3(0.62, 0.42, 0.26)).add(vec3(0.050, 0.022, 0.008)), lip.mul(steel ? 0.95 : 0.7)));
  const dust = float(0).toVar();
  if (outdoors) { const moss = mossGrowth().toVar(); dust.assign(smoothstep(-0.2, 0.6, noise(p.mul(7)).add(noise(p.mul(23)).mul(0.5))).mul(clamp(N.y, 0, 1))); c.assign(mix(c, vec3(0.105, 0.085, 0.055), dust.mul(0.45))); c.assign(mix(c, moss.xyz, moss.w.mul(0.35))); }
  bump.assign(leaning(N, vec2(noise(p.mul(29)), noise(p.mul(29).add(9))).mul(0.045), s.xy)); metal.assign(0);
  return vec4(c, clamp(float(0.17).add(cloud.mul(0.05)).add(lip.mul(steel ? 0.6 : 0.25)).add(dust.mul(0.4)), 0.12, 0.9));
}));

// ---------------------------------------------------------------------------------------------- wood, rock, paper

/** Planed timber, its grain along the piece. `tone`: its colour; `gloss`: how much oil is left on it. */
export const timber = (maps, tone = [0.235, 0.098, 0.040], { gloss = 0.4, name = 'M_Cedar', handled = false } = {}) => finish(name, Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.003, 0.014, pixelSize());
  const fine = handled ? 1.9 : 1, at = vec2(s.x.mul(0.55 * fine).add(own(s.z, 0).mul(5)), s.y.mul(1.9 * fine).add(own(s.z, 1).mul(7))), k = texture(maps.color, at).rgb, r = texture(maps.normal, at).xy.mul(2).sub(1);
  const c = k.mul(over('wood-grain', tone)).toVar();
  c.assign(mix(vec3(...tone), c, handled ? 1.0 : 0.62)); c.mulAssign(own(s.z, 2).mul(0.46).add(0.76)); c.mulAssign(mix(vec3(1.08, 0.98, 0.90), vec3(0.94, 1.0, 1.05), own(s.z, 3)));
  const grime = smoothstep(-0.2, 0.7, noise(p.mul(1.9)).add(noise(p.mul(8)).mul(0.4)));
  c.mulAssign(mix(vec3(1.05), vec3(0.62, 0.58, 0.54), grime.mul(0.6)));
  c.mulAssign(float(1).add(clamp(s.w, 0, 1).mul(0.28)).sub(clamp(s.w.negate(), 0, 1).mul(0.5)));
  const rubbed = float(0).toVar();
  if (handled) { // the oil is worn off its arrises, and knocks and grit have marked it
    const chew = noise(p.mul(47)).mul(0.5).add(noise(p.mul(11)).mul(0.5)), nick = smoothstep(0.40, 0.56, noise(vec3(s.x.mul(26), s.y.mul(190), s.z)).add(noise(p.mul(3.3)).mul(0.35))).mul(near);
    // a year's growth pales, darkens and stops short: lines millimetres apart that wander as the trunk did, with pores along them
    const drift = noise(vec3(s.x.mul(1.1), s.y.mul(4.5), s.z.mul(5))).mul(9).add(noise(vec3(s.x.mul(4.3), s.y.mul(13), s.z.mul(5).add(3))).mul(1.6)), age = fract(s.y.mul(105).add(drift)), line = pow(age, 3).mul(fade(0.94, 1.0, age));
    const seen = fade(0.0007, 0.0034, pixelSize()), pore = smoothstep(0.16, 0.44, noise(vec3(s.x.mul(9), s.y.mul(330), s.z.mul(3)))).mul(fade(0.0005, 0.0024, pixelSize())), broad = noise(vec3(s.x.mul(1.3), s.y.mul(12), s.z.mul(5).add(7)));
    c.mulAssign(broad.mul(0.36).add(1.12).mul(float(1).sub(mix(float(0.13), line.mul(0.58), seen))).mul(float(1).sub(pore.mul(0.34))));
    rubbed.assign(turned().mul(smoothstep(-0.35, 0.30, chew)));
    c.assign(mix(c, vec3(...tone).mul(vec3(1.7, 1.9, 2.2)).add(vec3(0.045, 0.034, 0.024)), rubbed.mul(0.62))); c.mulAssign(float(1).sub(nick.mul(0.34)));
    // splashed and scuffed where it stands on the floor
    const foot = p.y.sub(select(p.y.lessThan(-1), float(-2.1), float(0))); c.assign(mix(c, vec3(0.150, 0.118, 0.080), fade(0.0, 0.22, foot.add(chew.mul(0.10))).mul(step(-0.02, foot)).mul(0.42)));
  }
  // boards out over the sea go silver where sun and salt reach them, each at its own pace, and are trodden darker down the middle
  const sea = smoothstep(18.6, 19.1, p.z), up = clamp(N.y, 0, 1), bleached = sea.mul(clamp(noise(p.mul(vec3(1.3, 1, 5))).mul(0.5).add(own(s.z, 4).mul(0.5)).add(up.mul(0.42)).add(0.02), 0, 0.88)).toVar();
  const lines = noise(vec3(s.x.mul(2.2), s.y.mul(120), own(s.z, 5).mul(30))).mul(near);
  c.assign(mix(c, vec3(0.300, 0.272, 0.236).mul(own(s.z, 6).mul(0.5).add(0.62)).mul(lines.mul(0.34).add(1)), bleached)); c.mulAssign(float(1).sub(fade(0.15, 0.75, abs(p.x.add(3.8)).add(noise(p.mul(2.3)).mul(0.25))).mul(up).mul(sea).mul(0.20)));
  c.mulAssign(mix(vec3(1), vec3(0.50, 0.47, 0.45), smoothstep(0.30, 0.62, noise(p.mul(3.1).add(4))).mul(up).mul(sea).mul(0.55))); // still damp in places
  // what stands in the sea is black with wet at the waterline and green below it
  const tide = fade(-3.72, -3.42, p.y.add(noise(p.mul(vec3(9, 2, 9))).mul(0.16))).toVar(), slime = fade(-3.98, -3.72, p.y.add(noise(p.mul(14)).mul(0.14)));
  c.mulAssign(mix(vec3(1), vec3(0.30, 0.29, 0.29), tide)); c.assign(mix(c, vec3(0.030, 0.042, 0.012), slime.mul(0.8)));
  bump.assign(leaning(N, r.mul(0.45).mul(near), s.xy)); metal.assign(0);
  return vec4(c, clamp(float(0.78).sub(gloss * 0.42).add(grime.mul(0.16)).add(rubbed.mul(0.22)).sub(tide.mul(0.38)), 0.14, 0.95));
}));

/** Boulders: the scan laid on from three sides, moss on top, black and slick at the tide. */
export function seaRock(maps) {
  const uTime = uniform(0);
  const mat = finish('M_Shore_Boulders', Fn(() => {
    const p = positionWorld, N = normalize(normalWorldGeometry), id = stuff().z, pixel = pixelSize(), w = pow(abs(N), vec3(5)).toVar(); w.divAssign(w.x.add(w.y).add(w.z));
    const q = p.mul(0.42).add(own(id, 0).mul(3)), [ux, uy, uz] = [q.zy, q.xz, q.xy];
    const k = texture(maps.color, ux).rgb.mul(w.x).add(texture(maps.color, uy).rgb.mul(w.y)).add(texture(maps.color, uz).rgb.mul(w.z));
    const [rx, ry, rz] = [ux, uy, uz].map((u) => texture(maps.normal, u)), sl = (r) => r.xy.mul(2).sub(1), grain = noise(p.mul(17)), broad = noise(p.mul(1.1)).mul(0.6).add(noise(p.mul(4.1)).mul(0.4));
    const c = k.mul(over('boulder', [0.255, 0.232, 0.205])).mul(own(id, 1).mul(0.45).add(0.72)).toVar();
    c.assign(mix(c, c.mul(vec3(1.25, 0.88, 0.66)), smoothstep(0.1, 0.6, broad).mul(0.5))); c.mulAssign(broad.mul(0.35).add(1));
    const moss = mossGrowth().toVar(), line = p.y.add(noise(p.xz.mul(0.7)).mul(0.22)).add(grain.mul(0.08)).add(sin(uTime.mul(0.9).add(p.x.mul(0.35)).add(p.z.mul(0.28))).mul(0.05));
    c.assign(mix(c, moss.xyz, moss.w.mul(smoothstep(-3.7, -2.8, line)).mul(0.95)));
    c.assign(mix(c, vec3(0.38, 0.36, 0.31), smoothstep(-3.88, -3.80, line).mul(fade(-3.74, -3.50, line)).mul(smoothstep(0.10, 0.38, noise(p.mul(46)).add(noise(p.mul(4.3)).mul(0.7)))).mul(0.55)));
    const soaked = fade(-3.92, -3.70, line).toVar(), rain = rainOn(p).mul(smoothstep(0.1, 0.7, N.y).mul(0.6).add(0.3));
    c.assign(mix(c, mix(c.mul(0.30), vec3(0.022, 0.030, 0.012), smoothstep(-0.1, 0.5, grain).mul(0.6)), soaked)); c.mulAssign(float(1).sub(rain.mul(0.4)));
    const lean = vec3(0, sl(rx).y.negate(), sl(rx).x).mul(w.x).add(vec3(sl(ry).x, 0, sl(ry).y.negate()).mul(w.y)).add(vec3(sl(rz).x, sl(rz).y.negate(), 0).mul(w.z));
    bump.assign(normalize(N.add(lean.mul(1.3).mul(fade(0.006, 0.04, pixel))))); metal.assign(0);
    const r = rx.z.mul(w.x).add(ry.z.mul(w.y)).add(rz.z.mul(w.z));
    return vec4(c, mix(clamp(r.mul(0.6).add(0.4), 0.45, 0.98), 0.2, max(soaked, rain)));
  }));
  return { mat, uTime };
}

/** Bark: the scan runs up the wood (`stuff`: where in the picture, the tree's number, metres above its foot). The maples' (20 and
 * on) is tighter and greyer; lichen spots it all, and moss climbs from the ground on the damp side. */
export const barkSkin = (maps) => finish('M_Tree_Bark', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.003, 0.02, pixel), maple = step(19.5, s.z);
  const k = texture(maps.color, s.xy).rgb, r = texture(maps.normal, s.xy), broad = noise(p.mul(1.3).add(s.z)).mul(0.6).add(noise(p.mul(4.7)).mul(0.4)), deep = fade(0.30, 0.62, r.z);
  const c = k.mul(mix(over('bark', [0.190, 0.150, 0.112]), over('bark', [0.150, 0.122, 0.100]), maple)).mul(broad.mul(0.55).add(1)).toVar();
  c.mulAssign(float(1).sub(deep.mul(0.55)));
  const spot = noise(p.mul(vec3(19, 13, 19)).add(s.z.mul(3))).mul(0.75).add(noise(p.mul(2.1).add(9)).mul(0.6)), crust = smoothstep(0.26, 0.52, spot.add(noise(p.mul(61)).mul(0.12).mul(near)));
  c.assign(mix(c, mix(vec3(0.225, 0.250, 0.190), vec3(0.330, 0.330, 0.270), noise(p.mul(23)).mul(0.5).add(0.5)), crust.mul(0.45).mul(float(1).sub(deep.mul(0.7)))));
  const damp = N.z.mul(-0.35).add(N.y.mul(0.55)).add(N.x.mul(-0.12)), climb = exp2(s.w.mul(-1.5)).mul(1.15).add(damp.mul(0.75)).add(broad.mul(0.55)).add(deep.mul(0.22)).sub(0.62), fur = noise(p.mul(90)).mul(near);
  const moss = smoothstep(0.02, 0.34, climb.add(fur.mul(0.16))).toVar();
  c.assign(mix(c, mix(vec3(0.030, 0.052, 0.012), vec3(0.092, 0.128, 0.026), fur.mul(0.5).add(broad.mul(0.3)).add(0.42)), moss.mul(0.90)));
  const rain = rainOn(p).mul(0.6); c.mulAssign(float(1).sub(rain.mul(0.45)));
  bump.assign(leaning(N, r.xy.mul(2).sub(1).mul(float(1.5).sub(moss.mul(1.0))).add(vec2(fur, noise(p.mul(90).add(7)).mul(near)).mul(moss).mul(0.5)).mul(fade(0.008, 0.05, pixel)), s.xy)); metal.assign(0);
  return vec4(c, mix(float(0.92), float(0.40), rain));
}));

/** Damp garden soil under bark and leaf crumbs. */
export const soil = (name = 'M_Garden_Soil', [dark, light, chip] = [[0.018, 0.011, 0.006], [0.078, 0.050, 0.028], [0.150, 0.085, 0.042]]) => finish(name, Fn(() => {
  const p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.003, 0.016, pixelSize()), clod = noise(p.mul(13)).mul(0.5).add(noise(p.mul(37)).mul(0.35)).add(noise(p.mul(97)).mul(0.3).mul(near));
  const chips = smoothstep(0.30, 0.42, noise(p.mul(vec3(31, 31, 64)))).mul(near);
  const c = mix(mix(vec3(...dark), vec3(...light), clamp(clod.mul(0.8).add(0.45), 0, 1)), vec3(...chip), chips.mul(0.6));
  bump.assign(normalize(N.add(vec3(noise(p.mul(29)), 0, noise(p.mul(29).add(9))).mul(0.7)).add(vec3(noise(p.mul(80)), 0, noise(p.mul(80).add(9))).mul(0.6).mul(near)))); metal.assign(0);
  return vec4(c, 0.95);
}));

/** Glazed roof tiles, each its own firing: the glaze pools deep in the hollows and breaks to brown on the lips. */
export const glazedRoof = () => finish('M_Roof_Tiles', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.004, 0.02, pixelSize()), h = own(s.z, 0), h2 = own(s.z, 1), h3 = own(s.z, 2);
  const cloud = noise(p.mul(11)).mul(0.6).add(noise(p.mul(37)).mul(0.4).mul(near)), hollow = clamp(s.w.negate(), 0, 1), lip = clamp(s.w, 0, 1);
  const c = mix(vec3(0.0060, 0.050, 0.036), vec3(0.022, 0.128, 0.088), clamp(h.mul(0.75).add(cloud.mul(0.4)).add(0.12), 0, 1)).toVar();
  c.assign(mix(c, vec3(0.009, 0.076, 0.088), smoothstep(0.80, 0.95, h2).mul(0.55))); c.assign(mix(c, vec3(0.045, 0.092, 0.036), smoothstep(0.86, 0.98, h3).mul(0.55)));
  const foot = abs(s.y.div(0.1134).sub(1)); // 0 on a roll's crown, 1 at its feet
  c.mulAssign(select(s.w.lessThan(0), float(0.34), mix(float(1), 0.36, smoothstep(0.45, 1.0, foot)))); // little light gets down between the rolls
  c.assign(mix(c, vec3(0.120, 0.075, 0.034), lip.mul(cloud.mul(0.5).add(0.55)).mul(0.65)));
  // dust and leaf-mould settle in the hollow tiles, moss where they stay damp
  const silt = hollow.mul(smoothstep(-0.25, 0.65, noise(p.mul(2.1)).add(noise(p.mul(9)).mul(0.5)))).toVar(), moss = mossGrowth().toVar();
  c.assign(mix(c, vec3(0.105, 0.085, 0.055), silt.mul(0.55))); c.assign(mix(c, moss.xyz, moss.w.mul(clamp(hollow.add(0.12), 0, 1)).mul(0.75)));
  const wet = rainOn(p.add(vec3(0, 9, 0))).mul(0.6);
  bump.assign(leaning(N, vec2(noise(p.mul(17)), noise(p.mul(17).add(9))).mul(0.05).add(vec2(h, h2).sub(0.5).mul(0.05)), s.xy)); metal.assign(0);
  return vec4(c, mix(float(0.17).add(h3.mul(0.12)).add(silt.mul(0.55)).add(moss.w.mul(0.3)), 0.10, wet));
}), { lamps: false });

/** Lime plaster, trowelled by hand and stained a little under its beams. */
export const limePlaster = () => finish('M_Lime_Plaster', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.003, 0.014, pixelSize());
  const cloud = noise(p.mul(1.7)).mul(0.6).add(noise(p.mul(6)).mul(0.4)), straw = smoothstep(0.42, 0.52, noise(vec3(p.x.add(p.z).mul(26), p.y.mul(120), 3))).mul(near);
  const c = mix(vec3(0.60, 0.455, 0.290), vec3(0.76, 0.620, 0.420), cloud.mul(0.5).add(0.5)).toVar();
  c.mulAssign(float(1).sub(straw.mul(0.22))); c.mulAssign(mix(float(1), 0.72, smoothstep(0.1, 0.7, noise(vec3(p.x.mul(7), p.y.mul(0.8), p.z.mul(7)))).mul(0.6)));
  bump.assign(leaning(N, vec2(noise(p.mul(vec3(5, 9, 5))), noise(p.mul(vec3(5, 9, 5)).add(9))).mul(0.07).add(vec2(noise(p.mul(41)), noise(p.mul(41).add(9))).mul(0.07).mul(near)), s.xy)); metal.assign(0);
  return vec4(c, 0.88);
}));

/** Mulberry paper on a screen: long fibres, and by night the lamplit room behind it. Its glow is set by the hour (LAMP_GLOW). */
export function screenPaper() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Shoji_Glow', color: 0xe6dfd0, emissive: 0xffa95a, emissiveIntensity: 4.2, roughness: 0.92, side: THREE.DoubleSide });
  const s = stuff(), p = positionWorld, near = fade(0.003, 0.012, pixelSize());
  const fibre = smoothstep(0.34, 0.46, abs(noise(vec3(s.x.mul(9).add(noise(s.xy.mul(7)).mul(2)), s.y.mul(70), s.z)))).mul(near), cloud = noise(vec3(s.xy.mul(3.1), s.z)).mul(0.10).add(noise(vec3(s.xy.mul(23), s.z)).mul(0.05));
  const paper = cloud.add(0.97).sub(fibre.mul(0.10));
  m.colorNode = vec3(0.78, 0.665, 0.480).mul(paper);
  // a lamp stands low in the room; the paper is brightest across from it
  const room = fade(0.2, 4.2, length(p.sub(vec3(-14.3, 1.5, -2.6)).mul(vec3(0.55, 1.2, 0.42)))).mul(0.75).add(0.35);
  // by day it is the garden's light that comes through to those inside, with the shade of leaves stirring on it
  const e = cameraPosition, indoors = step(abs(e.x.add(14.325)), 2.98).mul(step(abs(e.z.add(3.175)), 5.86)).mul(step(e.y, 4));
  const leaves = smoothstep(-0.10, 0.42, noise(vec3(p.x.add(p.z).mul(1.9), p.y.mul(1.9), breathing.mul(0.10))).add(noise(vec3(p.x.add(p.z).mul(6.5), p.y.mul(6.5), breathing.mul(0.17))).mul(0.45))).mul(smoothstep(1.0, 2.8, p.y).mul(0.42).add(0.10));
  m.emissiveNode = materialEmissive.mul(paper).mul(room).add(vec3(0.72, 0.80, 0.84).mul(paper).mul(leaves.oneMinus()).mul(uStylizedNight.oneMinus()).mul(indoors).mul(0.95));
  m.userData.weathered = true;
  return m;
}

/** The door curtain: green homespun dyed around its marks, a duck in its bath steam and waves along the hems. `stuff`: metres
 * from a panel's middle, and which panel. */
export const doorCurtain = () => finish('M_Noren', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.0005, 0.0013, pixel), aa = max(pixel, 0.0012), q = s.xy;
  const ell = (x, y, a, b, t = 0) => { const c = Math.cos(t), k = Math.sin(t), d = q.sub(vec2(x, y)), e = vec2(d.x.mul(c).add(d.y.mul(k)).div(a), d.y.mul(c).sub(d.x.mul(k)).div(b)), l = length(e); return l.sub(1).mul(Math.min(a, b)); };
  const mark = fade(aa.negate(), aa, min(min(ell(0.03, -0.155, 0.150, 0.088), ell(0.150, -0.105, 0.062, 0.036, 0.7)), min(ell(-0.075, -0.045, 0.066, 0.064), ell(-0.152, -0.058, 0.040, 0.016, 0.15)))).toVar();
  mark.mulAssign(float(1).sub(fade(aa.negate(), aa, abs(ell(0.055, -0.140, 0.075, 0.042, 0.25)).sub(0.0035)))); mark.mulAssign(float(1).sub(fade(aa.negate(), aa, ell(-0.092, -0.030, 0.009, 0.009))));
  for (const [x, y0, y1] of [[-0.075, 0.055, 0.215], [-0.005, 0.040, 0.250], [0.065, 0.055, 0.215]]) { const wave = q.x.sub(x).sub(sin(q.y.sub(y0).mul(38)).mul(0.014)), body = smoothstep(y0, y0 + 0.03, q.y).mul(fade(y1 - 0.05, y1, q.y)); mark.assign(max(mark, fade(aa.negate(), aa, abs(wave).sub(body.mul(0.0085))).mul(step(0.05, body)))); }
  // waves: rows of nested arcs, over the hems of the outer panels
  const cell = 0.115, row = floor(q.y.add(0.43).div(cell * 0.42)), x = fract(q.x.div(cell).add(mod(row, 2).mul(0.5))).sub(0.5).mul(cell), y = q.y.add(0.43).sub(row.mul(cell * 0.42)), r = length(vec2(x, y));
  const arcs = fade(aa.negate(), aa, abs(mod(r, 0.0155).sub(0.0078)).sub(0.0030)).mul(step(r, 0.056)).mul(step(row, 2.5)).mul(step(-0.42, q.y));
  const ink = select(abs(s.z.sub(1)).lessThan(0.5), mark, arcs.mul(select(s.z.greaterThan(5), float(0), float(1)))).toVar();
  const weft = sin(q.y.mul(2600)).mul(sin(q.x.mul(2600))).mul(near), slub = noise(vec3(q.x.mul(22), q.y.mul(300), s.z)).mul(0.10).add(noise(vec3(q.x.mul(300), q.y.mul(22), s.z)).mul(0.10)), fadeOut = smoothstep(-0.4, 0.6, noise(p.mul(2.3)).add(q.y.mul(0.8)));
  const dye = mix(vec3(0.0125, 0.082, 0.066), vec3(0.030, 0.150, 0.118), fadeOut).mul(slub.add(1));
  bump.assign(leaning(N, vec2(cos(q.x.mul(2600)), cos(q.y.mul(2600))).mul(0.14).mul(near), s.xy)); metal.assign(0);
  return vec4(mix(dye, vec3(0.70, 0.585, 0.395).mul(slub.mul(1.4).add(0.95)), ink.mul(0.93)).mul(weft.mul(0.10).add(1)), 0.90);
}), { side: THREE.DoubleSide });

/** Terracotta, thrown and fired, with the bloom of salts that water leaves and green at its foot. */
export const terracotta = (maps) => finish('M_Terracotta_Pots', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.003, 0.014, pixelSize()), at = s.xy.mul(0.9).add(own(s.z, 0));
  const k = texture(maps.color, at).rgb, r = texture(maps.normal, at).xy.mul(2).sub(1), cloud = noise(p.mul(2.7)).mul(0.6).add(noise(p.mul(9)).mul(0.4));
  const c = mix(vec3(0.400, 0.135, 0.056), k.mul(vec3(1.30, 1.02, 0.80)), 0.55).mul(own(s.z, 2).mul(0.12).add(0.92)).toVar();
  c.mulAssign(cloud.mul(0.30).add(1)); c.mulAssign(sin(s.y.mul(230)).mul(noise(p.mul(6)).mul(0.5).add(0.5)).mul(0.05).mul(near).add(1)); // throwing lines
  const salts = smoothstep(0.18, 0.62, noise(p.mul(vec3(3.1, 5.3, 3.1)).add(5)).add(noise(p.mul(21)).mul(0.35))).toVar();
  c.assign(mix(c, vec3(0.62, 0.47, 0.36), salts.mul(0.42))); c.mulAssign(float(1).sub(clamp(s.w.negate(), 0, 1).mul(0.45)).add(clamp(s.w, 0, 1).mul(0.10)));
  const moss = mossGrowth().toVar(); c.assign(mix(c, moss.xyz, moss.w.mul(0.45)));
  bump.assign(leaning(N, r.mul(0.35).mul(near).add(vec2(noise(p.mul(31)), noise(p.mul(31).add(9))).mul(0.06).mul(near)), s.xy)); metal.assign(0);
  return vec4(c, mix(float(0.70), 0.90, salts));
}));

/** Green canvas, sun-faded on top, its weave seen from near. */
export const cushionCloth = () => finish('M_Cushions', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.0006, 0.0017, pixelSize()), q = s.xy, w = float(1900);
  const slub = noise(vec3(q.x.mul(30), q.y.mul(420), s.z)).add(noise(vec3(q.x.mul(420), q.y.mul(30), s.z))).mul(0.12), faded = smoothstep(0.2, 0.9, N.y).mul(noise(p.mul(3)).mul(0.4).add(0.6));
  const c = mix(vec3(0.018, 0.092, 0.060), vec3(0.050, 0.170, 0.115), faded).mul(slub.add(1)).mul(sin(q.x.mul(w)).mul(sin(q.y.mul(w))).mul(0.14).mul(near).add(1));
  bump.assign(leaning(N, vec2(cos(q.x.mul(w)), cos(q.y.mul(w))).mul(0.18).mul(near).add(vec2(noise(p.mul(14)), noise(p.mul(14).add(9))).mul(0.10)), s.xy)); metal.assign(0);
  return vec4(c, 0.92);
}));

/** Laid straw cord: strands wound round it. */
export const rope = () => finish('M_Cord', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.001, 0.005, pixelSize()), lay = sin(s.x.mul(420).add(s.y.mul(260)));
  bump.assign(leaning(N, vec2(lay.mul(0.35).mul(near), 0), s.xy)); metal.assign(0);
  return vec4(vec3(0.50, 0.345, 0.160).mul(lay.mul(0.22).mul(near).add(noise(p.mul(40)).mul(0.25)).add(0.9)), 0.88);
}));

// ---------------------------------------------------------------------------------------------- the small goods

/** What a small painted, glazed or lacquered thing is made of: its `id` in the enamel heap. */
export const ENAMEL = { LACQUER: 0, TEAL: 1, SCARLET: 2, IVORY: 3, IRON: 4, CELADON: 5, MOSS: 6, NEEDLE: 7, BAMBOO: 8, YUZU: 9, EMBER: 10, PAPER: 11, BARK: 12, SASH: 13, LEAF: 14, PETAL: 15, LAMP: 16, PAINTS: 17 };
const COATS = [[0.010, 0.008, 0.008, 0.20], [0.022, 0.125, 0.120, 0.22], [0.420, 0.030, 0.016, 0.42], [0.720, 0.580, 0.370, 0.34], [0.022, 0.020, 0.019, 0.58], [0.075, 0.100, 0.066, 0.30], [0.060, 0.105, 0.016, 0.95], [0.026, 0.110, 0.018, 0.55],
  [0.330, 0.300, 0.062, 0.36], [0.800, 0.400, 0.012, 0.40], [0.040, 0.012, 0.006, 0.90], [0.700, 0.590, 0.410, 0.88], [0.085, 0.036, 0.018, 0.85], [0.013, 0.012, 0.012, 0.88], [0.030, 0.120, 0.022, 0.42], [0.850, 0.820, 0.740, 0.60], [0.760, 0.560, 0.280, 0.35],
  ...[0xf2d21b, 0xf08a1d, 0xe23b22, 0xc21f4e, 0xe77fa6, 0x7a3fa0, 0x3b3fa8, 0x1f6fc4, 0x2fb0c8, 0x17876b, 0x4aa83a, 0xa9bf2c, 0xa9672a, 0x5a3319, 0x24242a].map((c) => [...new THREE.Color(c).toArray(), 0.55])];

/** Lacquer, glaze, enamel paint, iron, moss and fruit: small things that differ by `stuff.z` alone (see ENAMEL). */
export function enamelled() {
  const coats = new THREE.DataTexture(new Uint16Array(COATS.flat().map((v) => THREE.DataUtils.toHalfFloat(v))), COATS.length, 1, THREE.RGBAFormat, THREE.HalfFloatType); coats.needsUpdate = true;
  return finish('M_Enamel', Fn(() => {
    const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.002, 0.010, pixelSize()), is = (n) => step(abs(s.z.sub(n)), 0.5);
    const coat = texture(coats, vec2(s.z.add(0.5).div(COATS.length), 0.5)).level(0).toVar(), cloud = noise(p.mul(19)).mul(0.6).add(noise(p.mul(57)).mul(0.4)), c = coat.xyz.toVar(), rough = coat.w.toVar();
    c.mulAssign(cloud.mul(0.16).add(1).add(clamp(s.w, 0, 1).mul(0.14)));
    // iron: cast skin, a little rust. bark: plates along the stem. moss: tufts. needles: pale at the tip. bamboo: fibres, dust at its rings.
    const iron = is(ENAMEL.IRON), bark = is(ENAMEL.BARK), moss = is(ENAMEL.MOSS), needle = is(ENAMEL.NEEDLE), cane = is(ENAMEL.BAMBOO), yuzu = is(ENAMEL.YUZU), sash = is(ENAMEL.SASH), paper = is(ENAMEL.PAPER), ember = is(ENAMEL.EMBER), lamp = is(ENAMEL.LAMP);
    c.assign(mix(c, vec3(0.105, 0.036, 0.013), iron.mul(smoothstep(0.25, 0.7, noise(p.mul(31)).add(cloud.mul(0.4)))).mul(0.5)));
    const plates = noise(vec3(s.x.mul(26), s.y.mul(90), 2)); c.mulAssign(mix(float(1), smoothstep(-0.5, 0.5, plates).mul(1.1).add(0.45), bark));
    c.mulAssign(mix(vec3(1), mix(vec3(0.45, 0.55, 0.45), vec3(1.7, 1.45, 1.1), noise(p.mul(83)).mul(0.5).add(0.5)), moss));
    c.mulAssign(mix(vec3(1), mix(vec3(0.42, 0.50, 0.40), vec3(3.6, 2.1, 1.6), s.y), needle));
    c.mulAssign(mix(vec3(1), mix(vec3(0.72, 0.80, 0.7), vec3(1.32, 1.12, 1.1), noise(vec3(s.x.mul(160), s.y.mul(5), 1)).mul(0.35).add(noise(p.mul(6)).mul(0.6)).add(0.5)), cane));
    c.mulAssign(mix(float(1), noise(p.mul(230)).mul(0.14).mul(near).add(1), yuzu));
    // the mats' black edge: small gold stars, woven in
    const cell = fract(s.xy.div(0.052).add(vec2(0, 0.5))).sub(0.5), a = atan(cell.y, cell.x), star = fade(0.0, 0.05, length(cell).sub(cos(a.mul(6)).mul(0.085).add(0.20))).mul(step(0.5, N.y));
    c.assign(mix(c, vec3(0.30, 0.185, 0.062), star.mul(sash).mul(near.mul(0.6).add(0.15))));
    const fibre = smoothstep(0.34, 0.46, abs(noise(vec3(s.x.mul(9).add(noise(s.xy.mul(7)).mul(2)), s.y.mul(70), 5)))); c.mulAssign(float(1).sub(fibre.mul(0.10).mul(paper)));
    extra.assign(vec3(1.9, 0.36, 0.045).mul(ember).mul(smoothstep(-0.15, 0.55, noise(p.mul(27)).add(noise(p.mul(90)).mul(0.4)))).add(vec3(1.0, 0.62, 0.24).mul(lamp).mul(uStylizedNight.mul(0.9).add(0.12))));
    const grain = moss.mul(0.6).add(bark.mul(0.5)).add(iron.mul(0.10)).add(yuzu.mul(0.16)).add(0.012);
    bump.assign(leaning(N, vec2(noise(p.mul(150)), noise(p.mul(150).add(9))).mul(grain).mul(near), s.xy)); metal.assign(iron.mul(0.25));
    return vec4(c, clamp(rough.add(cloud.mul(0.05)), 0.08, 0.98));
  }), { glows: true });
}

/** Woven rush: ribs across the mat, straw of many ages, the sheen that turns with the weave. */
export const rushMat = () => finish('M_Rush_Mat', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.0022, 0.0066, pixel), id = own(s.z, 1);
  const rib = s.x.mul(Math.PI * 2 / 0.0125), warp = cos(s.y.mul(Math.PI * 2 / 0.034).add(step(0, sin(rib)).mul(Math.PI))), stalk = floor(s.x.div(0.0125)), age = fract(sin(stalk.mul(12.9898).add(s.z)).mul(43758.5453)).mul(0.5).add(0.25);
  const worn = noise(p.mul(1.3)).mul(0.7), c = mix(vec3(0.330, 0.240, 0.090), vec3(0.480, 0.365, 0.155), worn.mul(0.35).add(0.5).add(id.sub(0.5).mul(0.35))).toVar();
  c.mulAssign(age.sub(0.5).mul(0.30).mul(fade(0.003, 0.012, pixel)).add(1)); c.mulAssign(cos(rib).mul(0.34).add(warp.mul(0.22)).mul(near).add(1)); c.assign(mix(c, vec3(0.30, 0.30, 0.10), smoothstep(0.25, 0.7, noise(vec3(p.x.mul(2), 3, p.z.mul(2)))).mul(0.25)));
  bump.assign(leaning(N, vec2(sin(rib).mul(0.55), sin(s.y.mul(Math.PI * 2 / 0.034)).mul(0.16)).mul(near), s.xy)); metal.assign(0);
  return vec4(c, 0.66);
}));

/** The ribbed lens of a lamp under water: bright at its heart, dying out to the rim. */
export function poolLens() {
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_UW_LED', color: 0x31504c, roughness: 0.22, metalness: 0, emissive: 0x62f0dc, emissiveIntensity: 3 });
  const t = clamp(stuff().y.div(0.106), 0, 1), near = fade(0.002, 0.007, pixelSize()); // 0 at the rim, 1 at the heart
  m.emissiveNode = materialEmissive.mul(pow(t, 2.4).mul(1.5).add(0.10)).mul(sin(stuff().y.mul(Math.PI * 2 / 0.013)).mul(0.30).mul(near).add(1)).add(vec3(1.0, 1.0, 0.92).mul(pow(t, 9)).mul(materialEmissive.g).mul(0.9));
  m.userData.weathered = true;
  return m;
}

/** Green silk brocade: gold thread in rows of round waves, each row lying over the one above. */
export const brocade = () => finish('M_Brocade', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.0006, 0.003, pixel), W = 0.052, u = s.x.div(W), v = s.y.div(W);
  const row = floor(v.div(0.25)), ring = (n) => length(vec2(fract(u.add(mod(n, 2).mul(0.5))).sub(0.5), v.sub(n.mul(0.25)))), front = ring(row.sub(1)), d = select(front.lessThan(0.5), front, ring(row)).mul(2);
  const line = (at) => fade(0.05, 0.10, abs(d.sub(at))), gold = max(max(line(0.93), line(0.64)), line(0.35)).mul(fade(0.004, 0.012, pixel).mul(0.7).add(0.3)).mul(noise(p.mul(210)).mul(0.3).mul(near).add(0.85)).toVar();
  const weave = sin(s.x.mul(Math.PI * 2 / 0.0022)).mul(sin(s.y.mul(Math.PI * 2 / 0.0022))).mul(near);
  bump.assign(leaning(N, vec2(noise(p.mul(9)), noise(p.mul(9).add(5))).mul(0.10).add(weave.mul(0.12)), s.xy)); metal.assign(gold.mul(0.75));
  return vec4(mix(vec3(0.012, 0.085, 0.048).mul(weave.mul(0.25).add(noise(p.mul(6)).mul(0.2)).add(1)), vec3(0.62, 0.40, 0.13), gold), mix(float(0.62), float(0.36), gold));
}));

// ---------------------------------------------------------------------------------------------- the hearth

/** How hard the coals glow; 1 for a fire left to itself. */
export const uHeat = uniform(1);
const breathing = uniform(0);
export const breathe = (t, heat) => { breathing.value = t % 4096; uHeat.value = heat; };

/** Charcoal round (x, z): cold and grey outside, cracked and glowing within, where its neighbours keep it hot. */
export const charcoal = (x, z) => finish('M_Charcoal', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), near = fade(0.003, 0.014, pixelSize()), q = p.xz.sub(vec2(x, z)), out = length(q).max(0.01);
  const cell = noise(p.mul(21).add(own(s.z, 0).mul(9))), split = smoothstep(-0.05, 0.45, noise(p.mul(13).add(3))), seam = (k, wide) => fade(0, wide, abs(noise(p.mul(k).add(own(s.z, 2).mul(7))))), crack = seam(vec3(31, 52, 31), 0.10).mul(split).max(seam(vec3(74, 88, 74), 0.13).mul(0.7).mul(near)), inward = clamp(dot(N.xz, q.div(out)).negate().mul(0.6).sub(N.y.mul(0.45)).add(0.45), 0, 1);
  const breath = noise(vec3(p.x.mul(5), breathing.mul(0.55), p.z.mul(5))).mul(0.35).add(0.9), hot = fade(0.16, 0.56, out).mul(own(s.z, 1).mul(0.55).add(0.60)).mul(breath);
  const glow = clamp(hot.mul(inward.mul(inward).mul(1.20).add(crack.mul(inward.add(0.25)).mul(0.60)).add(cell.mul(0.26))).sub(0.05), 0, 1.3).toVar();
  // it burns to a grey skin that flakes off: thickest on top and on its arrises; the cold ones lie dusted, ash drawn up round their feet
  const flake = noise(p.mul(17)).mul(0.55).add(noise(p.mul(46)).mul(0.35)).add(noise(p.mul(130)).mul(0.16).mul(near)), ash = clamp(smoothstep(0.12, 0.50, N.y.mul(0.55).add(flake).add(s.w.max(0).mul(0.3)).sub(crack.mul(0.5))).mul(fade(0.10, 0.52, out).mul(0.62).add(0.30)).add(fade(0.0, 0.055, p.y.sub(-2.038).add(flake.mul(0.022))).mul(0.95)), 0, 1).toVar();
  extra.assign(mix(vec3(1.0, 0.075, 0.006), vec3(1.0, 0.40, 0.085), smoothstep(0.15, 0.95, glow)).mul(glow.mul(glow).mul(6.5).add(glow.mul(0.9))).mul(uHeat));
  bump.assign(leaning(N, vec2(noise(p.mul(58)), noise(p.mul(58).add(9))).mul(0.62).add(vec2(crack.mul(0.5))).mul(near), s.xy)); metal.assign(0);
  return vec4(mix(vec3(0.0070, 0.0069, 0.0072), vec3(0.098, 0.094, 0.090), ash.mul(0.82)).mul(cell.mul(0.35).add(1)).mul(smoothstep(-0.62, -0.30, noise(p.mul(74)).add(noise(p.mul(31)).mul(0.4))).mul(0.75).add(0.25)).mul(smoothstep(0.02, 0.45, out).mul(0.8).add(0.2)), mix(float(0.44), float(0.95), ash));
}), { glows: true });

/** Sifted ash: pale and fine, combed at the kerb, sooted and lit red about the coals, specks of charcoal in it. */
export const ashBed = (x, z) => finish('M_Hearth_Ash', Fn(() => {
  const p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.0015, 0.007, pixel), mid = fade(0.004, 0.020, pixel), q = p.xz.sub(vec2(x, z)), out = length(q).max(0.01);
  const soft = noise(p.mul(2.7)).mul(0.6).add(noise(p.mul(8.3)).mul(0.4)), grain = noise(p.mul(150)), speck = smoothstep(0.50, 0.60, noise(p.mul(vec3(96, 96, 128))).add(noise(p.mul(9)).mul(0.22)));
  const combed = smoothstep(0.74, 0.86, out.add(soft.mul(0.1))).toVar(), wave = max(abs(q.x), abs(q.y)).mul(Math.PI * 2 / 0.046).add(soft.mul(0.5)).toVar(), comb = sin(wave).mul(combed);
  const c = mix(vec3(0.270, 0.252, 0.230), vec3(0.415, 0.395, 0.368), soft.mul(0.6).add(0.5)).mul(grain.mul(0.16).mul(near).add(1)).mul(comb.mul(0.10).mul(mid).add(1)).toVar();
  const soot = fade(0.30, 0.92, out.add(soft.mul(0.30)).add(noise(p.mul(31)).mul(0.07))).toVar(), crumbs = smoothstep(0.30, 0.52, noise(p.mul(118)).add(noise(p.mul(19)).mul(0.30))).mul(soot);
  c.assign(mix(c, vec3(0.085, 0.078, 0.072), soot.mul(0.80))); c.assign(mix(c, vec3(0.016, 0.015, 0.015), crumbs.mul(mid).mul(0.35))); c.assign(mix(c, vec3(0.035, 0.032, 0.030), speck.mul(mid).mul(0.85)));
  extra.assign(vec3(1.0, 0.16, 0.022).mul(exp2(out.mul(-8.5))).mul(0.9).mul(uHeat));
  const dir = select(abs(q.x).greaterThan(abs(q.y)), vec2(sign(q.x), 0), vec2(0, sign(q.y))), ridge = cos(wave).mul(combed).mul(-0.46).mul(mid);
  const lumps = vec2(noise(p.mul(24)), noise(p.mul(24).add(9))).mul(combed.mul(-0.28).add(0.34)).add(vec2(noise(p.mul(88)), noise(p.mul(88).add(9))).mul(0.34).mul(near)), tilt = lumps.mul(mid).add(dir.mul(ridge));
  bump.assign(normalize(N.add(vec3(tilt.x, 0, tilt.y)))); metal.assign(0);
  return vec4(c, 0.97);
}), { glows: true });

/** Hammered iron, black with soot below; round the kettle whose belly rests at (x, y, z), a band of waves inlaid in gold. */
export const kettleIron = ([x, y, z]) => finish('M_Kettle_Iron', Fn(() => {
  const s = stuff(), p = positionWorld, N = normalize(normalWorldGeometry), pixel = pixelSize(), near = fade(0.002, 0.010, pixel), q = p.sub(vec3(x, y, z)), r = length(q.xz);
  const SCALES = 18, W = (0.268 * Math.PI * 2) / SCALES, u = atan(q.z, q.x).div(Math.PI * 2).add(0.5).mul(SCALES), v = q.y.sub(0.068).div(W);
  // rows of round waves, each row lying over the one above it
  const row = floor(v.div(0.25)), ring = (n) => length(vec2(fract(u.add(mod(n, 2).mul(0.5))).sub(0.5), v.sub(n.mul(0.25)))), front = ring(row.sub(1)), d = select(front.lessThan(0.5), front, ring(row)).mul(2);
  const line = (at) => fade(0.045, 0.085, abs(d.sub(at)).sub(pixel.mul(0.4 / 0.047))), belt = smoothstep(0, 0.004, q.y.sub(0.066)).mul(fade(0, 0.004, q.y.sub(0.163))).mul(step(0.2, r)), rim = fade(0.0022, 0.0042, min(abs(q.y.sub(0.064)), abs(q.y.sub(0.166)))).mul(step(0.2, r));
  const gold = clamp(max(max(line(0.93), line(0.62)), line(0.31)).mul(belt).add(rim), 0, 1).mul(noise(p.mul(70)).mul(0.25).add(0.92)).toVar();
  const beaten = noise(p.mul(27)), soot = fade(0.0, 0.075, q.y).mul(step(r, 0.3)).mul(step(-0.01, q.y));
  bump.assign(leaning(N, vec2(noise(p.mul(27)), noise(p.mul(27).add(9))).mul(0.36).mul(gold.oneMinus()).add(vec2(noise(p.mul(140)), noise(p.mul(140).add(9))).mul(0.12).mul(near)), s.xy)); metal.assign(mix(float(0.55), float(1), gold));
  const iron = mix(vec3(0.052, 0.048, 0.046), vec3(0.014, 0.013, 0.012), soot).mul(beaten.mul(0.35).add(1));
  extra.assign(vec3(1.0, 0.15, 0.02).mul(soot.mul(soot)).mul(0.22).mul(uHeat).mul(step(N.y, 0)));
  return vec4(mix(iron, vec3(0.86, 0.56, 0.20), gold), clamp(mix(float(0.50), float(0.30), gold).add(soot.mul(0.35)).add(beaten.mul(0.08)), 0.2, 0.95));
}), { glows: true });

// ---------------------------------------------------------------------------------------------- decals

/** What has run, dripped, stood or burnt on a thing, on a sheet a hair above it (marks.js). `mark`: which kind, its own number, how
 * strong it is, how wide for its height; `tint`: its colour. */
export function markings() {
  const mat = finish('M_Marks', Fn(() => {
    const m = attribute('mark', 'vec4'), t = uv(), q = t.sub(0.5).mul(vec2(m.w, 1)).toVar(), n = (at, k = 0) => noise(vec3(at, m.y.mul(7.3).add(k)));
    const d = length(q.div(min(m.w, 1))).mul(2).add(n(q.mul(5)).mul(0.10)).toVar(), down = t.y.oneMinus(), is = (k) => abs(m.x.sub(k)).lessThan(0.5), rough = float(0.8).toVar(), a = float(0).toVar(), c = attribute('tint', 'vec3').toVar();
    If(is(0), () => { // run down from brass: threads, some longer than others, paler where they have dried
      const x = q.x.mul(26), long = n(vec2(x.mul(0.55), 0)).mul(0.5).add(0.62), thread = smoothstep(-0.12, 0.42, n(vec2(x.add(n(vec2(x.mul(0.3), down.mul(3))).mul(0.5)), down.mul(0.9)), 3));
      a.assign(thread.mul(0.75).add(0.25).mul(fade(long.mul(0.35), long, down)).mul(fade(0.30, 0.50, abs(t.x.sub(0.5)))).mul(n(q.mul(38), 5).mul(0.35).add(0.85)));
      c.mulAssign(n(vec2(x, down.mul(4)), 9).mul(0.5).add(1));
    }).ElseIf(is(1), () => { // a cup stood here: a dark line at the rim of what dried, broken where the foot sat true, and a breath of colour inside
      const way = atan(q.y, q.x), here = smoothstep(-0.38, 0.12, n(vec2(cos(way), sin(way)).mul(1.1), 2));
      a.assign(fade(0.02, 0.075, abs(d.sub(0.86))).mul(here).mul(0.85).add(fade(0.80, 0.90, d).mul(0.10)));
      rough.assign(0.7);
    }).ElseIf(is(2), () => { // a drop fell: it burst at the rim and threw a few small ones
      const body = fade(0.40, 0.46, d.add(n(q.mul(9)).mul(0.16)).add(n(vec2(cos(atan(q.y, q.x)), sin(atan(q.y, q.x))).mul(4)).mul(0.12))).toVar();
      for (let k = 0; k < 6; k++) { const w = own(m.y, k & 3).mul(6.283).add(k * 1.047), r = fract(m.y.mul(3.7 + k)).mul(0.16).add(0.30), at = q.sub(vec2(cos(w), sin(w)).mul(r)); const size = fract(m.y.mul(5.1 + k * 2.3)).mul(0.028).add(0.012); body.assign(max(body, fade(size.mul(0.8), size, length(at)))); }
      a.assign(body.mul(n(q.mul(16), 4).mul(0.25).add(0.85))); rough.assign(0.35);
    }).ElseIf(is(3), () => { // an ember lay here: charred in the middle, scorched brown round it
      const e = d.add(n(q.mul(11), 6).mul(0.22)), char = fade(0.20, 0.46, e);
      a.assign(max(char.mul(0.95), fade(0.35, 1.0, e).mul(0.62))); c.assign(mix(vec3(0.060, 0.022, 0.007), c.mul(n(q.mul(60)).mul(0.4).add(1)), char)); rough.assign(0.95);
    }).Else(() => { // soaked in: darkest at its middle, with no edge to speak of
      a.assign(fade(0.25, 1.0, d.add(n(q.mul(7), 8).mul(0.34))).mul(0.85)); rough.assign(0.5);
    });
    bump.assign(normalize(normalWorldGeometry)); metal.assign(0); veil.assign(clamp(a, 0, 1).mul(m.z));
    return vec4(c, rough);
  }), { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.opacityNode = veil;
  return mat;
}
