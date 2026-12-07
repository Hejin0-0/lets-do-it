import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  float,
  vec2,
  vec3,
  uv,
  sin,
  cos,
  length,
  smoothstep,
  clamp,
  mix,
  positionWorld,
  cameraPosition,
} from 'three/tsl';

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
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

  // ---- 1. Soft Billowy Volumetric Hot-Spring Steam (36 instanced soft radial cards, 1 draw call) ----
  const STEAM_COUNT = 36;
  const steamData = Array.from({ length: STEAM_COUNT }, (_, i) => {
    const inGrotto = i >= 26;
    return {
      x: inGrotto ? (-1.2 + rng() * 5.8) : (-3.6 + rng() * 13.0),
      y0: inGrotto ? -2.05 : -0.02,
      z: inGrotto ? (5.2 + rng() * 4.4) : (-5.2 + rng() * 7.2),
      hSpan: inGrotto ? 2.1 : 2.6,
      speed: 0.14 + rng() * 0.14,
      phase: rng(),
      sway: 0.35 + rng() * 0.45,
      size: 1.05 + rng() * 1.15,
    };
  });

  const uSteamTime = uniform(0.0);
  const uSteamOpacity = uniform(0.22);
  const uSteamTint = uniform(new THREE.Color(0.92, 0.96, 0.98));

  const steamGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const steamMat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_HotSpring_Steam_TSL',
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  steamMat.colorNode = uSteamTint;
  steamMat.opacityNode = Fn(() => {
    const p = uv().sub(vec2(0.5, 0.5));
    const r = length(p);
    const radial = float(1.0).sub(smoothstep(0.08, 0.48, r));
    const curl = float(0.65).add(
      sin(p.x.mul(7.0).add(uSteamTime.mul(0.8))).mul(cos(p.y.mul(6.5).sub(uSteamTime.mul(0.65)))).mul(0.35)
    );
    const camFade = smoothstep(2.8, 6.2, length(cameraPosition.sub(positionWorld)));
    return radial.mul(radial).mul(curl).mul(uSteamOpacity).mul(camFade);
  })();

  const steamMesh = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_COUNT);
  steamMesh.name = 'VFX_HotSpring_Steam_Plumes';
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
      cx: inGrotto ? 1.8 : 2.3,
      cz: inGrotto ? 7.2 : -1.6,
      y: inGrotto ? -2.14 : -0.105,
      rad: inGrotto ? (0.8 + rng() * 2.5) : (0.9 + rng() * 4.5),
      ang: rng() * Math.PI * 2,
      angVel: (0.16 + rng() * 0.24) * (rng() > 0.3 ? 1 : -1),
      size: 0.075 + rng() * 0.065,
      bobPhase: rng() * Math.PI * 2,
    };
  });
  const petalGeo = new THREE.CircleGeometry(1.0, 6);
  petalGeo.rotateX(-Math.PI / 2);
  const petalMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalMesh.setColorAt(0, new THREE.Color(0xffffff));
  petalMesh.name = 'VFX_Mineral_Surface_Props';
  petalMesh.frustumCulled = false;
  petalMesh.visible = false;
  petalMesh.raycast = () => {};
  group.add(petalMesh);

  // ---- 4. 3D Thermal Water Geyser Column (42 instanced water/foam spheres, 1 draw call) ----
  const GEYSER_DROPS = 42;
  const geyserDrops = Array.from({ length: GEYSER_DROPS }, (_, i) => ({
    u: i / GEYSER_DROPS,
    ang: (i * 2.39996) % (Math.PI * 2),
    spread: 0.14 + (i % 7) * 0.055,
    speed: 1.5 + (i % 5) * 0.28,
    size: 0.08 + (i % 4) * 0.045,
  }));
  const geyserGeo = new THREE.SphereGeometry(1.0, 7, 5);
  const geyserMat = new THREE.MeshBasicMaterial({
    color: 0xc4fff8,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const geyserMesh = new THREE.InstancedMesh(geyserGeo, geyserMat, GEYSER_DROPS);
  geyserMesh.name = 'VFX_Thermal_Geyser';
  geyserMesh.frustumCulled = false;
  geyserMesh.visible = false;
  geyserMesh.raycast = () => {};
  group.add(geyserMesh);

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
      uSteamOpacity.value = THREE.MathUtils.clamp((0.08 + steamDensity * 0.14) * (1 - night * 0.25) * (1 + overcast * 0.25), 0.04, 0.28);
      if (mineralStrength > 0.15) {
        _col.set(mineralHex).lerp(new THREE.Color(0xffffff), 0.65);
        uSteamTint.value.copy(_col);
      } else {
        uSteamTint.value.setRGB(0.92, 0.96, 0.98);
      }
      for (let i = 0; i < STEAM_COUNT; i++) {
        const s = steamData[i];
        const cycle = (s.phase + time * s.speed * (0.65 + steamDensity * 0.45)) % 1.0;
        const riseY = s.y0 + cycle * s.hSpan;
        const swayX = Math.sin(time * 0.9 + s.phase * 12.0 + cycle * 2.5) * s.sway * cycle;
        const swayZ = Math.cos(time * 0.75 + s.phase * 9.0) * s.sway * 0.7 * cycle;
        const env = Math.sin(cycle * Math.PI);
        const sc = s.size * (0.45 + cycle * 0.95) * Math.max(0.01, env);
        _pos.set(s.x + swayX, riseY, s.z + swayZ);
        _sc.set(sc, sc * 0.78, sc);
        _m4.compose(_pos, camera.quaternion, _sc);
        steamMesh.setMatrixAt(i, _m4);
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
      petalMat.opacity = Math.min(0.86, mineralStrength * 0.85);
      petalMat.blending = mineralId === 'starlight' ? THREE.AdditiveBlending : THREE.NormalBlending;
      const baseCol = new THREE.Color(
        mineralId === 'sakura' ? '#ffb7d5'
          : mineralId === 'yuzu' ? '#ffd95e'
          : mineralId === 'hinoki' ? '#7ce2a8'
          : '#68f2ff'
      );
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
        _col.copy(baseCol).offsetHSL((i % 5 - 2) * 0.012, 0, (i % 3 - 1) * 0.06);
        petalMesh.setColorAt(i, _col);
      }
      petalMesh.instanceMatrix.needsUpdate = true;
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    }

    // 4. Thermal Water Geyser Column
    const showGeyser = !hideOutdoor && geysers.length > 0;
    geyserMesh.visible = showGeyser;
    if (showGeyser) {
      const g = geysers[geysers.length - 1];
      const peakH = 3.55 * g.intensity;
      for (let i = 0; i < GEYSER_DROPS; i++) {
        const d = geyserDrops[i];
        const phase = (d.u + time * d.speed) % 1.0;
        const h = phase * peakH;
        const flare = d.spread * (0.28 + phase * phase * 3.1);
        const a = d.ang + time * 1.8;
        _pos.set(g.x + Math.cos(a) * flare, -0.05 + h, g.z + Math.sin(a) * flare);
        const sc = d.size * 1.45 * g.intensity * (1.30 - phase * 0.48);
        _sc.set(sc, sc * (1.55 - phase * 0.55), sc);
        _quat.identity();
        _m4.compose(_pos, _quat, _sc);
        geyserMesh.setMatrixAt(i, _m4);
      }
      geyserMesh.instanceMatrix.needsUpdate = true;
    }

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
