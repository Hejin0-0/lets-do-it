import * as THREE from 'three/webgpu';
import { Fn, attribute, dot, normalize, normalWorldGeometry, positionWorld, uniform, float, vec2, vec3, mix, step, smoothstep, exp, clamp, floor, fract, length, hash, positionLocal, positionGeometry, normalLocal, uv, vec4, cameraProjectionMatrix, modelViewMatrix } from 'three/tsl';
import { hazeToward } from './cloud-sky.js';
import { createSkyDomeNodeMaterial, createCoastalOceanNodeMaterial } from './tsl-shaders.js';
import { shoreField, shoreRocks } from './shore.js';
import { PILES } from './pier.js';
import { noise } from './noise.js';
import { swirl } from './shapes.js';

const TAU = Math.PI * 2;

function setLinearRgb(target, rgb) {
  target.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
}

/** The islands across the bay: three ranges one behind another, each paler with distance. Each is ground with a depth to it:
 * spurs run down from its crest with gullies between them, woods lie over it, and it ends in cliffs and pale beaches; a few
 * house lights at night and a lighthouse on the nearest. One draw for the land. */
function buildDistantHorizonHeadlands(sky) {
  const SEGS = 2600, SEA = -4.3;
  const bump = (a, at, wide) => { const d = (((((a - at) % TAU) + TAU + Math.PI) % TAU) - Math.PI) / wide; return Math.exp(-d * d); };
  // ground noise that closes on itself once round the horizon: `k` cells to the radian
  const rough = (a, k, seed) => swirl(Math.cos(a) * k, Math.sin(a) * k, 0, seed), sharp = (n) => 1 - Math.abs(n);
  // a crest worn by rain: broad summits and saddles, then ever smaller knolls
  const crest = (a, seed) => 0.62 + 0.42 * rough(a, 3.1, seed) + 0.26 * rough(a, 8.3, seed + 1) + 0.13 * sharp(rough(a, 19, seed + 2)) + 0.07 * rough(a, 47, seed + 3) + 0.030 * rough(a, 130, seed + 4);
  const LAYERS = [ // radius, how far into the haze, height (m) at an angle
    [345, 0.70, (a) => 33 * crest(a, 3) * Math.min(1, bump(a, -1.9, 0.75) + 0.8 * bump(a, 0.35, 0.5) + 0.7 * bump(a, 2.6, 0.45))],
    [300, 0.50, (a) => 23 * crest(a, 11) * Math.min(1, bump(a, -2.35, 0.34) + 0.7 * bump(a, -0.85, 0.2) + 0.8 * bump(a, 1.5, 0.3))],
    [246, 0.27, (a) => 13 * crest(a, 23) * Math.min(1, bump(a, -1.62, 0.085) + 0.9 * bump(a, 2.206, 0.11) + 0.5 * bump(a, -2.75, 0.06) + 0.6 * bump(a, 0.02, 0.07))],
  ];
  const pos = [], land = [], idx = [];
  LAYERS.forEach(([radius, haze, height], n) => {
    const ROWS = [20, 18, 14][n];
    let last = -1;
    for (let i = 0; i <= SEGS; i++) {
      const a = (i / SEGS) * TAU, rise = height(a) - 0.8; if (rise < -0.7) { last = -1; continue; }
      const start = pos.length / 3, top = Math.max(rise, 0), deep = Math.min(top * (1.9 + 0.5 * rough(a, 23, n + 40)) + 4, 42 + 4 * rough(a, 23, n + 40)); // how far its foot stands out toward us: never as far as the range in front
      for (let j = 0; j < ROWS; j++) {
        const u = j / (ROWS - 1), w = 1 - u, D = radius - deep * w; // u: 0 at the shore, 1 on the crest
        // rain has cut it into spurs with valleys between, great ones first, then their side valleys; they run down and aslant
        const X = Math.cos(a) * (radius - deep * w * 0.62), Z = Math.sin(a) * (radius - deep * w * 0.62), wx = swirl(X * 0.05, Z * 0.05, 3, n + 90) * 7, wz = swirl(X * 0.05, Z * 0.05, 8, n + 91) * 7;
        const cut = (k, seed) => Math.abs(swirl((X + wx) * k, (Z + wz) * k, seed, seed)), size = 8 / (top + 6);
        const worn = cut(0.20 * size + 0.030, n + 50) * 0.95 + cut(0.45 * size + 0.07, n + 60) * 0.42 + cut(0.24, n + 70) * 0.18;
        const cliff = Math.min(1, u * 14) * Math.min(0.30 * top, 0.55 + 0.75 * Math.max(0, rough(a, 41, n + 80) + 0.25)), body = (top - cliff) * u ** 0.92 * (1 - 0.72 * worn * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7);
        const h = u === 1 ? rise : u === 0 ? -0.2 : Math.min(cliff + body, rise);
        pos.push(Math.cos(a) * D, SEA + h, Math.sin(a) * D); land.push(a, h, haze, Math.min(1, u * 4) * Math.min(1, worn));
        if (last >= 0 && j) { const p = last + j, q = start + j; idx.push(p - 1, q - 1, p, p, q - 1, q); }
      }
      last = start;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('land', new THREE.Float32BufferAttribute(land, 4));
  geo.setIndex(idx); geo.computeVertexNormals();

  const uHaze = uniform(new THREE.Color()), uSun = uniform(new THREE.Color()), uNight = uniform(0), uOvercast = uniform(0);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  mat.colorNode = Fn(() => {
    const at = attribute('land', 'vec4'), a = at.x, h = at.y, away = at.z, p = positionWorld, N = normalize(normalWorldGeometry);
    const flat = N.y.abs(), out = vec3(N.x, flat, N.z).toVar();
    // tree upon tree: each crown a small dome with its own light and dark side, thinner on the steeps
    const crowns = vec3(noise(p.mul(1.5)), noise(p.mul(1.5).add(7)), noise(p.mul(1.5).add(19))).mul(0.62).add(vec3(noise(p.mul(3.4)), noise(p.mul(3.4).add(5)), noise(p.mul(3.4).add(23))).mul(0.42));
    const stand = noise(p.mul(0.23)).mul(0.6).add(noise(p.mul(0.61)).mul(0.4)), steep = float(1).sub(smoothstep(0.36, 0.62, flat.add(crowns.y.mul(0.10))));
    const bare = clamp(steep.mul(smoothstep(-0.25, 0.30, stand)).add(float(1).sub(smoothstep(0.55, 1.35, h.add(stand.mul(1.1)))).mul(0.95)), 0, 1).toVar(); // rock on the steeps and along the shore
    out.assign(normalize(out.add(crowns.mul(mix(float(0.95), float(0.45), bare)))));
    const sun = clamp(dot(out, sky.uSunDir), 0, 1), dell = float(1).sub(at.w.mul(0.45));
    const wood = mix(mix(vec3(0.026, 0.052, 0.024), vec3(0.060, 0.086, 0.030), clamp(stand.add(0.5), 0, 1)), vec3(0.205, 0.180, 0.145).mul(noise(vec3(p.x.mul(1.1), p.y.mul(5), p.z.mul(1.1))).mul(0.30).add(0.85)), bare).toVar();
    wood.assign(mix(wood, vec3(0.42, 0.37, 0.28), float(1).sub(smoothstep(0.22, 0.42, h)).mul(smoothstep(0.0, 0.25, noise(p.mul(0.09)))))); // beaches
    const lit = wood.mul(uSun.mul(sun.mul(2.9)).add(sky.uSky.mul(out.y.mul(0.5).add(0.6)).mul(0.62))).mul(dell).mul(mix(1.0, 0.30, uNight));
    const mist = exp(h.mul(-0.42)).mul(0.22);
    const col = mix(lit, hazeToward(sky, positionLocal).mul(mix(0.96, 0.62, uNight)), clamp(away.add(mist).add(uOvercast.mul(0.25)), 0.0, 0.97)).toVar();
    // a line of broken water along the foot
    col.addAssign(uSun.mul(0.30).mul(float(1).sub(smoothstep(0.04, 0.16, h))).mul(smoothstep(-0.1, 0.4, noise(p.mul(0.5)))).mul(float(1).sub(away)));
    // house lights along the nearest shores
    const cell = floor(a.mul(620.0)), pick = hash(cell.add(4000.0));
    const spot = float(1).sub(smoothstep(0.12, 0.42, length(vec2(fract(a.mul(620.0)).sub(0.5), h.sub(pick.mul(37.0).fract().mul(1.6).add(0.9)).mul(1.6)))));
    col.addAssign(vec3(1.5, 0.92, 0.42).mul(spot).mul(step(0.90, pick)).mul(step(away, 0.55)).mul(smoothstep(0.35, 0.8, uNight)));
    return col;
  })();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SanctuaryHorizonHeadlands';
  mesh.renderOrder = 11;
  mesh.frustumCulled = false;

  // The lighthouse on the nearest island: a tapered white tower, its gallery and lantern room, ten metres in all.
  const at = 2.2064, foot = SEA + LAYERS[2][2](at) - 1.2, uBeam = uniform(0);
  const tower = new THREE.Mesh(
    new THREE.LatheGeometry([[1.5, 0], [1.36, 0.9], [1.0, 7.2], [1.4, 7.35], [1.4, 7.62], [0.76, 7.64], [0.76, 8.9], [1.0, 8.95], [0.5, 9.5], [0.08, 9.8], [0, 10.4]].map(([x, y]) => new THREE.Vector2(x, y)), 24),
    new THREE.MeshBasicNodeMaterial({ fog: false }),
  );
  const up = positionLocal.y, room = smoothstep(7.62, 7.66, up).mul(float(1).sub(smoothstep(8.88, 8.92, up))), dark = smoothstep(7.2, 7.3, up);
  const paint = mix(mix(vec3(0.80, 0.78, 0.72), vec3(0.26, 0.06, 0.045), dark), vec3(0.10, 0.12, 0.13), room);
  tower.material.colorNode = mix(paint.mul(uSun.mul(normalLocal.x.mul(0.45).add(0.62)).add(0.05)).mul(mix(1.0, 0.18, uNight)), uHaze.mul(mix(0.96, 0.62, uNight)), 0.30)
    .add(vec3(1.0, 0.70, 0.32).mul(room).mul(uBeam.mul(2.0).add(0.5)).mul(smoothstep(0.22, 0.5, uNight)));
  tower.name = 'SanctuaryDistantLighthouse';
  tower.position.set(Math.cos(at) * 246, foot, Math.sin(at) * 246);
  // its lamp in the haze, widest as the beam sweeps past
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  glow.material.vertexNode = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(0, 0, 0, 1)).add(vec4(positionGeometry.xy.mul(9), 2, 0)));
  const off = length(uv().sub(0.5).mul(2)), halo = (tight) => exp(off.mul(off).mul(-tight)).mul(smoothstep(1.0, 0.6, off));
  glow.material.colorNode = vec3(1.0, 0.70, 0.34).mul(halo(260).mul(uBeam.mul(2.6).add(0.5)).add(halo(9).mul(uBeam).mul(0.30))).mul(smoothstep(0.22, 0.5, uNight));
  glow.position.copy(tower.position); glow.position.y += 8.3;
  glow.frustumCulled = false; glow.raycast = () => {};

  return { mesh, geo, mat, tower, glow, uBeam, uHaze, uSun, uNight, uOvercast };
}

/**
 * Stylized coastal ocean, distant misty headlands & 24h sky dome
 * synced directly to src/pool/daylight.js and weather overcast state.
 */
export function createOceanBackdrop(scene) {
  const group = new THREE.Group();
  group.name = 'SanctuaryOceanBackdrop';

  const { material: skyMat, uniforms: skyUniforms, clouds } = createSkyDomeNodeMaterial();
  const skyGeo = new THREE.SphereGeometry(390, 36, 22);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SanctuarySkyDome';
  skyMesh.renderOrder = 12; // sea, hills and sky come last of all that is solid: most of them is hidden
  group.add(skyMesh);

  const rocks = shoreRocks(), shore = shoreField(rocks);
  const { material: oceanMat, uniforms: oceanUniforms, waves, land } = createCoastalOceanNodeMaterial({ shore, clouds, posts: PILES });
  const oceanGeo = new THREE.RingGeometry(0.1, 368, 128, 72); // round, so that the horizon is as far away on every side
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = 'SanctuaryCoastalOcean';
  oceanMesh.position.set(0, -4.15, 0);
  oceanMesh.renderOrder = 10;
  group.add(oceanMesh);

  const headlands = buildDistantHorizonHeadlands(skyUniforms);
  group.add(headlands.mesh);
  group.add(headlands.tower, headlands.glow);

  scene.add(group);

  function update(t, dl, overcast = 0.0, auroraBoost = 0.0) {
    skyUniforms.uTime.value = t;
    oceanUniforms.uTime.value = t;
    skyUniforms.uOvercast.value = overcast;
    oceanUniforms.uOvercast.value = overcast;
    if (skyUniforms.uAuroraBoost) skyUniforms.uAuroraBoost.value = auroraBoost;
    if (oceanUniforms.uAuroraBoost) oceanUniforms.uAuroraBoost.value = auroraBoost;

    headlands.uBeam.value = Math.pow(0.5 + 0.5 * Math.sin(t * 1.4), 10.0); // the lighthouse's beam comes round every 4.5 s
    if (!dl) return;

    setLinearRgb(skyUniforms.uSky.value, dl.sky);
    setLinearRgb(skyUniforms.uHaze.value, dl.haze);
    setLinearRgb(skyUniforms.uSunTint.value, dl.tint);
    skyUniforms.uSunDir.value.set(dl.dir[0], Math.max(0.03, dl.dir[1]), dl.dir[2]).normalize();
    skyUniforms.uNight.value = dl.night;

    setLinearRgb(oceanUniforms.uSea.value, dl.sea);
    setLinearRgb(oceanUniforms.uSky.value, dl.sky);
    setLinearRgb(oceanUniforms.uShallow.value, dl.shallow);
    setLinearRgb(oceanUniforms.uHaze.value, dl.haze);
    setLinearRgb(oceanUniforms.uSunTint.value, dl.tint);
    oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
    oceanUniforms.uNight.value = dl.night;

    headlands.uHaze.value.copy(skyUniforms.uHaze.value);
    headlands.uSun.value.copy(skyUniforms.uSunTint.value);
    headlands.uNight.value = dl.night;
    headlands.uOvercast.value = overcast;
    headlands.glow.visible = dl.night > 0.22;
  }

  function dispose() {
    skyGeo.dispose();
    skyMat.dispose();
    oceanGeo.dispose();
    oceanMat.dispose();
    waves.dispose();
    clouds.dispose();
    shore.texture.dispose();
    headlands.geo.dispose();
    headlands.mat.dispose();
    for (const m of [headlands.tower, headlands.glow]) { m.geometry.dispose(); m.material.dispose(); }
    scene.remove(group);
  }

  /** From now on the shadows `sun` throws fall on the sea too. */
  const shadeSea = (sun) => { if (land.sun || !sun.shadow.map) return; land.sun = sun; oceanMat.needsUpdate = true; };

  return { shadeSea, group, skyMesh, oceanMesh, rocks, waves, clouds, update, dispose };
}
