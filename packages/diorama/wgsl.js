// WGSL every jelly-block diorama shares: the frame uniforms and bindings, the jelly wobble, the sea texture,
// caustics and the sun's shadow, the studio (paper, softboxes) and the lighting, the floor with the block's
// tinted shadow, the ground and its cut walls of candy strata, bubbles, the sea's surface and cut walls, the
// caustics pass and the composite. A specimen appends its own layers (vertex and fragment entry points),
// and must define groundTop() for the top of its ground and section() for its cut walls (strata() is there to call).
// A backdrop replaces the studio: WGSL defining env(r) (what reflections see), ambient(n) and the fsBG pass.
// The water may hold several bodies at their own levels: wherever a level matters, it is read from the sea texture.
//
// Palette slots (U.pal) the core reads: 0 the ground top's base, 1–5 the strata from the bottom up,
// 6–9 the pebbles pressed into the strata. The rest are the specimen's.
export const PAL = 32;

/** The grid of the shaders' value noise, NOISE cells square and repeating, and its smaller and smaller means: hash21 (below, in
 * the GPU's own 32 bits) at each corner from -NOISE / 2 up, counted round from 0, and beside it the same LAYER further on. */
export const NOISE = 512;
const LAYER = [17, 31];
export function noiseLevels() {
  const f = Math.fround, fract = (x) => f(x - Math.floor(x)), wrap = (k) => k & (NOISE - 1), at = (k) => (k < NOISE / 2 ? k : k - NOISE);
  const one = new Float32Array(NOISE * NOISE), xs = Array.from(one.subarray(0, NOISE), (_, i) => fract(f(at(i) * f(123.34)))), ys = xs.map((_, j) => fract(f(at(j) * f(456.21))));
  for (let j = 0; j < NOISE; j++) for (let i = 0; i < NOISE; i++) { const x = xs[i], y = ys[j], d = f(f(x * f(x + f(45.32))) + f(y * f(y + f(45.32)))); one[j * NOISE + i] = fract(f(f(x + d) * f(y + d))); }
  let two = Float32Array.from({ length: 2 * NOISE * NOISE }, (_, n) => { const i = (n >> 1) % NOISE, j = Math.floor((n >> 1) / NOISE); return n & 1 ? one[wrap(j + LAYER[1]) * NOISE + wrap(i + LAYER[0])] : one[n >> 1]; });
  const levels = [];
  for (let w = NOISE; ; w >>= 1) {
    levels.push(Uint8Array.from(two, (v) => Math.round(v * 255))); if (w === 1) return levels;
    const was = two; two = Float32Array.from({ length: w * w / 2 }, (_, n) => { const h = w / 2, i = (n >> 1) % h, j = Math.floor((n >> 1) / h), v = (a, b) => was[2 * ((2 * j + b) * w + 2 * i + a) + (n & 1)]; return (v(0, 0) + v(1, 0) + v(0, 1) + v(1, 1)) / 4; });
  }
}

export function coreWGSL({ N, half, sunColor = [2.25, 2.15, 2.0], backdrop = STUDIO, shadowTexels = 0, cascades = false }) {
  return /* wgsl */ `diagnostic(off, derivative_uniformity);
const HALF: f32 = ${half};
const GN: i32 = ${N};
const GDX: f32 = ${(2 * half) / N};
const PI: f32 = 3.14159265;
const SUNC0: vec3f = vec3f(${sunColor.join(', ')});

struct Uni {
  M: mat4x4f, Minv: mat4x4f, sunVP: mat4x4f,
  eye: vec4f,      // camera eye, w = time
  wob: vec4f,      // shear x, shear z, squash, the top water level (the block's shadow)
  sun: vec4f,      // world direction to the sun
  sunL: vec4f,     // the same in the block frame
  screen: vec4f,   // w, h, 1/w, 1/h
  sigma: vec4f,    // the water's absorption, w = exposure
  tint: vec4f,     // the water's scattered colour
  paper: vec4f,
  refr: vec4f,     // the sun refracted by a flat sea (block frame)
  sunC: vec4f,     // the sun's colour as a tint on SUNC0 (white by default; a specimen's time of day turns it)
  pal: array<vec4f, ${PAL}>,
  sunFar: mat4x4f, // (cascades) the sun's second, wide map; sunVP is then the near one
}
struct View { vp: mat4x4f, inv: mat4x4f, eye: vec4f, right: vec4f, up: vec4f, pad: vec4f }

@group(0) @binding(0) var<uniform> U: Uni;
@group(0) @binding(1) var<storage, read> inst: array<vec4f>;   // the specimen's instance data
@group(0) @binding(2) var<storage, read> bubs: array<vec4f>;
@group(1) @binding(0) var<uniform> V: View;
@group(2) @binding(0) var waterTex: texture_2d<f32>;
@group(2) @binding(1) var shadowMap: texture_depth_2d;
@group(2) @binding(2) var causticTex: texture_2d<f32>;
@group(2) @binding(3) var sceneTex: texture_2d<f32>;
@group(2) @binding(4) var distTex: texture_2d<f32>;
@group(2) @binding(5) var backTex: texture_2d<f32>;
@group(2) @binding(6) var linS: sampler;
@group(2) @binding(7) var cmpS: sampler_comparison;
@group(2) @binding(8) var foamTex: texture_2d<f32>;
@group(2) @binding(9) var volTex: texture_3d<f32>;   // the specimen's volume (spec.volume), such as its baked light
@group(2) @binding(10) var noiseTex: texture_2d<f32>;   // noiseLevels()
@group(2) @binding(11) var noiseS: sampler;

struct FOut { @location(0) c: vec4f, @location(1) d: vec4f }
struct Surf { alb: vec3f, rough: f32, n: vec3f, f0: f32, dry: f32 }   // dry: 1 where no water comes, though the ground lies as low as the water does

fn hash21(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}
// value noise, and in three dimensions; in the fragment stage where its cells are finer than a pixel it goes to its mean
fn noiseAt(p: vec2f) -> vec2f { let i = floor(p); let f = p - i; return (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${NOISE}.0; }
fn vnoise(p: vec2f) -> f32 { return textureSampleLevel(noiseTex, noiseS, noiseAt(p), 0.0).r; }
fn noise3(p: vec3f) -> f32 { let k = floor(p.z); let t = p.z - k; let v = textureSampleLevel(noiseTex, noiseS, noiseAt(p.xy + k * vec2f(${LAYER.map((v) => v.toFixed(1))})), 0.0).rg; return mix(v.x, v.y, t * t * (3.0 - 2.0 * t)); }
fn cellsAcross(p: vec2f) -> f32 { return 0.5 * log2(max(max(dot(dpdx(p), dpdx(p)), dot(dpdy(p), dpdy(p))), 0.5)) + 0.5; }
fn fnoise(p: vec2f) -> f32 { return textureSampleLevel(noiseTex, noiseS, noiseAt(p), cellsAcross(p)).r; }
fn fnoise3(p: vec3f) -> f32 { let k = floor(p.z); let t = p.z - k; let v = textureSampleLevel(noiseTex, noiseS, noiseAt(p.xy + k * vec2f(${LAYER.map((v) => v.toFixed(1))})), cellsAcross(p.xy)).rg; return mix(v.x, v.y, t * t * (3.0 - 2.0 * t)); }
// the jelly wobble: shear grows with height, squash keeps the volume
fn wob(p: vec3f) -> vec3f {
  let s = U.wob.z;
  let k = inverseSqrt(1.0 + s);
  return vec3f((p.x + U.wob.x * p.y) * k, p.y * (1.0 + s), (p.z + U.wob.y * p.y) * k);
}
fn toWorld(p: vec3f) -> vec3f { return (U.M * vec4f(wob(p), 1.0)).xyz; }
fn nWorld(n: vec3f) -> vec3f { return normalize((U.M * vec4f(n, 0.0)).xyz); }
fn rotq(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
// the sea texture (surface height, dh/dx, dh/dz, terrain), bilinear by hand (rgba32float is not filterable)
fn wtex(i: i32, j: i32) -> vec4f { return textureLoad(waterTex, vec2i(clamp(i, 0, GN - 1), clamp(j, 0, GN - 1)), 0); }
fn water(xz: vec2f) -> vec4f {
  let g = (xz + vec2f(HALF)) / GDX - 0.5;
  let f0 = floor(g);
  let f = g - f0;
  let i = i32(f0.x);
  let j = i32(f0.y);
  return mix(mix(wtex(i, j), wtex(i + 1, j), f.x), mix(wtex(i, j + 1), wtex(i + 1, j + 1), f.x), f.y);
}
fn sunC() -> vec3f { return SUNC0 * U.sunC.rgb; }
fn caustic(lxz: vec2f) -> f32 { return textureSampleLevel(causticTex, linS, lxz / (2.0 * HALF) + 0.5, 0.0).r; }
${cascades ? CASCADES(shadowTexels || 2) : ONE_MAP(shadowTexels)}
fn fres(c: f32, f0: f32) -> f32 { return f0 + (1.0 - f0) * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
fn specGGX(n: vec3f, v: vec3f, l: vec3f, r: f32) -> f32 {
  let h = normalize(v + l);
  let nh = max(dot(n, h), 0.0);
  let nl = max(dot(n, l), 0.0);
  let nv = max(dot(n, v), 1e-3);
  let a = r * r;
  let a2 = a * a;
  let d = nh * nh * (a2 - 1.0) + 1.0;
  let k = a * 0.5;
  return a2 / (PI * d * d) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)) * nl;
}
fn lit(alb: vec3f, n: vec3f, v: vec3f, rough: f32, f0: f32, sun: f32, wrap: f32) -> vec3f {
  let L = U.sun.xyz;
  let ndl = max((dot(n, L) + wrap) / (1.0 + wrap), 0.0);
  var c = alb * (sunC() * 0.55 * ndl * sun + ambient(n));
  let F = fres(dot(n, v), f0);
  c += env(reflect(-v, n)) * F * (1.0 - rough) * (1.0 - rough);
  c += sunC() * specGGX(n, v, L, max(rough, 0.05)) * sun * fres(dot(normalize(v + L), v), f0);
  return c;
}
fn opaque(c: vec3f, wp: vec3f) -> FOut {
  var o: FOut;
  o.c = vec4f(c, 1.0);
  o.d = vec4f(distance(wp, V.eye.xyz), 0.0, 0.0, 1.0);
  return o;
}

${backdrop}
// ----- fullscreen -----
@vertex fn vsBare(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0, 1.0, 1.0); }   // the farthest depth all over
@vertex fn vsFull(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
// the floor's shadow of the block: the sun ray through the sea slab, tinted by absorption, flecked by caustics
fn blockShadow(p: vec3f) -> vec3f {
  let o = (U.Minv * vec4f(p, 1.0)).xyz;
  let d0 = U.sunL.xyz;
  let d = select(d0, vec3f(1e-5), abs(d0) < vec3f(1e-5));
  let inv = 1.0 / d;
  let t0 = (vec3f(-HALF, 0.0, -HALF) - o) * inv;
  let t1 = (vec3f(HALF, U.wob.w, HALF) - o) * inv;
  let tn = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z));
  let tf = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tf <= max(tn, 0.0)) { return vec3f(1.0); }
  let len = tf - max(tn, 0.0);
  let top = o + d * tf;
  let tr = exp(-U.sigma.rgb * len * 0.75) * (0.62 + 0.4 * caustic(top.xz));
  return min(tr, vec3f(1.0));
}

// ----- the ground and its cut walls (extra: top = the specimen's masks a, 0, b, c / wall = perimeter u, 1, terrain top, 0) -----
struct GOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) lp: vec3f, @location(2) n: vec3f, @location(3) e: vec4f }
@vertex fn vsGround(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) e: vec4f) -> GOut {
  var o: GOut;
  let w = toWorld(p);
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.lp = p; o.n = nWorld(n); o.e = e;
  return o;
}
fn strata(u: f32, y: f32, top: f32) -> vec3f {
  let b1 = 0.15 + 0.016 * sin(u * 4.7 + 1.0) + 0.008 * sin(u * 12.3);
  let b2 = 0.31 + 0.02 * sin(u * 3.9 + 2.0) + 0.007 * sin(u * 15.1 + 0.4);
  let b3 = b2 + 0.034 + 0.006 * sin(u * 9.0);
  let b4 = top - 0.075 - 0.012 * sin(u * 7.3 + 0.7);
  let aa = 0.003;
  var c = U.pal[1].rgb;
  c = mix(c, U.pal[2].rgb, smoothstep(b1 - aa, b1 + aa, y));
  c = mix(c, U.pal[3].rgb, smoothstep(b2 - aa, b2 + aa, y));
  c = mix(c, U.pal[4].rgb, smoothstep(b3 - aa, b3 + aa, y));
  c = mix(c, U.pal[5].rgb, smoothstep(b4 - aa, b4 + aa, y));
  c *= 0.93 + 0.09 * vnoise(vec2f(u * 34.0, y * 70.0));
  // pebbles pressed into the section
  let g = vec2f(u, y) * 10.0;
  let cell = floor(g);
  let f = fract(g);
  let h = hash21(cell);
  if (h < 0.3 && y < b4 - 0.04 && y > 0.03 && abs(y - b2 - 0.017) > 0.04) {
    let cp = vec2f(0.32) + 0.36 * vec2f(hash21(cell + 3.1), hash21(cell + 7.7));
    let rad = 0.13 + 0.13 * hash21(cell + 1.7);
    let d = length((f - cp) * vec2f(1.0, 1.3));
    let pc = U.pal[6u + u32(h * 13.0) % 4u].rgb;
    let shade = 0.78 + 0.32 * clamp(1.0 - d / rad, 0.0, 1.0) + 0.15 * clamp((f.y - cp.y) / rad, -1.0, 1.0);
    c = mix(c * (1.0 - 0.35 * smoothstep(rad + 0.05, rad, d)), pc * shade, smoothstep(rad, rad - 0.03, d));
  }
  return c;
}
@fragment fn fsGround(i: GOut) -> FOut {
  let v = normalize(V.eye.xyz - i.wp);
  var n = normalize(i.n);
  var alb: vec3f;
  var rough = 0.85;
  var f0 = 0.03;
  var sun = shadowAt(i.wp, n);
  if (i.e.y < 0.5) {   // the top: the specimen's ground, darker and glossier where wet, caustics under the sea
    let s = groundTop(i.lp, n, i.e);
    alb = s.alb; rough = s.rough; n = s.n; f0 = s.f0;
    let y = i.lp.y;
    let lvl = water(i.lp.xz).x;
    let wet = (1.0 - smoothstep(lvl + 0.012, lvl + 0.085, y)) * (1.0 - s.dry);
    alb *= mix(1.0, 0.68, wet);
    rough = mix(rough, min(rough, 0.42), wet);
    let depth = lvl - y;
    if (depth > 0.0) {
      let k = exp(-depth * 1.3);
      sun *= mix(1.0, caustic(i.lp.xz) * 1.1, 0.92 * k);
    }
  } else {             // the cut wall: candy strata in section
    alb = section(i.lp, i.e.x, i.e.z);
    rough = 0.55;
  }
  return opaque(lit(alb, n, v, rough, f0, sun, 0.1), i.wp);
}

// ----- bubbles (rising and decor), blended, no distance -----
struct BbOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f }
@vertex fn vsBubble(@location(0) p: vec3f, @builtin(instance_index) ii: u32) -> BbOut {
  let b = bubs[ii];
  var o: BbOut;
  let w = toWorld(b.xyz + p * b.w);
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.n = nWorld(p);
  return o;
}
@fragment fn fsBubble(i: BbOut) -> FOut {
  let n = normalize(i.n);
  let v = normalize(V.eye.xyz - i.wp);
  let rim = pow(1.0 - abs(dot(n, v)), 2.2);
  let r = reflect(-v, n);
  let hl = pow(max(dot(r, U.sun.xyz), 0.0), 160.0) * 5.0;
  var o: FOut;
  o.c = vec4f(env(r) * 0.95 * rim + vec3f(hl), clamp(0.05 + 0.8 * rim + hl, 0.0, 1.0));
  o.d = vec4f(0.0);
  return o;
}

// ----- the sea: surface grid and the four cut walls -----
struct WOut { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) lp: vec3f, @location(2) n: vec3f, @location(3) @interpolate(flat) kind: u32 }
@vertex fn vsWater(@builtin(vertex_index) vi: u32) -> WOut {
  let n1 = u32(GN) + 1u;
  let xz = vec2f(-HALF + f32(vi % n1) * GDX, -HALF + f32(vi / n1) * GDX);
  let s = water(xz);
  let lp = vec3f(xz.x, s.x, xz.y);
  var o: WOut;
  let w = toWorld(lp);
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.lp = lp; o.n = nWorld(normalize(vec3f(-s.y, 1.0, -s.z))); o.kind = 0u;
  return o;
}
@vertex fn vsWall(@location(0) a: vec4f, @location(1) nn: vec2f) -> WOut {
  var y = a.z;
  if (a.w > 0.5) { y = max(water(a.xy).x, a.z); }
  let lp = vec3f(a.x, y, a.y);
  var o: WOut;
  let w = toWorld(lp);
  o.pos = V.vp * vec4f(w, 1.0);
  o.wp = w; o.lp = lp; o.n = nWorld(vec3f(nn.x, 0.0, nn.y)); o.kind = 1u;
  return o;
}
@fragment fn fsWaterBack(i: WOut) -> @location(0) vec4f {
  let d = distance(i.wp, V.eye.xyz);
  return vec4f(select(d, d + 10000.0, i.kind == 1u), 0.0, 0.0, 1.0);
}
@fragment fn fsWater(i: WOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let fd = distance(i.wp, V.eye.xyz);
  let od = textureLoad(distTex, px, 0).r;
  let raw = textureLoad(backTex, px, 0).r;
  let wall = raw > 5000.0 && raw < 50000.0;
  let bd = select(raw, raw - 10000.0, wall);
  let path = max(min(od, bd) - fd, 0.0);
  let v = normalize(V.eye.xyz - i.wp);
  var n = normalize(i.n);
  if (i.kind == 0u) {
    let s = water(i.lp.xz);
    n = nWorld(normalize(vec3f(-s.y, 1.0, -s.z)));
  }
  // screen-space refraction: where the refracted ray would land vs the straight one
  let rd = -v;
  let rr = refract(rd, n, 0.752);
  let pl = min(path, 1.2);
  let ca = V.vp * vec4f(i.wp + rd * pl, 1.0);
  let cb = V.vp * vec4f(i.wp + rr * pl, 1.0);
  let base = i.pos.xy * U.screen.zw;
  var uv = clamp(base + (cb.xy / cb.w - ca.xy / ca.w) * vec2f(0.5, -0.5), vec2f(0.001), vec2f(0.999));
  if (textureSampleLevel(distTex, linS, uv, 0.0).r < fd) { uv = base; }
  let behind = textureSampleLevel(sceneTex, linS, uv, 0.0).rgb;
  // Beer–Lambert; a far cut wall as the exit reads as a deep slab
  var p2 = path;
  if (wall && bd < od) { p2 += 0.3; }
  let T = exp(-U.sigma.rgb * p2);
  let sh = shadowAt(i.wp, n);
  var col = behind * T + U.tint.rgb * (1.1 + 0.6 * sh) * (1.0 - T);
  // light shafts: caustic light along the view ray inside the water
  let ro = (U.Minv * vec4f(i.wp, 1.0)).xyz;
  let rdl = normalize((U.Minv * vec4f(rr, 0.0)).xyz);
  var shaft = 0.0;
  for (var k = 0; k < 6; k++) {
    let sp = ro + rdl * (pl * (f32(k) + 0.5) / 6.0);
    let g = water(sp.xz).w;
    let land = sp.xz + U.refr.xz * max(sp.y - g, 0.0) / max(-U.refr.y, 0.3);
    shaft += max(caustic(land) - 0.85, 0.0);
  }
  col += (vec3f(0.6) + U.tint.rgb) * shaft * 0.045 * pl * sh;
  // foam: wakes, white water, churn (broken up so it reads as froth)
  if (i.kind == 0u) {
    let fo = textureSampleLevel(foamTex, linS, i.lp.xz / (2.0 * HALF) + 0.5, 0.0).r;
    if (fo > 0.003) {
      let br = vnoise(i.lp.xz * 60.0 + vec2f(U.eye.w * 0.4, 0.0)) * 0.6 + vnoise(i.lp.xz * 150.0 - U.eye.w * 0.3) * 0.4;
      let a = smoothstep(0.25, 0.75, fo * 1.25 + br * 0.55 - 0.3) * min(fo * 3.0, 1.0);
      col = mix(col, vec3f(0.96, 0.97, 0.98) * (0.75 + 0.35 * sh), a * 0.9);
    }
  }
  // Fresnel studio reflection and the sun
  let F = fres(dot(n, v), 0.02);
  col = mix(col, env(reflect(-v, n)), F);
  col += sunC() * specGGX(n, v, U.sun.xyz, 0.05) * fres(dot(normalize(v + U.sun.xyz), v), 0.02) * sh;
  // rim line where the sea meets the glassy cut wall, the meniscus and faint corner lines
  if (i.kind == 0u) {
    let edge = HALF - max(abs(i.lp.x), abs(i.lp.z));
    let rim = 1.0 - smoothstep(0.0, 0.012, edge);
    let men = smoothstep(0.012, 0.028, edge) * (1.0 - smoothstep(0.028, 0.08, edge));
    col = col * (1.0 - 0.12 * men) + vec3f(0.85) * rim;
  } else {
    let dt = water(i.lp.xz).x - i.lp.y;
    let rim = 1.0 - smoothstep(0.0, 0.011, dt);
    let men = smoothstep(0.011, 0.022, dt) * (1.0 - smoothstep(0.022, 0.07, dt));
    let cd = HALF - min(abs(i.lp.x), abs(i.lp.z));
    let corner = 1.0 - smoothstep(0.0, 0.009, cd);
    col = col * (1.0 - 0.16 * men) + vec3f(0.95) * rim + vec3f(0.22) * corner + env(reflect(-v, n)) * 0.04;
  }
  return vec4f(col, 1.0);
}

// ----- caustics: one vertex per sea cell, refracted onto the seabed; brightness = area ratio -----
struct COut { @builtin(position) pos: vec4f, @location(0) c: vec2f, @location(1) wet: f32 }
@vertex fn vsCaustic(@builtin(vertex_index) vi: u32) -> COut {
  let i = i32(vi % u32(GN));
  let j = i32(vi / u32(GN));
  let w = textureLoad(waterTex, vec2i(i, j), 0);
  let xz = vec2f(-HALF + (f32(i) + 0.5) * GDX, -HALF + (f32(j) + 0.5) * GDX);
  let ys = w.x;
  let n = normalize(vec3f(-w.y, 1.0, -w.z));
  let r = refract(-U.sunL.xyz, n, 0.752);
  let dn = max(-r.y, 0.2);
  var q = xz + r.xz * max(ys - w.w, 0.0) / dn;
  q = xz + r.xz * max(ys - water(q).w, 0.0) / dn;
  var o: COut;
  o.pos = vec4f(q.x / HALF, -q.y / HALF, 0.0, 1.0);
  o.c = xz;
  o.wet = select(0.0, 1.0, ys - w.w > 0.012);
  return o;
}
@fragment fn fsCaustic(i: COut) -> @location(0) vec4f {
  let dx = dpdx(i.c);
  let dy = dpdy(i.c);
  let pix = 2.0 * HALF / 768.0;
  let a = abs(dx.x * dy.y - dx.y * dy.x) / (pix * pix);
  return vec4f(clamp(a, 0.0, 5.0) * i.wet, 0.0, 0.0, 1.0);
}

// ----- copy and composite -----
@fragment fn fsCopy(@builtin(position) fp: vec4f) -> @location(0) vec4f {
  return vec4f(textureLoad(sceneTex, vec2i(fp.xy), 0).rgb, 1.0);
}
fn shoulder(c: vec3f) -> vec3f {
  let k = 0.8;
  let s = vec3f(k) + (1.0 - k) * (1.0 - exp(-(c - vec3f(k)) / (1.0 - k)));
  return select(c, s, c > vec3f(k));
}
@fragment fn fsComposite(@builtin(position) fp: vec4f) -> @location(0) vec4f {
  let c = clamp(shoulder(max(textureLoad(sceneTex, vec2i(fp.xy), 0).rgb * U.sigma.w, vec3f(0.0))), vec3f(0.0), vec3f(1.0));
  let s = select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
  return vec4f(s + (hash21(fp.xy) - 0.5) / 255.0, 1.0);
}
`;
}

// The studio: paper all round, the floor with the block's tinted shadow; the default backdrop.
const STUDIO = /* wgsl */ `
// the studio as seen in reflections: paper all round, an overhead softbox, a back-left strip, a cool fill card
fn env(r: vec3f) -> vec3f {
  let paper = U.paper.rgb;
  var c = paper * (0.8 + 0.2 * clamp(r.y, -0.2, 1.0));
  c += vec3f(2.4, 2.35, 2.3) * smoothstep(0.8, 0.95, r.y);
  c += vec3f(1.5, 1.45, 1.4) * smoothstep(0.94, 0.985, dot(r, normalize(vec3f(-0.8, 0.3, -0.52))));
  c += vec3f(0.35, 0.45, 0.6) * smoothstep(0.75, 0.95, dot(r, normalize(vec3f(0.85, 0.15, 0.5))));
  return mix(c, paper * 0.62, smoothstep(0.0, -0.3, r.y));
}
fn ambient(n: vec3f) -> vec3f { return U.paper.rgb * mix(0.3, 0.6, n.y * 0.5 + 0.5); }
@fragment fn fsBG(@builtin(position) fp: vec4f) -> FOut {
  let uv = fp.xy * U.screen.zw;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let a = V.inv * vec4f(ndc, 0.0, 1.0);
  let b = V.inv * vec4f(ndc, 1.0, 1.0);
  let ro = V.eye.xyz;
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  let paper = U.paper.rgb;
  var col = paper * (1.0 + 0.025 * clamp(rd.y, 0.0, 1.0));
  var dist = 1e4;
  if (rd.y < -1e-4) {
    let t = -ro.y / rd.y;
    let p = ro + rd * t;
    dist = t;
    let light = blockShadow(p) * shadowAt(p, vec3f(0.0, 1.0, 0.0));
    let pl = (U.Minv * vec4f(p, 1.0)).xyz;
    let dq = length(max(abs(pl.xz) - vec2f(HALF), vec2f(0.0)));
    let ao = 1.0 - 0.4 * exp(-dq * 10.0);
    let c = paper * mix(vec3f(0.58, 0.58, 0.62), vec3f(1.0), light) * ao;
    col = mix(c, paper, smoothstep(14.0, 40.0, t));
  }
  let q = uv - 0.5;
  col *= 1.0 - 0.14 * smoothstep(0.12, 0.5, dot(q, q));
  var o: FOut;
  o.c = vec4f(col, 1.0);
  o.d = vec4f(dist, 0.0, 0.0, 1.0);
  return o;
}
`;

const ONE_MAP = (shadowTexels) => /* wgsl */ `fn shadowAt(wp: vec3f, n: vec3f) -> f32 {
  let ext = 1.0 / length(vec3f(U.sunVP[0].x, U.sunVP[1].x, U.sunVP[2].x));   // half the width the sun's map covers
  let off = ${shadowTexels ? `min(0.02, ext * ${(shadowTexels / 1024).toFixed(6)})` : '0.02'};   // shadowTexels: the lift off the surface follows the map's texels, so small things keep their shadow at their foot
  let c = U.sunVP * vec4f(wp + n * off, 1.0);
  let uv = c.xy * vec2f(0.5, -0.5) + 0.5;
  if (any(uv < vec2f(0.002)) || any(uv > vec2f(0.998)) || c.z > 1.0) { return 1.0; }
  var s = 0.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      s += textureSampleCompareLevel(shadowMap, cmpS, uv + vec2f(f32(x), f32(y)) * (1.3 / 2048.0), c.z - off * 0.06);
    }
  }
  return mix(s / 9.0, 1.0, smoothstep(0.86, 0.99, max(abs(c.x), abs(c.y))));   // fading toward the map's edge: a long evening shadow is not cut off there
}`;

// Two maps side by side in one texture: a near one round what is looked at and a wide one over the whole scene, the near
// fading into the wide at its edge. The sun is a disc, not a point: what stands close to the ground casts a crisp edge
// and what stands high a soft one (the blockers' mean distance sets the filter's width). The specimen's WGSL then also defines
// lightHere(wp, n): what else dims the sun at a place, asked once before anything is lit there, so that it may look up its own light.
const CASCADES = (texels) => /* wgsl */ `
const SUN_DISC: f32 = 0.030;    // the sun's half width as an angle, a few times the real one: a miniature's soft light
const SOFTEST: f32 = 0.16;      // the widest filter (world units)
const GOLDEN = mat2x2f(-0.737369, 0.675490, -0.675490, -0.737369);   // a turn by the golden angle: sixteen of them, each a little farther out, fill a disc evenly (no table: an indexed one is copied for every pixel)
fn shadowAt(wp: vec3f, n: vec3f) -> f32 {
  let more = lightHere(wp, n);
  let ndl = dot(n, U.sun.xyz);
  // One search in the one map or the other: both searched and mixed cost every shader a tenth of its time, near the edge or not. Before
  // the near map ends its softness and its lift have become the wide one's, so that no line shows where that takes over.
  let a = U.sunVP * vec4f(wp, 1.0); let edge = max(abs(a.x), abs(a.y));
  var VP = U.sunVP; var side = 0.0; if (edge > 0.97) { VP = U.sunFar; side = 0.5; }
  let ext = 1.0 / length(vec3f(VP[0].x, VP[1].x, VP[2].x));     // half the width it covers
  let deep = 1.0 / length(vec3f(VP[0].z, VP[1].z, VP[2].z));    // and how deep it is
  let grain = mix(ext, 1.0 / length(vec3f(U.sunFar[0].x, U.sunFar[1].x, U.sunFar[2].x)), smoothstep(0.70, 0.97, edge));
  let off = min(0.03, grain * ${(texels / 1024).toFixed(6)});
  let c = VP * vec4f(wp + n * off, 1.0);
  if (any(abs(c.xy) > vec2f(0.996)) || c.z > 1.0 || c.z < 0.0) { return more; }
  let at = (c.xy * vec2f(0.5, -0.5) + 0.5) * vec2f(0.5, 1.0) + vec2f(side, 0.0);
  let lo = vec2f(side + 0.0006, 0.0012); let hi = vec2f(side + 0.4994, 0.9988);
  let k = vec2f(0.25, 0.5) / ext;                               // world units to the texture's
  let slope = min(sqrt(max(1.0 - ndl * ndl, 0.0)) / max(ndl, 0.08), 9.0);   // a wall the sun only grazes needs far more room, or its own texels streak it
  let size = vec2f(textureDimensions(shadowMap));
  // the disc turned a little further at each pixel: a wide soft edge is else sixteen edges, one beside another
  let at4 = V.vp * vec4f(wp, 1.0); let turn = 6.2832 * fract(52.9829189 * fract(dot(floor((at4.xy / at4.w * 0.5 + 0.5) * U.screen.xy), vec2f(0.06711056, 0.00583715)))); let first = vec2f(cos(turn), sin(turn));
  var near = 0.0; var hits = 0.0; var way = first;
  for (var i = 0; i < 8; i += 1) {
    let r = way * sqrt((f32(i) + 0.5) / 8.0) * select(SOFTEST, SOFTEST * 0.25, (i & 1) == 0); way = GOLDEN * way;
    let z = textureLoad(shadowMap, vec2i(clamp(at + r * k, lo, hi) * size), 0);
    let lift = (length(r) * slope + off * 0.5) / deep;
    if (z < c.z - lift) { near += z; hits += 1.0; }
  }
  var w = 2.8 * grain / size.y;   // a texel and a half
  if (hits == 8.0) { return 0.0; }
  if (hits > 0.0) { w = clamp((c.z - near / hits) * deep * SUN_DISC, w, SOFTEST); }
  let zr = c.z - (w * slope * 0.55 + off * 0.1) / deep;
  if (hits == 0.0) { let r = first * w * 0.6 * k; return more * 0.5 * (textureSampleCompareLevel(shadowMap, cmpS, clamp(at + r, lo, hi), zr) + textureSampleCompareLevel(shadowMap, cmpS, clamp(at - r, lo, hi), zr)); }   // most of the picture; and the thin shade right under a thing, which so few may miss
  var s = 0.0; way = first;
  let taps = clamp(floor(w / (at4.w * 0.0006)), 5.0, 16.0);   // an edge a few pixels wide in the picture needs few
  for (var i = 0.5; i < taps; i += 1.0) { s += textureSampleCompareLevel(shadowMap, cmpS, clamp(at + way * sqrt(i / taps) * w * k, lo, hi), zr); way = GOLDEN * way; }
  return s / taps * more;
}`;
