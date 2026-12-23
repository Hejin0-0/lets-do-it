import * as THREE from 'three/webgpu';
import {
  Fn, abs, instanceIndex, texture, uniform, float, vec2, vec3, uv, sin, length, smoothstep, mix, positionWorld,
  cameraPosition, If, atan, exp, fract, fwidth, materialOpacity, max, positionGeometry, pow, select, sqrt, vec4,
} from 'three/tsl';
import { noise } from './noise.js';
import { createGeyser } from './waterworks.js';
import { uStylizedNight } from './stylized-look.js';

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Soft cloudy noise that repeats without a seam, 0 to 1. */
function mistTexture(rng, size = 128) {
  const data = new Uint8Array(size * size), ease = (t) => t * t * (3 - 2 * t);
  const sum = new Float32Array(size * size);
  for (let cells = 4, gain = 0.5; cells <= 32; cells *= 2, gain *= 0.5) {
    const lattice = Float32Array.from({ length: cells * cells }, rng), at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v), s = ease(u - i), t = ease(v - j);
      sum[y * size + x] += gain * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
    }
  }
  const sorted = [...sum].sort((a, b) => a - b), low = sorted[0], span = sorted[sorted.length - 1] - low;
  sum.forEach((v, i) => { data[i] = ((v - low) / span) * 255; });
  const map = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const FLOATING = ['yuzu', 'hinoki', 'sakura', 'starlight'];

/** What floats on each bath, drawn on one disc: yuzu slices, rounds of cypress wood, cherry blossom, points of starlight. */
function createFloatingBathMaterial() {
  const uKind = uniform(0);
  const material = new THREE.MeshBasicNodeMaterial({ name: 'M_Floating_Bath', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const look = Fn(() => {
    const q = positionGeometry.xz, r = length(q), turn = atan(q.y, q.x).div(Math.PI * 2), soft = max(fwidth(r), 0.012);
    const inside = (edge) => float(1).sub(smoothstep(edge.sub(soft), edge.add(soft), r));
    const out = vec4(0).toVar();
    If(uKind.lessThan(0.5), () => {
      // rind, pith, and nine segments of flesh parted by thin skins
      const s = abs(fract(turn.mul(9)).sub(0.5)), skin = smoothstep(0.03, 0.09, float(0.5).sub(s).mul(r)), flesh = skin.mul(inside(float(0.76))).mul(smoothstep(0.08, 0.14, r));
      const pulp = mix(vec3(0.90, 0.50, 0.03), vec3(1.0, 0.72, 0.16), noise(vec2(turn.mul(90), r.mul(3))).mul(0.5).add(0.5));
      out.assign(vec4(mix(mix(vec3(0.95, 0.86, 0.52), pulp, flesh), vec3(0.93, 0.52, 0.02), smoothstep(0.86, 0.90, r)), inside(float(0.97))));
    }).ElseIf(uKind.lessThan(1.5), () => {
      const ring = sin(r.add(noise(q.mul(2.2)).mul(0.07)).mul(52)).mul(0.5).add(0.5);
      out.assign(vec4(mix(mix(vec3(0.66, 0.43, 0.22), vec3(0.42, 0.22, 0.09), ring.mul(0.6)), vec3(0.20, 0.10, 0.045), smoothstep(0.88, 0.92, r)), inside(float(0.97))));
    }).ElseIf(uKind.lessThan(2.5), () => {
      const s = abs(fract(turn.mul(5)).sub(0.5)).mul(2); // 0 along a petal's middle, 1 between two petals
      const edge = float(0.96).mul(sqrt(max(float(1).sub(pow(s, 3.2)), 0.02))).sub(float(1).sub(smoothstep(0.0, 0.16, s)).mul(0.14));
      const petal = mix(vec3(0.84, 0.24, 0.38), vec3(0.99, 0.74, 0.81), smoothstep(0.08, 0.55, r));
      const thread = smoothstep(0.62, 0.9, sin(turn.mul(Math.PI * 2 * 15))).mul(float(1).sub(smoothstep(0.26, 0.34, r)));
      out.assign(vec4(mix(petal, vec3(0.98, 0.80, 0.30), thread), inside(edge)));
    }).Else(() => {
      const core = exp(r.mul(r).mul(-160)), halo = exp(r.mul(r).mul(-7)).sub(0.0009).max(0); // a point, and the little it lights of the water
      out.assign(vec4(mix(vec3(0.16, 0.62, 0.80), vec3(0.85, 1.0, 1.0), core), core.mul(0.9).add(halo.mul(0.16))));
    });
    return out;
  })().toVar();
  material.colorNode = look.xyz.mul(mix(float(1), select(uKind.greaterThan(2.5), float(1), float(0.18)), uStylizedNight));
  material.opacityNode = look.w.mul(materialOpacity);
  return { material, uKind };
}

export function createSanctuarySpectacleVfx(scene, seed = 1968) {
  const rng = createRng(seed);
  const group = new THREE.Group();
  group.name = 'Sanctuary_Spectacle_VFX';
  scene.add(group);

  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _sc = new THREE.Vector3();
  const _col = new THREE.Color();
  const _eul = new THREE.Euler();

  // ---- 1. Hot-spring steam: tall soft wisps standing on the water, turned to the camera about their own height. The cards
  // stay put; what rises is the noise that eats them away, so nothing pops in or out ----
  const STEAM_COUNT = 30;
  const steamData = Array.from({ length: STEAM_COUNT }, (_, i) => {
    const inGrotto = i >= 20;
    return {
      x: inGrotto ? (-2.6 + rng() * 9.6) : (-1.6 + rng() * 10.6),
      y: inGrotto ? -2.2 : -0.12,
      z: inGrotto ? (10.2 + rng() * 5.6) : (-3.9 + rng() * 6.6),
      w: 1.5 + rng() * 1.5,
      h: 1.5 + rng() * 1.5,
    };
  });

  const uSteamTime = uniform(0.0);
  const uSteamOpacity = uniform(0.22);
  const uSteamTint = uniform(new THREE.Color(0.92, 0.96, 0.98));
  const mist = mistTexture(rng);

  const steamGeo = new THREE.PlaneGeometry(1.0, 1.0).translate(0, 0.5, 0);
  const steamMat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_HotSpring_Steam_TSL',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  steamMat.colorNode = uSteamTint;
  steamMat.opacityNode = Fn(() => {
    const seed = float(instanceIndex).mul(0.37), p = uv(), up = p.y;
    // the plume leans and curls more the higher it is
    const curl = texture(mist, vec2(seed.add(p.x.mul(0.22)), up.mul(0.30).sub(uSteamTime.mul(0.045)).add(seed))).r.sub(0.5);
    const x = p.x.sub(0.5).add(curl.mul(up).mul(0.75));
    const wide = mix(float(0.20), float(0.46), up);
    const body = float(1).sub(smoothstep(0.0, 1.0, abs(x).div(wide)));
    const big = texture(mist, vec2(x.mul(0.42).add(seed), up.mul(0.34).sub(uSteamTime.mul(0.075)))).r;
    const small = texture(mist, vec2(x.mul(1.15).sub(seed), up.mul(0.80).sub(uSteamTime.mul(0.15)))).r;
    const thick = big.mul(0.68).add(small.mul(0.32));
    const wisp = smoothstep(mix(float(0.34), float(0.54), up), mix(float(0.74), float(0.86), up), thick);
    const ends = smoothstep(0.0, 0.16, up).mul(float(1).sub(smoothstep(0.55, 1.0, up)));
    const camFade = smoothstep(1.6, 4.6, length(cameraPosition.sub(positionWorld)));
    return wisp.mul(body).mul(ends).mul(uSteamOpacity).mul(camFade);
  })();

  const steamMesh = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_COUNT);
  steamMesh.name = 'VFX_HotSpring_Steam_Plumes';
  steamMesh.renderOrder = 7; // it hangs over the water, and veils that as much as what floats there
  steamMesh.frustumCulled = false;
  steamMesh.raycast = () => {};
  group.add(steamMesh);

  // ---- 2. 24 Glowing 3D Sky Lanterns (2 instanced draw calls, zero extra scene lights) ----
  const LANTERN_MAX = 24;
  const lanternBodyGeo = new THREE.CylinderGeometry(0.28, 0.19, 0.58, 10, 1, false);
  const lanternBodyMat = new THREE.MeshBasicNodeMaterial({
    name: 'M_SkyLantern_Paper_TSL',
    transparent: true,
    depthWrite: false,
  });
  const uLanternTime = uniform(0.0);
  const uLanternAlpha = uniform(1.0);
  lanternBodyMat.colorNode = Fn(() => {
    const tUv = uv();
    const grad = mix(vec3(2.15, 1.12, 0.28), vec3(1.35, 0.42, 0.09), smoothstep(0.1, 0.92, tUv.y));
    const flicker = float(0.92).add(sin(uLanternTime.mul(7.5).add(tUv.x.mul(12.0))).mul(0.08));
    return grad.mul(flicker);
  })();
  lanternBodyMat.opacityNode = uLanternAlpha;

  const lanternBodyMesh = new THREE.InstancedMesh(lanternBodyGeo, lanternBodyMat, LANTERN_MAX);
  lanternBodyMesh.name = 'VFX_SkyLantern_Bodies';
  lanternBodyMesh.frustumCulled = false;
  lanternBodyMesh.visible = false;
  lanternBodyMesh.raycast = () => {};
  group.add(lanternBodyMesh);

  const lanternCoreGeo = new THREE.SphereGeometry(0.19, 8, 6);
  const lanternCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd878,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lanternCoreMesh = new THREE.InstancedMesh(lanternCoreGeo, lanternCoreMat, LANTERN_MAX);
  lanternCoreMesh.name = 'VFX_SkyLantern_Cores';
  lanternCoreMesh.frustumCulled = false;
  lanternCoreMesh.visible = false;
  lanternCoreMesh.raycast = () => {};
  group.add(lanternCoreMesh);

  // ---- 3. 48 Swirling 3D Bath-Mineral Surface Petals / Orbs (1 draw call) ----
  const PETAL_COUNT = 48;
  const petalData = Array.from({ length: PETAL_COUNT }, (_, i) => {
    const inGrotto = i >= 34;
    return {
      cx: inGrotto ? 0.2 : 2.3,
      cz: inGrotto ? 13.2 : -1.6,
      y: inGrotto ? -2.155 : -0.075, // just clear of the water
      rad: inGrotto ? (0.8 + rng() * 2.5) : (0.9 + rng() * 4.5),
      ang: rng() * Math.PI * 2,
      angVel: (0.16 + rng() * 0.24) * (rng() > 0.3 ? 1 : -1),
      size: 0.075 + rng() * 0.065,
      bobPhase: rng() * Math.PI * 2,
    };
  });
  const petalGeo = new THREE.CircleGeometry(1.0, 24);
  petalGeo.rotateX(-Math.PI / 2);
  const { material: petalMat, uKind: uFloating } = createFloatingBathMaterial();
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalMesh.setColorAt(0, new THREE.Color(0xffffff));
  petalMesh.name = 'VFX_Mineral_Surface_Props';
  petalMesh.renderOrder = 6; // over the water
  petalMesh.frustumCulled = false;
  petalMesh.visible = false;
  petalMesh.raycast = () => {};
  group.add(petalMesh);

  // ---- 4. Thermal Water Geyser ----
  const geyser = createGeyser();
  group.add(geyser.group);

  // ---- 5. 3D Glossy Two-Tone Gacha Capsule (hidden unless active) ----
  const capsuleGroup = new THREE.Group();
  capsuleGroup.name = 'VFX_Gacha_Capsule';
  capsuleGroup.visible = false;
  const capTopMat = new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.16, metalness: 0.18, emissive: 0xaa6600, emissiveIntensity: 0.32 });
  const capBotMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.90 });
  const capBandMat = new THREE.MeshStandardMaterial({ color: 0x38261b, roughness: 0.45, metalness: 0.35 });
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), capTopMat);
  const capBot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), capBotMat);
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 24), capBandMat);
  capRing.rotation.x = Math.PI / 2;
  capTop.raycast = () => {};
  capBot.raycast = () => {};
  capRing.raycast = () => {};
  capsuleGroup.add(capTop, capBot, capRing);
  group.add(capsuleGroup);

  let capsuleState = null;

  function triggerGachaCapsule({ x = 2.2, y = -0.10, z = -1.6, hexTop = '#ffd84a', onPop = null } = {}) {
    capTopMat.color.set(hexTop);
    capTopMat.emissive.set(hexTop);
    capTopMat.emissiveIntensity = 0.42;
    capsuleState = {
      x,
      y,
      z,
      age: 0,
      popped: false,
      onPop,
    };
    capsuleGroup.visible = true;
  }

  function update(dt, time, {
    camera,
    steamDensity = 0.68,
    night = 0.4,
    overcast = 0,
    mineralId = null,
    mineralHex = '#ffffff',
    mineralStrength = 0,
    lanterns = [],
    geysers = [],
    hideOutdoor = false,
  } = {}) {
    // 1. Hot-Spring Steam Plumes
    steamMesh.visible = !hideOutdoor && steamDensity > 0.12;
    if (steamMesh.visible && camera) {
      uSteamTime.value = time;
      uSteamOpacity.value = (0.05 + steamDensity * 0.105) * (1 - night * 0.2) * (1 + overcast * 0.25);
      if (mineralStrength > 0.15) {
        _col.set(mineralHex).lerp(new THREE.Color(0xffffff), 0.65);
        uSteamTint.value.copy(_col);
      } else {
        uSteamTint.value.setRGB(0.92, 0.96, 0.98);
      }
      for (let i = 0; i < STEAM_COUNT; i++) {
        const w = steamData[i];
        _pos.set(w.x, w.y, w.z);
        _eul.set(0, Math.atan2(camera.position.x - w.x, camera.position.z - w.z), 0);
        _sc.set(w.w, w.h * (0.8 + steamDensity * 0.4), 1);
        steamMesh.setMatrixAt(i, _m4.compose(_pos, _quat.setFromEuler(_eul), _sc));
      }
      steamMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Sky Lantern Festival
    const hasLanterns = !hideOutdoor && lanterns.length > 0;
    lanternBodyMesh.visible = hasLanterns;
    lanternCoreMesh.visible = hasLanterns;
    if (hasLanterns) {
      uLanternTime.value = time;
      let maxOp = 0;
      for (let i = 0; i < LANTERN_MAX; i++) {
        const l = lanterns[i];
        if (!l || l.opacity <= 0.01) {
          _m4.makeScale(0, 0, 0);
          lanternBodyMesh.setMatrixAt(i, _m4);
          lanternCoreMesh.setMatrixAt(i, _m4);
          continue;
        }
        maxOp = Math.max(maxOp, l.opacity);
        const sc = l.scale * (0.4 + 0.6 * l.opacity);
        _eul.set(Math.sin(time * 1.4 + l.phase) * 0.09, time * 0.25 + l.phase, Math.cos(time * 1.2 + l.phase) * 0.09);
        _quat.setFromEuler(_eul);
        _pos.set(l.x, l.y, l.z);
        _sc.setScalar(sc);
        _m4.compose(_pos, _quat, _sc);
        lanternBodyMesh.setMatrixAt(i, _m4);
        _pos.set(l.x, l.y - 0.08 * sc, l.z);
        _sc.setScalar(sc * (0.9 + 0.15 * Math.sin(time * 9.0 + l.phase)));
        _m4.compose(_pos, _quat, _sc);
        lanternCoreMesh.setMatrixAt(i, _m4);
      }
      uLanternAlpha.value = Math.min(0.94, maxOp);
      lanternBodyMesh.instanceMatrix.needsUpdate = true;
      lanternCoreMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Swirling Bath-Mineral Surface Petals / Orbs
    const showPetals = !hideOutdoor && mineralStrength > 0.05 && Boolean(mineralId);
    petalMesh.visible = showPetals;
    if (showPetals) {
      petalMat.opacity = Math.min(1, mineralStrength * 1.2);
      petalMat.blending = mineralId === 'starlight' ? THREE.AdditiveBlending : THREE.NormalBlending;
      uFloating.value = Math.max(0, FLOATING.indexOf(mineralId));
      for (let i = 0; i < PETAL_COUNT; i++) {
        const p = petalData[i];
        p.ang += p.angVel * dt * (1.0 + mineralStrength * 0.5);
        const px = p.cx + Math.cos(p.ang) * p.rad;
        const pz = p.cz + Math.sin(p.ang) * (p.rad * 0.62);
        const py = p.y + Math.sin(time * 2.4 + p.bobPhase) * 0.012;
        _eul.set(0, p.ang * 1.4, Math.sin(time * 1.8 + p.bobPhase) * 0.08);
        _quat.setFromEuler(_eul);
        _pos.set(px, py, pz);
        const s = p.size * (mineralId === 'starlight' ? (0.75 + 0.45 * Math.sin(time * 5.0 + p.bobPhase)) : 1.0);
        _sc.set(s * 1.25, s, s * 0.88);
        _m4.compose(_pos, _quat, _sc);
        petalMesh.setMatrixAt(i, _m4);
        _col.setScalar(0.84 + (i % 5) * 0.04);
        petalMesh.setColorAt(i, _col);
      }
      petalMesh.instanceMatrix.needsUpdate = true;
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    }

    // 4. Thermal Water Geyser
    geyser.update(dt, geysers, hideOutdoor);

    // 5. Gacha Capsule Animation (0.0-0.55s splash drop -> 0.55-1.35s wobble -> 1.35-2.1s pop open!)
    if (capsuleState) {
      capsuleState.age += dt;
      const a = capsuleState.age;
      if (a < 0.55) {
        const u = a / 0.55;
        const arc = Math.sin(u * Math.PI) * 1.1;
        capsuleGroup.position.set(capsuleState.x, THREE.MathUtils.lerp(4.2, capsuleState.y + 0.16, u * u) + arc * 0.25, capsuleState.z);
        capsuleGroup.rotation.set(u * 2.5, u * 5.0, 0);
        capTop.position.set(0, 0, 0);
        capBot.position.set(0, 0, 0);
        capTop.rotation.set(0, 0, 0);
        capsuleGroup.scale.setScalar(1.0);
      } else if (a < 1.35) {
        const u = (a - 0.55) / 0.80;
        const wob = Math.sin(u * Math.PI * 8.0) * (0.28 + u * 0.22);
        capsuleGroup.position.set(capsuleState.x, capsuleState.y + 0.16 + Math.abs(Math.sin(u * Math.PI * 4)) * 0.12, capsuleState.z);
        capsuleGroup.rotation.set(0, u * 6.0, wob);
        capsuleGroup.scale.setScalar(1.0 + u * 0.14);
      } else if (a < 2.2) {
        if (!capsuleState.popped) {
          capsuleState.popped = true;
          capsuleState.onPop?.();
        }
        const u = (a - 1.35) / 0.85;
        capTop.position.set(u * 0.45, 0.28 + Math.sin(u * Math.PI) * 0.72, 0);
        capTop.rotation.z = -u * 2.2;
        capBot.position.set(-u * 0.22, -u * 0.16, 0);
        capsuleGroup.scale.setScalar(Math.max(0.01, 1.14 * (1 - u)));
      } else {
        capsuleGroup.visible = false;
        capsuleState = null;
      }
    }
  }

  return {
    group,
    triggerGachaCapsule,
    update,
    isCapsuleActive: () => Boolean(capsuleState),
  };
}
