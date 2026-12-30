import * as THREE from 'three/webgpu';
import {
  If, Fn, normalize, select, abs, asin, atan, floor, attribute, modelScale, cameraProjectionMatrix, cameraViewMatrix,
  cameraWorldMatrix, clamp, cos, dot, exp, float, fract, fwidth, length, max, mix, mx_worley_noise_float, normalView,
  normalWorldGeometry, output, positionGeometry, positionView, positionViewDirection, positionWorld, pow, refract, screenUV, sin, smoothstep, sqrt, tan, uniform, uniformArray,
  materialOpacity, positionLocal, uv, varying, varyingProperty, vec2, vec3, vec4, viewportOpaqueMipTexture,
} from 'three/tsl';
import { noise } from './noise.js';
import { uStylizedNight, uSunDir } from './stylized-look.js';
import { fade, slideLine } from './terrace.js';
import { rainOn } from './weather-fx.js';
import { LEVEL } from './waterways.js';

// The circuit's running water and the glass it runs in: where a jet lands it churns the surface to foam and throws drops,
// the wall spouts pour clear water, and glass is what it bends and mirrors at its edges, not a grey film.

const uTime = uniform(0);
const daylight = () => mix(float(1), float(0.16), uStylizedNight);

/** Where water lands: centre (x, y, z), foam radius, how high the drops fly (m/s), and how many. */
export const LANDINGS = [
  { at: [7.32, -0.1, -1.66], radius: 1.0, up: 3.2, drops: 90 }, // out of the glass tube
  { at: [-2.3, -2.18, 11.95], radius: 1.05, up: 2.8, drops: 90 }, // off the copper slide
  { at: [7.75, -2.18, 13.2], radius: 0.82, up: 2.2, drops: 50 }, // the foot of the glass tower
];

/** Opacity of a disc (by its uv) as two soft rings, a tall one and the smaller one that follows it: a drop's ripple. The
 * crest stays about 5 cm wide however far it has run. */
export const softRings = () => {
  const r = length(uv().sub(0.5).mul(2)), crest = clamp(float(0.17).div(modelScale.x), 0.035, 0.17), bent = noise(vec3(uv().sub(0.5).mul(2).mul(1.7), uTime.mul(0.5))), whole = smoothstep(-0.5, 0.35, bent);
  const ring = (at, width) => pow(fade(0, width, abs(r.add(bent.mul(0.05)).sub(at))), 2);
  return ring(0.82, crest).add(ring(float(0.82).sub(crest.mul(2.1)), crest.mul(0.8)).mul(0.45)).mul(0.55).mul(whole.mul(0.8).add(0.2)).mul(materialOpacity);
};

/** Churned foam lying on the water: thick and boiling where the jet lands, torn into lace as it drifts out. */
function foamPatch({ at, radius }, strength = float(1)) {
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Landing_Foam', transparent: true, depthWrite: false });
  const cover = Fn(() => {
    const r = length(uv().sub(0.5).mul(2)), q = uv().sub(0.5).mul(2 * radius);
    const wander = vec2(noise(vec3(q.mul(1.9), uTime.mul(0.3))), noise(vec3(q.mul(1.9).add(9), uTime.mul(0.3))));
    const thick = fade(0.04, 1.0, r.add(wander.x.mul(0.26)).add(wander.y.mul(0.12))).toVar(); // how much froth is left here
    // froth is a white skin with round holes in it: pinpricks at the heart, and further out they swell until only scraps
    // are left between them. Two rafts spread outward, trading places, so neither is seen to start again
    const raft = (k, seed) => {
      const phase = fract(uTime.mul(0.16).add(k)), z = q.div(phase.mul(0.55).add(0.75)).add(wander.mul(0.16)).add(seed);
      const bend = vec2(noise(vec3(z.mul(7), 2)), noise(vec3(z.mul(7), 11))).mul(0.055);
      const skin = (scale, hole) => smoothstep(hole, hole.add(0.24), mx_worley_noise_float(z.add(bend).mul(scale)));
      const wide = skin(8, float(0.92).sub(thick.mul(0.84))), fine = skin(21, float(0.70).sub(thick.mul(0.58))), beads = skin(52, float(0.5).sub(thick.mul(0.4)));
      return wide.mul(fine.mul(0.62).add(0.38)).mul(beads.mul(0.45).add(0.55)).mul(float(1).sub(abs(phase.mul(2).sub(1))));
    };
    const boil = smoothstep(-0.45, 0.5, noise(vec3(q.mul(5), uTime.mul(1.4)))).mul(0.55).add(0.45);
    // under it, the cloud of air the jet drove down
    const cloud = thick.mul(thick).mul(noise(vec3(q.mul(3.2).add(4), uTime.mul(0.9))).mul(0.4).add(0.8)).mul(0.42);
    return clamp(raft(0, 3).add(raft(0.5, 8)).mul(boil).mul(smoothstep(0.02, 0.30, thick)).max(cloud), 0, 1);
  })().toVar();
  mat.colorNode = mix(vec3(0.42, 0.78, 0.76), vec3(0.90, 0.97, 0.96), smoothstep(0.15, 0.6, cover)).mul(mix(vec3(1), vec3(0.24, 0.62, 0.60), uStylizedNight)); // by night the pool's own light comes up through it
  mat.opacityNode = cover.mul(0.82).mul(strength);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * radius, 2 * radius).rotateX(-Math.PI / 2), mat);
  mesh.position.set(at[0], at[1] + 0.022, at[2]);
  mesh.name = 'Landing_Foam';
  mesh.renderOrder = 3;
  return mesh;
}

/** Flight of a drop thrown up at `speed` (m/s) with (x, z) drift, t seconds after: where it is, and how it moves. */
const flight = (from, toss, t) => ({ at: from.add(vec3(toss.x.mul(t), toss.y.mul(t).sub(t.mul(t).mul(4.9)), toss.z.mul(t))), going: vec3(toss.x, toss.y.sub(t.mul(9.8)), toss.z) });

/** A quad on the screen at a world point, drawn out along the way it moves, as a drop is over one frame's exposure. */
const vHigh = varyingProperty('float', 'vDropHeight'), vAlong = varyingProperty('vec2', 'vDropAlong'); // where on the drop, metres up in the world; which way on the screen it moves
const streaked = (center, going, size, stretch) => {
  const eye = cameraViewMatrix.mul(vec4(center, 1)), path = cameraViewMatrix.mul(vec4(going, 0)).xy;
  const speed = length(path), along = path.div(max(speed, 0.01)), q = positionGeometry.xy.mul(size).mul(vec2(speed.mul(stretch).add(1), 1));
  const off = along.mul(q.x).add(vec2(along.y.negate(), along.x).mul(q.y));
  vAlong.assign(along); vHigh.assign(center.y.add(cameraWorldMatrix.mul(vec4(off, 0, 0)).y));
  return cameraProjectionMatrix.mul(vec4(eye.xy.add(off), eye.zw));
};

/** Hot water bursting out of the pool: ragged sheets of white water in the column, drops flung wide of it, steam torn off
 * its head, froth where it all comes down. The sun models it: one side of the column stands in its own shade. Give update() the eruptions going on ({ x, z, duration }); the last one is drawn until its water is back. */
export function createGeyser() {
  const HEIGHT = 3.6, RISE = Math.sqrt(2 * 9.8 * HEIGHT), SHEETS = 260, DROPS = 1300, STEAM = 34;
  const uAt = uniform(new THREE.Vector3()), uAge = uniform(0), uSpan = uniform(2.5);
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)), toss = [], look = [];
  const next = (n, k) => (n * k + 0.31) % 1;
  for (let i = 0; i < SHEETS + DROPS + STEAM; i++) {
    const sheet = i < SHEETS, steam = i >= SHEETS + DROPS, a = next(i, 0.6180339887) * Math.PI * 2, wide = next(i, 0.7548776662), h = next(i, 0.5698402910);
    const out = sheet ? 0.02 + wide ** 1.7 * 0.46 : steam ? 0.10 + wide * 0.35 : 0.15 + wide ** 2 * 1.5;
    toss.push(Math.cos(a) * out, RISE * Math.sqrt(sheet ? (0.16 + 0.84 * h) * (1 - 0.55 * wide ** 2) : steam ? 0.55 + 0.55 * h : 0.15 + 0.95 * h), Math.sin(a) * out, next(i, 0.8191725134));
    look.push(sheet ? 0.050 + 0.080 * next(i, 0.5497004779) : steam ? 0.16 + 0.10 * next(i, 0.5497004779) : 0.005 + 0.016 * next(i, 0.5497004779) ** 3, sheet ? 1 : 0, steam ? 1 : 0);
  }
  geo.instanceCount = SHEETS + DROPS + STEAM;
  geo.setAttribute('toss', new THREE.InstancedBufferAttribute(new Float32Array(toss), 4));
  geo.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 3));
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Geyser', transparent: true, depthWrite: false });
  const vLife = varyingProperty('float', 'vGeyserLife'), vSeed = varyingProperty('float', 'vGeyserSeed'), vSheet = varyingProperty('float', 'vGeyserSheet'), vSteam = varyingProperty('float', 'vGeyserSteam'), vSide = varyingProperty('float', 'vGeyserSide');
  mat.vertexNode = Fn(() => {
    const v = attribute('toss', 'vec4'), l = attribute('look', 'vec3');
    // it leaves with the strength the eruption has at that moment, and leaves again as soon as it is down
    const life = v.y.mul(2 / 9.8), turn = uAge.div(life).add(v.w), t = fract(turn).mul(life), born = uAge.sub(t).div(uSpan);
    // (it comes in gushes, each a little lower than the one it follows)
    const push = sin(clamp(born, 0, 1).mul(Math.PI)).max(0).pow(0.45).mul(abs(sin(born.mul(Math.PI * 3.5).add(0.9))).mul(0.42).add(0.60)), up = vec3(v.x, v.y.mul(push), v.z), f = flight(uAt, up, t);
    const on = born.greaterThan(0).and(born.lessThan(1)).and(f.at.y.greaterThan(uAt.y.sub(0.1)));
    vLife.assign(t.div(life)); vSeed.assign(v.w.mul(97)); vSheet.assign(l.y); vSteam.assign(l.z);
    const off = f.at.xz.sub(uAt.xz); vSide.assign(dot(off, normalize(uSunDir.xz.add(1e-4))).div(length(off).add(0.10))); // which side of the column it is on
    const size = l.x.mul(mix(float(1), t.mul(1.5).add(1), l.y)).mul(l.z.mul(t.mul(1.9)).add(1)); // a sheet spreads as it goes, and steam more
    return select(on, streaked(f.at, f.going, size, mix(mix(float(0.9), float(0.42), l.y), float(0.06), l.z)), vec4(2, 2, 2, 1));
  })();
  const disc = uv().sub(0.5).mul(2), r = length(disc);
  // a sheet of water tears as it flies: holes eat into it from the edges, and what is left hangs in strands along its flight
  const torn = noise(vec3(disc.mul(vec2(2.6, 1.9)), vSeed)).add(noise(vec3(disc.mul(vec2(6.1, 4.6)), vSeed.add(5))).mul(0.55)).toVar(), strand = noise(vec3(disc.mul(vec2(3.4, 15)), vSeed.add(9))).toVar();
  const sheet = smoothstep(0.02, 0.42, float(0.92).sub(r).add(torn.mul(0.85)).add(strand.mul(0.30)).sub(vLife.mul(1.25))).mul(fade(0.55, 1.0, r)).mul(float(0.80).sub(vLife.mul(0.50)));
  // lit as a ragged ball of drops: bright toward the sun, blue in its own shade, and glowing when the sun is behind it
  const lean = disc.add(vec2(torn, strand).mul(0.55)), face = normalize(vec3(vAlong.mul(lean.x).add(vec2(vAlong.y.negate(), vAlong.x).mul(lean.y)), float(1).sub(r.mul(r)).max(0.05).sqrt()));
  const toSun = cameraViewMatrix.mul(vec4(uSunDir, 0)).xyz, lit = clamp(dot(face, toSun).mul(0.42).add(vSide.mul(0.34)).add(0.46).add(torn.mul(0.14)), 0, 1), through = pow(toSun.z.negate().max(0), 3).mul(float(1).sub(vSheet.mul(0.55)));
  const clot = smoothstep(-0.55, 0.60, torn.mul(0.75).add(strand.mul(0.85))), high = vHigh.sub(uAt.y).max(0); // the gaps between the clots are in shade
  const day = mix(vec3(0.15, 0.31, 0.35), vec3(1.10, 1.08, 1.02), smoothstep(0.12, 1.0, lit).mul(clot.mul(0.78).add(0.22))).add(vec3(1.0, 0.94, 0.82).mul(through.mul(clot).mul(0.7)));
  const night = mix(vec3(0.035, 0.085, 0.105), vec3(0.20, 0.62, 0.58), exp(high.mul(-0.95)).mul(clot.mul(0.7).add(0.3))).add(vec3(0.20, 0.16, 0.10).mul(clot).mul(smoothstep(0.4, 2.6, high))); // the pool's lamps from below, the hanging ones from above
  mat.colorNode = mix(mix(day, vec3(0.92, 0.96, 0.96).mul(lit.mul(0.5).add(0.62)), vSteam), night, uStylizedNight);
  const steam = pow(fade(0, 1.0, r.add(torn.mul(0.22))), 1.6).mul(0.20).mul(smoothstep(0.05, 0.35, vLife)).mul(fade(0.55, 1.0, vLife));
  mat.opacityNode = mix(mix(fade(0.2, 1.0, r).mul(0.85), sheet, vSheet), steam, vSteam).mul(smoothstep(0, 0.09, vHigh.sub(uAt.y))); // none of it shows under the water
  const water = new THREE.Mesh(geo, mat), foam = foamPatch({ at: [0, 0, 0], radius: 1.35 }, smoothstep(0.05, 0.5, uAge).mul(fade(uSpan.add(0.6), uSpan.add(2.2), uAge)));
  const group = new THREE.Group().add(foam, water);
  water.frustumCulled = false; water.renderOrder = 5; group.name = 'VFX_Thermal_Geyser'; group.visible = false; water.raycast = foam.raycast = () => {};
  let last = null;
  return {
    group,
    update(dt, eruptions, hidden) {
      const now = eruptions.at(-1);
      if (now && now !== last) { last = now; uAge.value = now.age ?? 0; uSpan.value = now.duration; uAt.value.set(now.x, -0.1, now.z); foam.position.set(now.x, -0.074, now.z); }
      uAge.value += dt;
      group.visible = !hidden && last !== null && uAge.value < uSpan.value + 2.2;
    },
  };
}

/** Drops thrown up from every landing, each on its own arc; one draw call. */
function spray() {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.CircleGeometry(1, 8)), from = [], toss = [];
  let n = 0;
  const next = (k) => (n * k) % 1; // an even, repeatable scatter
  for (const { at, radius, up, drops } of LANDINGS) {
    for (let i = 0; i < drops * 2; i++, n++) {
      const a = next(0.6180339887) * Math.PI * 2, r = radius * 0.34 * Math.sqrt(next(0.7548776662)), out = 0.15 + next(0.5698402910) * 0.62;
      from.push(at[0] + Math.cos(a) * r, at[1], at[2] + Math.sin(a) * r, next(0.8191725134));
      toss.push(Math.cos(a) * out, up * (0.35 + 0.65 * next(0.6710436067)), Math.sin(a) * out, 0.0024 + 0.0072 * next(0.5497004779) ** 3);
    }
  }
  geo.instanceCount = n;
  geo.setAttribute('source', new THREE.InstancedBufferAttribute(new Float32Array(from), 4));
  geo.setAttribute('toss', new THREE.InstancedBufferAttribute(new Float32Array(toss), 4));
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Landing_Spray', transparent: true, depthWrite: false });
  mat.vertexNode = Fn(() => {
    const f = attribute('source', 'vec4'), v = attribute('toss', 'vec4');
    const life = v.y.mul(2 / 9.8), t = fract(uTime.div(life.add(0.12)).add(f.w)).mul(life);
    const f2 = flight(f.xyz, v, t);
    return streaked(f2.at, f2.going, v.w, 0.9);
  })();
  mat.colorNode = vec3(0.86, 0.95, 0.95).mul(mix(vec3(1), vec3(0.36, 0.84, 0.82), uStylizedNight)); // lit like the foam it leaves
  mat.opacityNode = fade(0.1, 1.0, length(varying(positionGeometry.xy))).mul(0.62);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Landing_Spray';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

const TOWER = { x: 7.75, z: 13.2, bottom: -2.1 };
/** The middle of each duck riding up the glass tower (w: 1, or 0 for nobody). */
const uRiders = uniformArray(Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0))), riders = [0, 1, 2, 3].map((i) => uRiders.element(i));
/** Air rising up the glass tower: beads that swell and sway as they climb, clear but for a bright rim and a glint. */
function bubbles(count = 900) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.CircleGeometry(1, 20)), bead = [];
  for (let i = 1; i <= count; i++) bead.push((i * 0.6180339887) % 1, (i * 0.7548776662) % 1, (i * 0.5698402910) % 1, 0.0028 + 0.026 * ((i * 0.8191725134) % 1) ** 7);
  geo.instanceCount = count;
  geo.setAttribute('bead', new THREE.InstancedBufferAttribute(new Float32Array(bead), 4));
  const mat = new THREE.MeshBasicNodeMaterial({ name: 'M_Tower_Bubbles', transparent: true, depthWrite: false });
  mat.vertexNode = Fn(() => {
    const b = attribute('bead', 'vec4'), up = fract(b.x.add(uTime.mul(b.w.mul(3.2).add(0.12))));
    const turn = b.y.mul(6.283).add(up.mul(9)).add(sin(uTime.mul(2.6).add(b.x.mul(50))).mul(0.10)), r = b.z.mul(b.z).mul(0.36).add(0.05), flat = smoothstep(0.008, 0.024, b.w).mul(0.42);
    const center = vec3(cos(turn).mul(r).add(TOWER.x), mix(float(TOWER.bottom), float(LEVEL), up), sin(turn).mul(r).add(TOWER.z));
    const wobble = sin(uTime.mul(9).add(b.x.mul(40))).mul(0.12);
    const size = b.w.mul(up.mul(0.6).add(0.7)).mul(smoothstep(0, 0.03, up)).mul(fade(0.97, 1, up));
    const eye = cameraViewMatrix.mul(vec4(center, 1));
    return cameraProjectionMatrix.mul(vec4(eye.xy.add(positionGeometry.xy.mul(size).mul(vec2(wobble.add(1).add(flat.mul(0.4)), float(1).sub(wobble).sub(flat)))), eye.zw));
  })();
  const p = varying(positionGeometry.xy), r = length(p);
  // a bead of air in water is a mirror near its edge: sky in its upper half, dark water in its lower
  const rim = smoothstep(0.35, 0.95, r), glint = fade(0.10, 0.26, length(p.sub(vec2(-0.30, 0.40))));
  mat.colorNode = mix(vec3(0.05, 0.21, 0.21), vec3(0.88, 0.98, 0.98), clamp(smoothstep(-0.45, 0.75, p.y).add(glint), 0, 1)).mul(daylight().mul(0.8).add(0.2));
  mat.opacityNode = clamp(rim.mul(0.55).add(glint.mul(0.9)).add(0.10), 0, 1).mul(fade(0.86, 1.0, r));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Tower_Bubbles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7; // in front of the water they rise in
  return mesh;
}

/** A surface that adds only what it mirrors, and covers what is behind it with `tint` by `veil`. */
export function clearSurface(from, name, veil, tint, mirror = float(1)) {
  const m = new THREE.MeshStandardNodeMaterial({ name, color: 0x000000, metalness: 0, roughness: 0.05, transparent: true, depthWrite: false, side: from.side });
  m.outputNode = Fn(() => {
    const a = clamp(veil, 0.02, 0.96).toVar();
    return vec4(output.rgb.mul(mirror).div(a).add(tint), a);
  })();
  return m;
}
export const edge = () => pow(float(1).sub(clamp(abs(dot(normalView, positionViewDirection)), 0, 1)), 3);

/** Glass: clear face on, thick and faintly sea-green at its edges. */
export const glass = (from) => clearSurface(from, from.name, edge().mul(0.62).add(0.03), vec3(0.30, 0.46, 0.44).mul(daylight()));

/** The glasshouse's panes. `stuff` says where a point lies in its pane (xy, -1 to 1) and which pane it is (z): dirt gathers
 * in the putty's corners and runs down from it, a few panes are duller than their neighbours, and rain threads down them. */
export function roofGlass() {
  const s = attribute('stuff', 'vec4'), p = positionWorld, id = fract(s.z.mul(0.6180339)), rim = float(1).sub(max(abs(s.x), abs(s.y))).mul(0.5);
  const drip = noise(vec3(s.x.mul(9).add(s.z), s.y.mul(0.8), s.z)).mul(0.5).add(0.5).mul(smoothstep(-1.0, 1.0, s.y));
  const grime = clamp(fade(0, 0.13, rim.add(noise(p.mul(5)).mul(0.05))).mul(0.75).add(drip.mul(0.16)).add(smoothstep(0.62, 0.95, id).mul(noise(p.mul(2.3)).mul(0.3).add(0.5)).mul(0.5)), 0, 1).toVar();
  // rain runs down in threads that wander, gather and let go
  const threads = Fn(() => {
    const run = float(0).toVar(), rain = rainOn(vec3(p.x, 9, p.z)).toVar();
    If(rain.greaterThan(0.02), () => {
      const side = s.x.add(noise(vec3(p.y.mul(1.9), s.z, 3)).mul(0.22));
      run.assign(smoothstep(0.20, 0.60, noise(vec3(side.mul(5).add(s.z.mul(7)), p.y.mul(0.9).add(uTime.mul(1.5)), s.z))).mul(rain).mul(0.30));
    });
    return run;
  })();
  const m = clearSurface({ side: THREE.DoubleSide }, 'M_Rain_Glass', max(edge().mul(0.62).add(0.022).add(threads), grime.mul(0.30)), mix(vec3(0.20, 0.36, 0.36), vec3(0.085, 0.080, 0.055), grime).mul(daylight()), float(1).div(dot(output.rgb, vec3(0.8)).add(1)));
  // no two panes were puttied in quite flat, and old glass runs in waves: each throws back its own piece of the sky
  const wavy = (k, d) => noise(p.mul(k).add(s.z.mul(3.7)).add(d)), flaw = vec2(wavy(1.9, 0).add(wavy(5.3, 2).mul(0.35)), wavy(1.9, 9).add(wavy(5.3, 7).mul(0.35))).mul(0.075);
  m.forceSinglePass = true; // flat panes need no second drawing for their backs
  m.roughnessNode = float(0.09); // weathered: the sun or the moon in it is a broken gleam, not one blank white pane
  m.normalNode = normalView.add(vec3(vec2(id, fract(s.z.mul(0.7548777))).sub(0.5).mul(0.10).add(flaw), 0)).normalize();
  return m;
}

/** The jet up the middle of the lift: water that the air in it has turned white, and that leaps out at the top. */
function liftJet() {
  const N = 40, geo = new THREE.LatheGeometry(Array.from({ length: N + 1 }, (_, i) => { const y = -2.16 + (i / N) * 6.75, out = Math.max(0, y - LEVEL); return new THREE.Vector2(0.17 + 0.05 * Math.exp(-(y + 2.16) * 2.2) - 0.07 * Math.min(1, out * 2) + 0.10 * Math.max(0, out - 0.5), y); }), 28);
  const p = positionWorld, a = atan(p.z.sub(TOWER.z), p.x.sub(TOWER.x)), run = p.y.sub(uTime.mul(1.7)), ring = (k) => vec3(cos(a).mul(k), run.mul(k * 0.62), sin(a).mul(k));
  // a plume of fine bubbles, thick in the middle and thinning to nothing at its sides
  const strand = noise(ring(1.7)).add(noise(ring(4.6)).mul(0.6)).toVar(), grain = noise(p.mul(vec3(62, 40, 62)).sub(vec3(0, uTime.mul(62), 0))).mul(0.6).add(noise(p.mul(vec3(140, 95, 140)).sub(vec3(0, uTime.mul(120), 0))).mul(0.5));
  const facing = clamp(abs(dot(normalView, positionViewDirection)), 0, 1), out = smoothstep(LEVEL - 0.03, LEVEL + 0.05, p.y), white = smoothstep(-0.55, 0.85, strand.add(grain));
  const parted = riders.map((d) => fade(0.16, 0.36, length(p.sub(d.xyz))).mul(d.w)).reduce((a, b) => max(a, b)).mul(0.9).oneMinus(); // it breaks on whoever rides it, and goes round
  const m = clearSurface({ side: THREE.FrontSide }, 'M_Lift_Jet', mix(pow(facing, 1.6).mul(white.mul(0.60).add(0.05)), edge().mul(0.25).add(white.mul(0.66)), out).mul(parted), mix(vec3(0.10, 0.40, 0.40), vec3(0.88, 0.97, 0.97), white.mul(0.8).add(0.2)).mul(daylight().mul(0.85).add(0.15)), out);
  m.normalNode = normalView.add(vec3(strand.mul(0.4), noise(ring(3)).mul(0.3), 0)).normalize();
  const g = positionGeometry, sway = noise(vec3(g.y.mul(1.1).sub(uTime.mul(1.3)), 3, uTime.mul(0.4))).mul(0.05), swell = noise(vec3(g.x.mul(7), g.y.mul(2.3).sub(uTime.mul(3.9)), g.z.mul(7))).mul(0.30).add(1);
  m.positionNode = vec3(g.x.mul(swell).add(sway), g.y, g.z.mul(swell).add(sway));
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(TOWER.x, 0, TOWER.z); mesh.name = 'Lift_Jet'; mesh.renderOrder = 6; mesh.userData.level = true; mesh.raycast = () => {};
  return mesh;
}

/** What stands in the siphon: a pillar of clear green water. Water in the round is a strong lens: it shows what is behind it
 * turned about and squeezed together, dark at its sides, as a full glass does; but a duck in it, being near, only grows a
 * little. Froth lies on its surface. */
export function risingWater() {
  const p = positionWorld, turn = atan(p.z.sub(TOWER.z), p.x.sub(TOWER.x)), climb = p.y.sub(uTime.mul(0.55)), night = daylight().mul(0.85).add(0.15);
  const around = (k, y) => noise(vec3(cos(turn).mul(k), y, sin(turn).mul(k))), sway = around(2.2, climb.mul(1.3)), fine = around(8, climb.mul(4.5));
  const m = new THREE.MeshStandardNodeMaterial({ name: 'M_Rising_Water', color: 0x000000, metalness: 0, roughness: 0.04, transparent: true, depthWrite: false });
  m.normalNode = normalView.add(vec3(sway.mul(0.05).add(fine.mul(0.03)), sway.mul(0.03), 0)).normalize();
  m.outputNode = Fn(() => {
    const N = normalView.add(vec3(sway.mul(0.030).add(fine.mul(0.012)), sway.mul(0.016).add(fine.mul(0.010)), 0)).normalize(), face = clamp(dot(N, positionViewDirection), 0, 1), aslant = N.sub(positionViewDirection.mul(face)).toVar();
    const s = length(aslant).clamp(0.001, 0.985).toVar(), bend = tan(asin(s).sub(asin(s.div(1.33))).mul(2)).min(1.6).mul(0.55), toward = aslant.xy.div(s).mul(bend).toVar();
    const at = screenUV.add(vec2(toward.x.mul(cameraProjectionMatrix.element(0).x).mul(-0.5), toward.y.mul(cameraProjectionMatrix.element(1).y).mul(0.5))).toVar();
    at.assign(vec2(float(1).sub(abs(abs(at.x).sub(1))), float(1).sub(abs(abs(at.y).sub(1)))));
    const way = refract(positionViewDirection.negate(), N, 1 / 1.33).toVar(), inIt = float(0).toVar(), duckAt = vec2(0).toVar();
    const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    for (const d of riders) {
      const off = cameraViewMatrix.mul(vec4(d.xyz, 1)).xyz.sub(positionView), q = positionView.add(way.mul(dot(off, way).max(0))).toVar(), here = fade(0.32, 0.80, abs(dot(q.sub(positionView).sub(off), up))).mul(d.w).toVar();
      If(here.greaterThan(inIt), () => { inIt.assign(here); duckAt.assign(vec2(q.x.mul(cameraProjectionMatrix.element(0).x), q.y.mul(cameraProjectionMatrix.element(1).y).negate()).div(q.z.negate()).mul(0.5).add(0.5)); });
    }
    at.assign(mix(at, duckAt, inIt));
    const seen = viewportOpaqueMipTexture(at, smoothstep(0.1, 0.9, s).mul(1.6).add(1.0).mul(inIt.oneMinus())).rgb;
    const deep = sqrt(float(1).sub(s.mul(s))), body = seen.mul(mix(vec3(0.80, 0.95, 0.94), vec3(0.42, 0.80, 0.77), deep.mul(inIt.mul(-0.5).add(1)))).add(vec3(0.004, 0.034, 0.033).mul(deep).mul(night));
    const froth = fade(0.015, 0.085, abs(p.y.sub(LEVEL).add(fine.mul(0.03)).add(noise(p.mul(31).sub(vec3(0, uTime.mul(3), 0))).mul(0.03)))).mul(noise(p.mul(70).sub(vec3(0, uTime.mul(9), 0))).mul(0.5).add(0.62));
    return vec4(mix(body.mul(fade(0.86, 1.0, s).mul(0.55).add(0.45)).add(output.rgb), vec3(0.74, 0.92, 0.91).mul(night), clamp(froth, 0, 1).mul(0.8)), 1);
  })();
  return m;
}

/** Water falling freely, `around` metres along its edge and `down` metres below where it left: ropes that stretch, wrinkle
 * and tear white. `torn` (0..1) opens gaps between them. */
const ropes = (around, down) => { const run = down.sub(uTime.mul(1.9)); return noise(vec2(around.mul(26), run.mul(3.1))).add(noise(vec2(around.mul(61), run.mul(8))).mul(0.55)).add(noise(vec2(around.mul(9), run.mul(1.2))).mul(0.4)); };
function falling(name, around, down, torn) {
  const rope = ropes(around, down).toVar(), white = smoothstep(-0.10, 0.80, rope.add(down.mul(0.7)));
  const m = clearSurface({ side: THREE.DoubleSide }, name, edge().mul(0.35).add(0.16).add(white.mul(0.62)).mul(torn), mix(vec3(0.10, 0.36, 0.34), vec3(0.86, 0.95, 0.94), white).mul(daylight()));
  m.normalNode = normalView.add(vec3(noise(vec2(around.mul(24), down.sub(uTime.mul(1.9)).mul(3))).mul(0.5), rope.mul(0.22), 0)).normalize();
  return m;
}
/** Water lying in a bowl, stirred by what falls into it along the ring `at` metres from (x, z). */
function stirred(name, x, z, at, veil = 0.42) {
  const p = positionWorld, d = p.xz.sub(vec2(x, z)), r = length(d).max(0.01), off = abs(r.sub(at));
  // the net of light that its ripples throw on the bottom
  const net = pow(float(1).sub(abs(noise(vec3(p.xz.mul(11).add(noise(vec3(p.xz.mul(7), uTime.mul(0.7))).mul(0.9)), uTime.mul(0.8))))), 9).mul(0.55);
  const level = smoothstep(0.75, 0.995, normalWorldGeometry.y); // where it rounds a lip it is only a skin
  const boil = noise(vec3(p.xz.mul(17), uTime.mul(2.2))), fleck = noise(vec3(p.xz.mul(38), uTime.mul(3.1))).add(noise(vec3(p.xz.mul(97).add(boil), uTime.mul(3.7))).mul(0.6)), froth = fade(0.0, 0.16, off.add(boil.mul(0.07))).mul(smoothstep(-0.35, 0.75, fleck.add(boil.mul(0.5)))).toVar();
  const m = clearSurface({ side: THREE.FrontSide }, name, level.mul(veil - 0.10).add(0.10).add(froth.mul(0.5)), mix(vec3(0.016, 0.150, 0.125).add(vec3(0.42, 0.66, 0.56).mul(net).mul(level)), vec3(0.84, 0.94, 0.92), froth).mul(daylight()));
  const ring = sin(off.mul(74).sub(uTime.mul(12))).mul(0.24).mul(fade(0.02, 0.40, off)), tilt = d.div(r).mul(ring).add(vec2(boil, noise(vec3(p.xz.mul(17).add(7), uTime.mul(2.2)))).mul(0.13));
  m.roughnessNode = mix(float(0.05), float(0.5), froth);
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(tilt.x, 0, tilt.y))), 0)).xyz.normalize();
  return m;
}
/** The wall fountain's water, for the bowl, basin and spout that grounds.js gives. */
export function fountainWater({ spout: [sx, sy, sz], bowl: [bx, by, bz, br], basin: [cx, cy, cz, cr] }) {
  const group = new THREE.Group(), drop = sy - by, reach = bz - sz, add = (name, geo, mat, order) => { const o = new THREE.Mesh(geo, mat); o.name = name; o.renderOrder = order; o.raycast = () => {}; o.userData.level = true; group.add(o); };
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector3(sx, sy - drop * t * t, sz + reach * t); }));
  add('Fountain_Jet', new THREE.TubeGeometry(path, 24, 0.031, 14), falling('M_Fountain_Jet', uv().y.mul(0.2), uv().x.mul(uv().x).mul(drop), float(1)), 4);
  // brimful: level to the lip, then a skin that rounds it and creeps down the brass
  const LIP = br + 0.082, over = [[0, 0], [br * 0.5, 0], [br - 0.01, 0], [br + 0.030, -0.001], [br + 0.052, -0.006], [br + 0.069, -0.016], [br + 0.079, -0.034], [LIP, -0.060]];
  add('Fountain_Bowl', new THREE.LatheGeometry(over.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 72).translate(bx, by, bz), stirred('M_Fountain_Bowl', bx, bz, 0, 0.62), 2);
  // it lets go below the brass in a sheet that gathers into strings, and the strings into beads. Water keeps its own time as it
  // falls: what left the lip together stays together, so the pattern is laid out by seconds fallen, not by metres
  const high = by - 0.045 - cy, down = float(1).sub(uv().y).mul(high), fallen = down.add(0.004).mul(2 / 9.8).sqrt(), left = fallen.sub(uTime);
  // `many` strings round the lip, each in its own place and of its own weight: how much of it is here (x), and where across it (y)
  const strings = (many, seed) => {
    const u = uv().x.mul(many), k = floor(u).add(seed), own = (n) => fract(sin(k.mul(12.9898).add(n)).mul(43758.5453)), away = smoothstep(0.02, 0.22, down);
    const off = fract(u).sub(own(1).mul(0.5).add(0.25)).sub(noise(vec2(left.mul(1.5), k.mul(7.31))).mul(0.12).mul(away)).mul((Math.PI * 2 * LIP) / many);
    const bead = noise(vec2(left.mul(24), k.mul(3.77))), w = own(2).mul(0.0032).add(0.0020).add(fade(0.0, 0.050, down).mul(0.011)).mul(bead.mul(smoothstep(0.08, 0.45, down)).mul(1.5).add(1)).max(0.0002).toVar();
    const runs = smoothstep(0.28, 0.42, own(3).add(noise(vec2(uTime.mul(0.25), k.mul(5.1))).mul(0.35))).max(fade(0.0, 0.03, down));
    return vec3(fade(w.mul(0.62), w.add(length(fwidth(p)).mul(0.5)), abs(off)).mul(runs), off.div(w), bead);
  };
  const p = positionWorld, one = strings(46, 0).toVar(), two = strings(71, 100).toVar(), both = select(one.x.greaterThan(two.x), one, two).toVar(), across = clamp(both.y, -1, 1);
  const fall = clearSurface({ side: THREE.DoubleSide }, 'M_Fountain_Curtain', both.x.mul(across.mul(across).mul(0.42).add(0.20).add(smoothstep(0.1, 0.5, down).mul(0.16))), mix(vec3(0.16, 0.36, 0.34), vec3(0.80, 0.92, 0.91), across.mul(across).mul(0.6).add(0.2)).mul(daylight()), both.x);
  fall.normalNode = normalView.add(vec3(across.mul(1.1), both.z.mul(0.5), 0)).normalize();
  add('Fountain_Curtain', new THREE.CylinderGeometry(LIP + 0.001, LIP + 0.010, high, 128, 14, true).translate(bx, cy + high / 2, bz), fall, 4);
  const half = new THREE.Shape(); half.moveTo(-cr, cz - bz + 0.50); half.absarc(0, -(cz - bz), cr, Math.PI, 0, false); half.lineTo(cr, cz - bz + 0.50).closePath();
  add('Fountain_Basin', new THREE.ShapeGeometry(half, 40).rotateX(-Math.PI / 2).translate(cx, cy, bz), stirred('M_Fountain_Basin', bx, bz, LIP + 0.01), 2);
  group.name = 'Fountain_Water';
  return group;
}

/** A spring falling from a spout into a tub: where it leaves, where it lands, and the tub's [x, y, z, radius]. */
export function springWater({ from, to, tub: [x, y, z, r] }) {
  const group = new THREE.Group(), drop = from.y - to.y, add = (name, geo, mat, order) => { const o = new THREE.Mesh(geo, mat); o.name = name; o.renderOrder = order; o.raycast = () => {}; o.userData.level = true; group.add(o); };
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return new THREE.Vector3(from.x + (to.x - from.x) * t, from.y - drop * t * t, from.z + (to.z - from.z) * t); }));
  add('Spring_Jet', new THREE.TubeGeometry(path, 24, 0.030, 14), falling('M_Spring_Jet', uv().y.mul(0.2), uv().x.mul(drop), float(1)), 4);
  add('Spring_Tub', new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2).translate(x, y, z), stirred('M_Spring_Tub', to.x, to.z, 0), 2);
  group.name = 'Spring_Water';
  return group;
}

/** Water hurrying through the glass tube: it runs along the bottom, and climbs the walls where the tube stands upright. */
export function tubeWater() {
  const s = attribute('stuff', 'vec4'), n = normalWorldGeometry.y, run = s.x.sub(uTime.mul(1.35)), a = s.y.mul(2.4);
  const swirl = noise(vec3(run.mul(1.5), cos(a).mul(1.4), sin(a).mul(1.4))).toVar(), fine = noise(vec3(run.mul(4.2), cos(a).mul(5), sin(a).mul(5)));
  const fill = smoothstep(0.30, -0.12, n.add(swirl.mul(0.30))).toVar(), air = smoothstep(0.10, 0.62, swirl.add(fine.mul(0.6))).toVar(), brim = fade(0.0, 0.16, abs(n.add(swirl.mul(0.30)).sub(0.10)));
  const white = clamp(air.mul(0.75).add(brim.mul(0.5)), 0, 1).mul(fill.mul(0.85).add(0.15));
  const m = clearSurface({ side: THREE.DoubleSide }, 'M_Tube_Water', fill.mul(0.26).add(white.mul(0.42)).add(edge().mul(fill).mul(0.25)), mix(vec3(0.030, 0.230, 0.215), vec3(0.78, 0.93, 0.92), white).mul(daylight().mul(0.85).add(0.15)), fill.mul(0.8).add(0.1));
  m.normalNode = normalView.add(vec3(swirl.mul(0.30).add(fine.mul(0.18)), swirl.mul(0.2), 0)).normalize();
  return m;
}

/** The slide's stream: it fills the trough's bottom and leans outward in the bends. uv: metres across, metres down the run. */
function slideStream() {
  const line = slideLine(60), DEEP = 0.075, ACROSS = 14, P = [], U = [], B = [], H = [], I = [], bed = (d) => 0.55 * d * d + 1.3 * d ** 4 - 0.06;
  const way = line.map((_, k) => { const a = line[Math.max(0, k - 5)], b = line[Math.min(line.length - 1, k + 5)], n = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / n, (b[2] - a[2]) / n]; });
  line.forEach(([x, y, z, s], k) => {
    const [tx, tz] = way[k], i = Math.max(0, k - 5), j = Math.min(line.length - 1, k + 5), run = Math.hypot(line[j][0] - line[i][0], line[j][2] - line[i][2]), drop = line[j][1] - line[i][1], fall = [run / Math.hypot(run, drop), drop / Math.hypot(run, drop)], bend = ((way[j][0] - way[i][0]) * -tz + (way[j][1] - way[i][1]) * tx) / Math.max(0.05, line[j][3] - line[i][3]);
    const lean = THREE.MathUtils.clamp(-bend * 0.42, -0.30, 0.30), brim = (sign) => { let d = 0; while (d < 0.62 && bed(d) < DEEP + lean * sign * d) d += 0.004; return sign * d; }, l = brim(-1), r = brim(1);
    for (let q = 0; q <= ACROSS; q++) { const d = l + ((r - l) * q) / ACROSS; P.push(x - tz * d, y + DEEP + lean * d, z + tx * d); U.push(d, s); H.push(tx * fall[0], fall[1], tz * fall[0]); B.push(Math.abs((2 * q) / ACROSS - 1)); if (k && q) { const c = k * (ACROSS + 1) + q, e = c - ACROSS - 1; I.push(e - 1, e, c - 1, e, c, c - 1); } }
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('brim', new THREE.Float32BufferAttribute(B, 1)); geo.setAttribute('heading', new THREE.Float32BufferAttribute(H, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const d = uv().x, s = uv().y, brim = attribute('brim', 'float'), night = daylight();
  // Clear water a hand deep over copper. It runs fastest in the middle, so what it carries is drawn out along the run; two
  // copies of its wrinkles trade places before the shear has pulled either to threads.
  const flow = Fn(() => {
    const speed = mix(float(1.9), float(0.8), brim.mul(brim)), sum = vec4(0).toVar(); // slope down the run, slope across, froth, height
    for (const k of [0, 0.5]) {
      const turn = uTime.mul(0.7).add(k), part = fract(turn), x = s.sub(speed.mul(part.sub(0.5)).div(0.7)).toVar(), at = floor(turn).mul(5.3).add(k * 9);
      const long = noise(vec3(d.mul(9), x.mul(1.5), at)), short = noise(vec3(d.mul(16), x.mul(5.2), at.add(3))), chop = noise(vec3(d.mul(27), x.mul(13), at.add(6))), fine = noise(vec3(d.mul(58), x.mul(34), at.add(9)));
      const fleck = noise(vec3(d.mul(70), x.mul(19), at.add(12))).add(noise(vec3(d.mul(31), x.mul(6), at.add(15))).mul(0.8)).add(long.mul(0.5));
      sum.addAssign(vec4(short.mul(0.16).add(chop.mul(0.24)).add(fine.mul(0.20)), long.mul(0.20).add(short.mul(0.16)).add(noise(vec3(d.mul(27), x.mul(13), at.add(20))).mul(0.18)).add(fine.mul(0.12)), fleck, long.mul(0.6).add(short.mul(0.4))).mul(float(1).sub(abs(part.mul(2).sub(1)))));
    }
    // swells that chase one another down the trough: a long back, a short steep front, bowed forward in the middle
    const q = s.sub(uTime.mul(1.55)).add(d.mul(d).mul(1.7)).add(sum.w.mul(0.10)).div(0.46), k = floor(q), one = fract(sin(k.mul(12.9898)).mul(43758.5453)), f = fract(q.add(one.mul(0.35))), tall = one.mul(0.75).add(0.25).mul(fade(0.55, 0.95, brim));
    const front = smoothstep(0.80, 0.90, f).mul(fade(0.94, 1.0, f)).mul(tall);
    sum.x.addAssign(front.mul(0.55).sub(f.mul(fade(0.70, 0.85, f)).mul(tall).mul(0.09)));
    // froth: a line of it at the brim, where the bends throw the water, some at the steepest fronts, a churn at either end
    const shore = smoothstep(0.80, 0.97, brim).mul(0.62), ends = max(fade(0.0, 0.7, s), smoothstep(line.at(-1)[3] - 0.8, line.at(-1)[3], s)).mul(0.55);
    const white = smoothstep(0.30, 0.95, sum.z.add(shore).add(front.mul(0.22)).add(ends).sub(0.10)).mul(fade(0.94, 1.0, brim.add(sum.z.mul(0.05))));
    return vec4(sum.x, sum.y, white, sum.w);
  })().toVar();
  const white = flow.z, thin = fade(0.80, 0.99, brim.add(flow.w.mul(0.07))), lens = float(1).sub(brim.mul(brim));
  const m = clearSurface({ side: THREE.DoubleSide }, 'M_Slide_Stream', edge().mul(0.30).add(lens.mul(0.34)).add(0.04).add(white.mul(0.62)).mul(thin), mix(vec3(0.030, 0.205, 0.205), vec3(0.84, 0.93, 0.92), clamp(white.mul(1.5), 0, 1)).mul(night), thin);
  m.positionNode = positionLocal.add(vec3(0, noise(vec3(d.mul(6), s.sub(uTime.mul(1.55)).mul(2.1), 3)).mul(0.012).mul(brim.oneMinus()), 0));
  m.roughnessNode = mix(float(0.15), float(0.5), white); // (finer ripples than it draws: a sharper sheet would show every lamp as a gold thread)
  const up = normalize(normalWorldGeometry.mul(select(normalWorldGeometry.y.lessThan(0), -1, 1))), down = attribute('heading', 'vec3'), side = normalize(down.cross(up));
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(up.add(down.mul(flow.x)).add(side.mul(flow.y))), 0)).xyz.normalize();
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'Slide_Stream'; mesh.renderOrder = 3; mesh.raycast = () => {};
  return mesh;
}

/** The slide's water leaving its lip: a thin sheet that arcs down to the pool, drawing in and tearing white as it falls. */
function lipFall() {
  const line = slideLine(), end = new THREE.Vector3(...line.at(-1)), dir = end.clone().sub(new THREE.Vector3(...line.at(-6))).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), SPEED = 1.75, FALL = 0.32, HALF = 0.36;
  const geo = new THREE.PlaneGeometry(1, 1, 28, 16), pos = geo.attributes.position, at = geo.attributes.uv, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // (the trough's bed, as in terrace.js, flattening as it falls)
    const t = (1 - at.getY(i)) * (FALL + 0.12) - 0.12, d = (at.getX(i) - 0.5) * 2 * HALF, free = Math.max(0, t);
    v.copy(end).addScaledVector(dir, SPEED * t).addScaledVector(side, d * (1 - 0.8 * free));
    pos.setXYZ(i, v.x, v.y + (0.55 * d * d + 1.3 * d ** 4 - 0.06) * (1 - free / FALL * 0.6) + 0.018 - 4.9 * free * free, v.z);
    at.setXY(i, d, t * SPEED);
  }
  geo.computeVertexNormals();
  const x = uv().x, s = uv().y, run = s.sub(uTime.mul(1.9));
  const rope = noise(vec2(x.mul(24), run.mul(2.6))).add(noise(vec2(x.mul(61), run.mul(7))).mul(0.55)), low = smoothstep(-0.05, 0.5, s);
  const white = smoothstep(mix(float(0.55), float(-0.15), low), 0.95, rope), torn = fade(0.82, 1.18, abs(x).div(HALF).add(rope.mul(0.14)).add(low.mul(0.12)));
  const m = clearSurface({ side: THREE.DoubleSide }, 'M_Slide_Fall', edge().mul(0.35).add(0.36).add(white.mul(0.58)).mul(torn).mul(smoothstep(-0.2, -0.04, s)), mix(vec3(0.10, 0.36, 0.35), vec3(0.86, 0.95, 0.95), white).mul(daylight()).mul(torn));
  m.normalNode = normalView.add(vec3(noise(vec2(x.mul(24), run.mul(2.6))).mul(0.5), noise(vec2(x.mul(20), run.mul(6))).mul(0.3), 0)).normalize();
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'Slide_Lip_Fall'; mesh.renderOrder = 4; mesh.raycast = () => {};
  return mesh;
}

/** Dresses the loaded chunk's glass and running water. Call after it is stylized; `tickWaterworks(t, ducks)` moves it. */
export function dressWaterworks(root, scene) {
  let landed = false;
  root.traverse((o) => {
    if (o.isMesh && o.material?.name === 'M_Splash_Foam') { o.visible = false; landed = true; }
  });
  if (landed) scene.add(...LANDINGS.map((l) => foamPatch(l)), spray(), bubbles(), liftJet(), slideStream(), lipFall());
}

/** `ducks`: all of the map's ({ obj }); those in the tower's water are seen through it as they are. */
export function tickWaterworks(t, ducks = []) {
  uTime.value = t; let n = 0;
  for (const { obj: { visible, position: at } } of ducks) if (visible && n < riders.length && at.y < LEVEL + 0.3 && Math.hypot(at.x - TOWER.x, at.z - TOWER.z) < 0.9) uRiders.array[n++].set(at.x, at.y + 0.12, at.z, 1);
  while (n < riders.length) uRiders.array[n++].w = 0;
}
