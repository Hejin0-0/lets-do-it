import * as THREE from 'three/webgpu';
import { createSkyDomeNodeMaterial, createCoastalOceanNodeMaterial } from './tsl-shaders.js';

function setLinearRgb(target, rgb) {
  target.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
}

/**
 * Deterministic volcanic basalt cliff skirt hugging the exact upper + lower sanctuary
 * terraces, sculpted with craggy coastal rock strata and wet waterline shading.
 * Kept strictly below Y = -2.35 underneath Lower Grotto so grotto water (-2.18) stays clean!
 */
function buildBasaltCliffIsland() {
  const segsR = 96;
  const segsH = 10;
  // Open-ended perimeter cliff skirt ONLY (no top cap!) so Lower Grotto (-2.18) and Upper Pool (-1.10) stay 100% unobstructed.
  const geo = new THREE.CylinderGeometry(1.0, 1.0, 4.4, segsR, segsH, true);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cTopDry = new THREE.Color(0x363b40);
  const cMidMoss = new THREE.Color(0x283633);
  const cWetDark = new THREE.Color(0x161c20);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    // Clamp strictly to [0, 1] to prevent Float32 negative epsilon -> Math.pow NaN
    const u = THREE.MathUtils.clamp((vy + 2.2) / 4.4, 0.0, 1.0);

    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // Smoothly transition cliff footprint from wide Upper Terrace (north) to Lower Terrace (south) without corner undercuts
    const southFrac = THREE.MathUtils.smoothstep(sa, -0.15, 0.45);
    const rxBase = THREE.MathUtils.lerp(18.85, 15.65, southFrac);
    const rzBase = THREE.MathUtils.lerp(15.6, 16.4, southFrac);
    const p = 3.2;
    const normTerm = Math.pow(Math.abs(ca / rxBase), p) + Math.pow(Math.abs(sa / rzBase), p);
    const superR = 1.0 / Math.pow(Math.max(1e-6, normTerm), 1.0 / p);

    // Organic craggy rock strata flare toward sea floor
    const crag =
      Math.sin(ang * 7.0 + u * 2.6) * 0.72 +
      Math.cos(ang * 13.0 - u * 4.2) * 0.44 +
      Math.sin(ang * 23.0 + u * 6.5) * 0.22;
    const flare = THREE.MathUtils.lerp(1.18, 0.99, Math.pow(u, 0.72));
    const ledge = Math.sin(u * Math.PI * 5.0) * 0.26 * (1.0 - u * 0.5);

    const rFinal = superR * flare + crag * (1.0 - u * 0.35) + ledge;
    const x = ca * rFinal - 0.45;
    const z = sa * rFinal + 2.6;
    // Tuck top rim cleanly underneath the masonry slabs (Upper Terrace slab bottom -2.20, Lower Terrace bottom -3.25)
    const southBlend = THREE.MathUtils.smoothstep(z, 6.2, 8.8);
    const maxTopY = THREE.MathUtils.lerp(-1.15, -3.12, southBlend);
    const y = THREE.MathUtils.lerp(-6.50, maxTopY, u);

    pos.setXYZ(i, x, y, z);

    const wetMask = 1.0 - THREE.MathUtils.smoothstep(y, -4.45, -3.45);
    const mossMask = THREE.MathUtils.smoothstep(Math.sin(ang * 9.0 + u * 3.0), 0.15, 0.85) * (1.0 - wetMask) * 0.65;
    tmpCol.copy(cTopDry).lerp(cMidMoss, mossMask).lerp(cWetDark, wetMask);
    const strataShade = 0.88 + 0.20 * Math.sin(y * 3.8 + ang * 4.0);
    colors[i * 3] = tmpCol.r * strataShade;
    colors[i * 3 + 1] = tmpCol.g * strataShade;
    colors[i * 3 + 2] = tmpCol.b * strataShade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SanctuaryCliffPedestal';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, geo, mat };
}

/**
 * Distant misty coastal headlands + tiny pulsing lighthouse beacon far across the bay.
 * Single merged ring geometry (1 draw call) + 1 glowing beacon sprite/sphere!
 */
function buildDistantHorizonHeadlands() {
  const segs = 128;
  const radius = 248;
  const geo = new THREE.CylinderGeometry(radius, radius, 1.0, segs, 1, true);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i); // -0.5 or +0.5
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    if (vy > 0) {
      const m1 = Math.max(0, Math.sin(ang * 2.0 + 0.6)) * 16.5;
      const m2 = Math.max(0, Math.cos(ang * 3.0 - 1.1)) * 10.5;
      const m3 = Math.max(0, Math.sin(ang * 5.0 + 2.2)) * 4.8;
      const ridge = (Math.sin(ang * 11.0) * 2.1 + Math.cos(ang * 19.0) * 1.1) * (m1 + m2 + m3 > 2 ? 1.0 : 0.0);
      const h = Math.max(0.1, m1 + m2 + m3 + ridge);
      pos.setY(i, -4.35 + h);
    } else {
      pos.setY(i, -4.45);
    }
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshBasicMaterial({
    color: 0x162436,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SanctuaryHorizonHeadlands';
  mesh.renderOrder = -4;

  const beaconGeo = new THREE.SphereGeometry(0.95, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false });
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.name = 'SanctuaryDistantLighthouse';
  beaconMesh.position.set(-146, 5.2, 198);

  return { mesh, geo, mat, beaconMesh, beaconGeo, beaconMat };
}

/**
 * Stylized coastal ocean, sculpted basalt sea-cliff, distant misty headlands & 24h sky dome
 * synced directly to src/pool/daylight.js and weather overcast state.
 */
export function createOceanBackdrop(scene) {
  const group = new THREE.Group();
  group.name = 'SanctuaryOceanBackdrop';

  const { material: skyMat, uniforms: skyUniforms } = createSkyDomeNodeMaterial();
  const skyGeo = new THREE.SphereGeometry(390, 36, 22);
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SanctuarySkyDome';
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  const { material: oceanMat, uniforms: oceanUniforms } = createCoastalOceanNodeMaterial();
  const oceanGeo = new THREE.PlaneGeometry(740, 740, 112, 112);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = 'SanctuaryCoastalOcean';
  oceanMesh.position.set(0, -4.15, 0);
  oceanMesh.renderOrder = -5;
  group.add(oceanMesh);

  const cliff = buildBasaltCliffIsland();
  group.add(cliff.mesh);

  const headlands = buildDistantHorizonHeadlands();
  group.add(headlands.mesh);
  group.add(headlands.beaconMesh);

  scene.add(group);

  const _hazeCol = new THREE.Color();
  const _deepCol = new THREE.Color(0x0b1524);

  function update(t, dl, overcast = 0.0, auroraBoost = 0.0) {
    skyUniforms.uTime.value = t;
    oceanUniforms.uTime.value = t;
    skyUniforms.uOvercast.value = overcast;
    oceanUniforms.uOvercast.value = overcast;
    if (skyUniforms.uAuroraBoost) skyUniforms.uAuroraBoost.value = auroraBoost;
    if (oceanUniforms.uAuroraBoost) oceanUniforms.uAuroraBoost.value = auroraBoost;

    // Gentle 4.5s rotating lighthouse pulse across the twilight/night bay
    const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 1.4), 6.0);
    headlands.beaconMesh.scale.setScalar(0.55 + 1.15 * pulse);
    if (!dl) return;

    setLinearRgb(skyUniforms.uSky.value, dl.sky);
    setLinearRgb(skyUniforms.uHaze.value, dl.haze);
    setLinearRgb(skyUniforms.uSunTint.value, dl.tint);
    skyUniforms.uSunDir.value.set(dl.dir[0], Math.max(0.03, dl.dir[1]), dl.dir[2]).normalize();
    skyUniforms.uNight.value = dl.night;

    setLinearRgb(oceanUniforms.uSea.value, dl.sea);
    setLinearRgb(oceanUniforms.uShallow.value, dl.shallow);
    setLinearRgb(oceanUniforms.uHaze.value, dl.haze);
    setLinearRgb(oceanUniforms.uSunTint.value, dl.tint);
    oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
    oceanUniforms.uNight.value = dl.night;

    _hazeCol.copy(skyUniforms.uHaze.value);
    headlands.mat.color.copy(_hazeCol).lerp(_deepCol, 0.55 + 0.25 * dl.night);
    headlands.mat.opacity = THREE.MathUtils.lerp(0.56, 0.78, dl.night) * (1.0 - 0.35 * overcast);
    headlands.beaconMesh.visible = dl.night > 0.22;
  }

  function dispose() {
    skyGeo.dispose();
    skyMat.dispose();
    oceanGeo.dispose();
    oceanMat.dispose();
    cliff.geo.dispose();
    cliff.mat.dispose();
    headlands.geo.dispose();
    headlands.mat.dispose();
    headlands.beaconGeo.dispose();
    headlands.beaconMat.dispose();
    scene.remove(group);
  }

  return { group, skyMesh, oceanMesh, cliffMesh: cliff.mesh, update, dispose };
}
