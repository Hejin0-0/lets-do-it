import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  float,
  vec3,
  positionLocal,
  positionWorld,
  normalLocal,
  normalWorldGeometry,
  normalView,
  positionViewDirection,
  uv,
  sin,
  cos,
  dot,
  pow,
  mix,
  smoothstep,
  saturate,
  normalize,
  texture,
  materialColor,
  materialEmissive,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const INK_OUTLINE_HEX = 0x38261b;
export const STICKER_OUTLINE_HEX = 0xffffff;

const SKIP_STYLIZE_PATTERNS = [
  'book_dynamic',
  'book_flip',
  'book_postit',
  'book_tab',
  'noticeboard_canvas',
  'watercolor_canvas',
  'water',
  'glass',
  'smoke',
  'glow',
  'uw_led',
  'chochin',
  'festoon',
  'edison',
  'ashground',
  'charred_log',
  'coal',
  'split_firewood',
  'hearth_',
  'kamachi',
  'eye',
];

const HERO_OUTLINE_NODES = [
  'L05_Pool_Toys_Inflatables_Lanterns',
  'L05_Terracotta_Pots_Trunks',
  'L05_Sanctuary_Vignette_Props',
  'UI_Station_WatercolorAtelier',
  'L06_Coastal_Pier_Deck',
  'L06_Coastal_Pier_Lantern',
];

let sharedInkOutlineMat = null;
let sharedArchOutlineMat = null;
let sharedCheekGeo = null;
let sharedCheekMat = null;
let sharedMoleGeo = null;
let sharedMoleMat = null;
const stylizedMatCache = new WeakMap();
const uStylizedSunDir = uniform(new THREE.Vector3(0.45, 0.72, -0.52).normalize());
const uStylizedNight = uniform(0.5);

export function setStylizedSunDir(x, y, z, night = null) {
  uStylizedSunDir.value.set(x, y, z).normalize();
  if (Number.isFinite(night)) uStylizedNight.value = Math.max(0, Math.min(1, night));
}

function createOutlineNodeMaterial(hex, thickness, { shakeable = false, opacity = 1.0 } = {}) {
  const uColor = uniform(new THREE.Color(hex));
  const uThickness = uniform(thickness);
  const uOpacity = uniform(opacity);
  const uShake = uniform(0.0);
  const uTime = uniform(0.0);

  const mat = new THREE.MeshBasicNodeMaterial({
    name: shakeable ? 'M_Sticker_Outline' : 'M_Gouache_Ink_Outline',
    side: THREE.BackSide,
    transparent: opacity < 0.99,
    depthWrite: true,
  });

  mat.positionNode = Fn(() => {
    const n = normalize(normalLocal);
    const jitter = shakeable
      ? uShake.mul(0.022).mul(sin(uTime.mul(54.0).add(positionLocal.y.mul(19.0)).add(positionLocal.x.mul(13.0))))
      : float(0.0);
    return positionLocal.add(n.mul(uThickness.add(jitter)));
  })();
  mat.colorNode = uColor;
  if (opacity < 0.99) mat.opacityNode = uOpacity;
  mat.uniforms = { uColor, uThickness, uOpacity, uShake, uTime };
  return mat;
}

function getDuckInkMat() {
  if (!sharedInkOutlineMat) {
    // Duck local coordinates are pre-0.38 scale, so 0.036 local ~= 0.0137 m crisp dark-brown ink line.
    sharedInkOutlineMat = createOutlineNodeMaterial(INK_OUTLINE_HEX, 0.036);
  }
  return sharedInkOutlineMat;
}

function getArchInkMat() {
  if (!sharedArchOutlineMat) {
    sharedArchOutlineMat = createOutlineNodeMaterial(INK_OUTLINE_HEX, 0.016);
  }
  return sharedArchOutlineMat;
}

function createStickerOutlineMat() {
  return createOutlineNodeMaterial(STICKER_OUTLINE_HEX, 0.048, { shakeable: true });
}

function getCheekBlushAssets() {
  if (!sharedCheekGeo) {
    const left = new THREE.SphereGeometry(0.056, 10, 8);
    left.scale(1.18, 0.62, 0.34);
    left.translate(-0.178, 0.695, 0.214);
    const right = new THREE.SphereGeometry(0.056, 10, 8);
    right.scale(1.18, 0.62, 0.34);
    right.translate(0.178, 0.695, 0.214);
    const gL = left.index ? left.toNonIndexed() : left;
    const gR = right.index ? right.toNonIndexed() : right;
    sharedCheekGeo = mergeGeometries([gL, gR], false);
    left.dispose();
    right.dispose();
    if (gL !== left) gL.dispose();
    if (gR !== right) gR.dispose();
  }
  if (!sharedCheekMat) {
    sharedCheekMat = new THREE.MeshBasicMaterial({
      name: 'M_Duck_Cheek_Blush',
      color: 0xff7c86,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  return { geo: sharedCheekGeo, mat: sharedCheekMat };
}

function getBeautyMarkAssets() {
  if (!sharedMoleGeo) {
    sharedMoleGeo = new THREE.SphereGeometry(0.019, 8, 6);
    sharedMoleGeo.scale(1.0, 0.92, 0.55);
  }
  if (!sharedMoleMat) {
    sharedMoleMat = new THREE.MeshBasicMaterial({
      name: 'M_Classic_BeautyMark',
      color: 0x26150e,
    });
  }
  return { geo: sharedMoleGeo, mat: sharedMoleMat };
}

function shouldSkipStylize(meshName, mat) {
  if (!mat || !mat.isMeshStandardMaterial) return true;
  if (mat.transparent && mat.opacity < 0.95) return true;
  const key = `${meshName || ''} ${mat.name || ''}`.toLowerCase();
  for (let i = 0; i < SKIP_STYLIZE_PATTERNS.length; i++) {
    if (key.includes(SKIP_STYLIZE_PATTERNS[i])) return true;
  }
  return false;
}

function copyStandardPropsToNode(src, dst) {
  dst.name = src.name || '';
  if (src.color) dst.color.copy(src.color);
  if (src.emissive) dst.emissive.copy(src.emissive);
  dst.emissiveIntensity = src.emissiveIntensity ?? 1.0;
  dst.roughness = src.roughness ?? 1.0;
  dst.metalness = src.metalness ?? 0.0;
  dst.map = src.map ?? null;
  dst.normalMap = src.normalMap ?? null;
  if (src.normalScale && dst.normalScale) dst.normalScale.copy(src.normalScale);
  dst.roughnessMap = src.roughnessMap ?? null;
  dst.metalnessMap = src.metalnessMap ?? null;
  dst.aoMap = src.aoMap ?? null;
  dst.aoMapIntensity = src.aoMapIntensity ?? 1.0;
  dst.emissiveMap = src.emissiveMap ?? null;
  dst.bumpMap = src.bumpMap ?? null;
  dst.bumpScale = src.bumpScale ?? 1.0;
  dst.side = src.side;
  dst.transparent = src.transparent;
  dst.opacity = src.opacity;
  dst.alphaTest = src.alphaTest;
  dst.depthTest = src.depthTest;
  dst.depthWrite = src.depthWrite;
  dst.vertexColors = src.vertexColors;
  dst.flatShading = src.flatShading;
  dst.polygonOffset = src.polygonOffset;
  dst.polygonOffsetFactor = src.polygonOffsetFactor;
  dst.polygonOffsetUnits = src.polygonOffsetUnits;
  dst.envMapIntensity = src.envMapIntensity ?? 1.0;
}

export function patchGouacheMaterial(
  mat,
  { strength = 0.72, rim = 0.36, specPop = 0.0, moss = 0.0, warmShadow = false, cyclesExterior = false, wetPuddle = false } = {}
) {
  if (!mat || !mat.isMeshStandardMaterial) return null;
  if (mat.userData?.gouacheStylized && mat.isNodeMaterial) return mat;
  if (stylizedMatCache.has(mat)) return stylizedMatCache.get(mat);

  const nodeMat = mat.isNodeMaterial ? mat : new THREE.MeshStandardNodeMaterial();
  if (nodeMat !== mat) {
    copyStandardPropsToNode(mat, nodeMat);
  }

  if (cyclesExterior) {
    if (nodeMat.aoMap) {
      nodeMat.aoMapIntensity = Math.max(nodeMat.aoMapIntensity ?? 1.0, 1.28);
    }
    nodeMat.envMapIntensity = Math.max(nodeMat.envMapIntensity ?? 1.0, wetPuddle ? 1.18 : 1.05);
  } else {
    // Monograph Ch. 08 Lookdev Spheres: Soft Vinyl 0.55, Painted Hinoki Wood 0.78, Mossy Stone 0.88
    if (typeof nodeMat.roughness === 'number') {
      nodeMat.roughness = Math.max(nodeMat.roughness, specPop > 0 ? 0.55 : moss > 0 ? 0.86 : 0.68);
    }
    if (typeof nodeMat.metalness === 'number' && nodeMat.metalness < 0.75) {
      nodeMat.metalness = nodeMat.metalness * 0.30;
    }
  }

  const uRim = uniform(rim);
  const uMoss = uniform(moss);
  const uBounce = uniform(warmShadow ? new THREE.Color(0x52311d) : new THREE.Color(0x213a4d));
  const uRimTint = uniform(new THREE.Color(1.16, 0.94, 0.68));

  const evalWetMask = wetPuddle
    ? Fn(() => {
        const p = positionWorld;
        const upMask = smoothstep(0.75, 0.94, normalize(normalWorldGeometry).y);
        const w1 = sin(p.x.mul(0.46).add(cos(p.z.mul(0.39)).mul(1.8)))
          .mul(cos(p.z.mul(0.42).sub(sin(p.x.mul(0.33)).mul(1.6))));
        const w2 = sin(p.x.mul(1.15).sub(p.z.mul(0.95)).add(1.4)).mul(0.32);
        return upMask.mul(smoothstep(0.18, 0.62, w1.mul(0.55).add(0.45).add(w2)));
      })
    : null;

  // materialColor in Three.js TSL already composes material.color * material.map; avoid sampling map twice.
  nodeMat.colorNode = Fn(() => {
    const base = nodeMat.vertexColors ? materialColor.rgb.mul(vertexColor().rgb) : materialColor.rgb;
    const alb = base.toVar();
    if (evalWetMask) {
      const wet = evalWetMask();
      alb.assign(mix(alb, alb.mul(vec3(0.56, 0.54, 0.53)), wet));
    }
    if (moss > 0.01) {
      const gUp = smoothstep(0.64, 0.88, normalize(normalWorldGeometry).y);
      const gPatch = float(0.5).add(
        sin(positionWorld.x.mul(2.1).add(cos(positionWorld.z.mul(2.4))))
          .mul(cos(positionWorld.z.mul(1.9).sub(positionWorld.x.mul(1.3))))
          .mul(0.5)
      );
      const gMossMask = gUp.mul(smoothstep(0.32, 0.72, gPatch)).mul(uMoss);
      const gMossCol = mix(vec3(0.062, 0.125, 0.036), vec3(0.215, 0.355, 0.078), gPatch);
      alb.assign(mix(alb, gMossCol, gMossMask));
    }
    const lum = dot(alb, vec3(0.299, 0.587, 0.114));
    return mix(vec3(lum), alb, cyclesExterior ? 1.08 : 1.15);
  })();

  if (evalWetMask) {
    const baseR = typeof nodeMat.roughness === 'number' ? nodeMat.roughness : 0.72;
    nodeMat.roughnessNode = Fn(() => {
      const wet = evalWetMask();
      const dryR = nodeMat.roughnessMap ? texture(nodeMat.roughnessMap).g.mul(baseR) : float(baseR);
      return mix(dryR.clamp(0.42, 0.92), float(0.095), wet);
    })();
  }

  nodeMat.emissiveNode = Fn(() => {
    const baseE = materialEmissive;
    const nDotV = saturate(dot(normalize(normalView), normalize(positionViewDirection)));
    const rimF = pow(float(1.0).sub(nDotV), cyclesExterior ? 3.4 : 2.8);
    const nDotL = dot(normalize(normalWorldGeometry), normalize(uStylizedSunDir));
    const sunBand = smoothstep(-0.12, 0.14, nDotL).mul(0.55).add(smoothstep(0.42, 0.68, nDotL).mul(0.45));
    const shadowMask = float(1.0).sub(smoothstep(-0.22, 0.25, nDotL));
    const sunScale = cyclesExterior ? 0.028 : 0.065;
    const floorScale = cyclesExterior ? 0.030 : 0.095;
    const bounceScale = cyclesExterior ? 0.018 : 0.045;
    const sunLift = materialColor.rgb
      .mul(mix(vec3(1.12, 1.04, 0.88), vec3(0.76, 0.88, 1.12), uStylizedNight))
      .mul(sunBand)
      .mul(float(sunScale).mul(strength))
      .mul(float(1.0).sub(uStylizedNight.mul(0.45)));
    const rimCol = materialColor.rgb.mul(uRimTint).mul(rimF).mul(uRim).mul(cyclesExterior ? 0.20 : 0.28);
    const ambientFloor = materialColor.rgb
      .mul(float(floorScale).mul(strength))
      .add(uBounce.mul(float(bounceScale).add(shadowMask.mul(cyclesExterior ? 0.014 : 0.032))).mul(strength));
    return baseE.add(sunLift).add(rimCol).add(ambientFloor);
  })();

  nodeMat.userData.gouacheStylized = true;
  nodeMat.userData.cyclesExterior = Boolean(cyclesExterior);
  nodeMat.userData.gouacheParams = { strength, rim, specPop, moss, warmShadow, cyclesExterior, wetPuddle };
  nodeMat.needsUpdate = true;
  stylizedMatCache.set(mat, nodeMat);
  return nodeMat;
}

function attachHeroPropOutline(mesh) {
  if (!mesh || !mesh.isMesh || !mesh.geometry) return null;
  if (mesh.userData.hasInkOutline) return null;
  const outline = new THREE.Mesh(mesh.geometry, getArchInkMat());
  outline.name = `${mesh.name}_InkOutline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.raycast = () => {};
  mesh.add(outline);
  mesh.userData.hasInkOutline = true;
  return outline;
}

export function stylizeSanctuaryRoot(root, { attachOutlines = true } = {}) {
  let stylizedCount = 0;
  let outlineCount = 0;

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.name.endsWith('_InkOutline') || obj.name.endsWith('_StickerOutline')) return;

    const isDuckMesh = obj.name.includes('DuckBody') || obj.name.includes('DuckBeak') || obj.name.startsWith('TrophyDuck_');
    const isEyeCatchlight = obj.material.name && obj.material.name.includes('DuckEyeCatchlight');
    if (isEyeCatchlight) {
      obj.material.emissive?.setHex(0xffffff);
      obj.material.emissiveIntensity = 1.35;
      obj.material.color?.setHex(0xffffff);
      obj.material.roughness = 0.08;
      obj.material.needsUpdate = true;
      return;
    }

    const isMulti = Array.isArray(obj.material);
    const mats = isMulti ? obj.material : [obj.material];
    let replaced = false;
    const nextMats = mats.slice();

    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (shouldSkipStylize(obj.name, m)) continue;
      const mn = (m.name || '').toLowerCase();
      const isToy = mn.includes('vinyl') || isDuckMesh || mn.includes('terracotta');
      const isBrick = mn.includes('brick');
      const isStone = mn.includes('basalt') || mn.includes('stone_coping') || mn.includes('stone');
      const isWood = mn.includes('hinoki') || mn.includes('keyaki') || mn.includes('wood') || mn.includes('tatami') || mn.includes('bark') || isBrick;
      const isCyclesArch =
        !isToy &&
        (Boolean(m.aoMap) ||
          isBrick ||
          mn.includes('kawara') ||
          mn.includes('verdigris') ||
          mn.includes('copper') ||
          mn.includes('basalt') ||
          mn.includes('stone_coping') ||
          mn.includes('hinoki') ||
          mn.includes('keyaki') ||
          mn.includes('book_leather'));
      const nm = patchGouacheMaterial(m, {
        strength: isDuckMesh ? 0.86 : isToy ? 0.80 : isCyclesArch ? 0.42 : 0.66,
        rim: isDuckMesh ? 0.56 : isToy ? 0.44 : isCyclesArch ? 0.18 : 0.24,
        specPop: isDuckMesh || mn.includes('vinyl') ? 0.52 : 0.0,
        moss: isStone ? (isCyclesArch ? 0.42 : 0.68) : 0.0,
        warmShadow: isWood || isDuckMesh,
        cyclesExterior: isCyclesArch,
        wetPuddle: isBrick,
      });
      if (nm) {
        nextMats[i] = nm;
        replaced = true;
        stylizedCount += 1;
      }
    }

    if (replaced) {
      obj.material = isMulti ? nextMats : nextMats[0];
    }

    if (attachOutlines) {
      let matchesHero = false;
      let cur = obj;
      while (cur) {
        if (cur.name && HERO_OUTLINE_NODES.some((p) => cur.name === p || cur.name.startsWith(p))) {
          matchesHero = true;
          break;
        }
        cur = cur.parent;
      }
      if (matchesHero && !shouldSkipStylize(obj.name, Array.isArray(obj.material) ? obj.material[0] : obj.material)) {
        if (attachHeroPropOutline(obj)) outlineCount += 1;
      }
    }
  });

  return { stylizedCount, outlineCount };
}

export function attachCartoonDuckFeatures(duckRoot, designId = '01-classic') {
  if (!duckRoot) return null;
  if (duckRoot.userData.cartoonRig) return duckRoot.userData.cartoonRig;

  let bodyMesh = null;
  let eyeL = null;
  let eyeR = null;

  duckRoot.traverse((ch) => {
    if (!ch.isMesh) return;
    const nm = ch.name || '';
    if (nm.includes('DuckBody') && !bodyMesh) bodyMesh = ch;
    else if (nm.includes('DuckEye_L')) eyeL = ch;
    else if (nm.includes('DuckEye_R')) eyeR = ch;

    const isMulti = Array.isArray(ch.material);
    const mats = isMulti ? ch.material : [ch.material];
    const nextMats = mats.slice();
    let replaced = false;
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      if ((m.name || '').includes('DuckEyeCatchlight')) {
        m.emissive?.setHex(0xffffff);
        m.emissiveIntensity = 1.45;
        m.color?.setHex(0xffffff);
        m.needsUpdate = true;
      } else if (!shouldSkipStylize(nm, m)) {
        const patched = patchGouacheMaterial(m, { strength: 0.86, rim: 0.58, specPop: 0.56, warmShadow: true });
        if (patched) {
          nextMats[i] = patched;
          replaced = true;
        }
      }
    }
    if (replaced) ch.material = isMulti ? nextMats : nextMats[0];
  });

  let inkOutline = null;
  let stickerOutline = null;
  if (bodyMesh && bodyMesh.geometry) {
    inkOutline = new THREE.Mesh(bodyMesh.geometry, getDuckInkMat());
    inkOutline.name = `${duckRoot.name}_InkOutline`;
    inkOutline.castShadow = false;
    inkOutline.receiveShadow = false;
    inkOutline.raycast = () => {};
    bodyMesh.add(inkOutline);

    stickerOutline = new THREE.Mesh(bodyMesh.geometry, createStickerOutlineMat());
    stickerOutline.name = `${duckRoot.name}_StickerOutline`;
    stickerOutline.visible = false;
    stickerOutline.castShadow = false;
    stickerOutline.receiveShadow = false;
    stickerOutline.raycast = () => {};
    bodyMesh.add(stickerOutline);
  }

  const { geo: cheekGeo, mat: cheekMat } = getCheekBlushAssets();
  const cheeks = new THREE.Mesh(cheekGeo, cheekMat);
  cheeks.name = 'DuckCheekBlush';
  cheeks.castShadow = false;
  cheeks.receiveShadow = false;
  cheeks.raycast = () => {};
  duckRoot.add(cheeks);

  let beautyMark = null;
  if (designId === '01-classic') {
    const { geo: moleGeo, mat: moleMat } = getBeautyMarkAssets();
    beautyMark = new THREE.Mesh(moleGeo, moleMat);
    beautyMark.name = 'DuckBeautyMark';
    beautyMark.position.set(-0.194, 0.674, 0.222);
    beautyMark.castShadow = false;
    beautyMark.receiveShadow = false;
    beautyMark.raycast = () => {};
    duckRoot.add(beautyMark);
  }

  const rig = {
    bodyMesh,
    eyeL,
    eyeR,
    eyeLBaseScaleY: eyeL ? eyeL.scale.y : 1,
    eyeRBaseScaleY: eyeR ? eyeR.scale.y : 1,
    inkOutline,
    stickerOutline,
    cheeks,
    beautyMark,
    stickerActive: false,
  };
  duckRoot.userData.cartoonRig = rig;
  return rig;
}

export function setDuckStickerHighlight(rig, active, shake = 0) {
  if (!rig || !rig.stickerOutline) return;
  rig.stickerActive = Boolean(active);
  rig.stickerOutline.visible = rig.stickerActive;
  if (rig.stickerOutline.material?.uniforms?.uShake) {
    rig.stickerOutline.material.uniforms.uShake.value = shake;
  }
}

export function updateCartoonDuckRig(rig, {
  time = 0,
  phase = 0,
  syncBlink = false,
  eyelidSquint = 0,
  squeezePressure = 0,
  happyEyes = false,
  sleepingEyes = false,
} = {}) {
  if (!rig) return;
  if (rig.stickerOutline?.visible && rig.stickerOutline.material?.uniforms) {
    rig.stickerOutline.material.uniforms.uTime.value = time;
    rig.stickerOutline.material.uniforms.uShake.value = squeezePressure;
  }
  if (!rig.eyeL || !rig.eyeR) return;

  const cycle = (time + phase * 1.37) % 4.6;
  const naturalBlink = cycle < 0.09 ? 1.0 : 0.0;
  const blinkFactor = syncBlink ? 1.0 : naturalBlink;
  const squintFactor = Math.max(eyelidSquint, squeezePressure * 0.72);
  let scaleY = blinkFactor > 0.5 ? 0.12 : Math.max(0.28, 1.0 - squintFactor * 0.68);
  if (sleepingEyes) scaleY = 0.14;
  else if (happyEyes) scaleY = 0.42;
  rig.eyeL.scale.y = rig.eyeLBaseScaleY * scaleY;
  rig.eyeR.scale.y = rig.eyeRBaseScaleY * scaleY;
}

export function createVolumetricSunbeams(scene) {
  const parts = [];
  const shafts = [
    { pos: [-1.5, 4.4, -2.0], rotZ: -0.44, rotY: 0.18, w: 2.8, h: 9.2 },
    { pos: [3.2, 4.7, -2.5],  rotZ: -0.44, rotY: 0.14, w: 3.4, h: 9.8 },
    { pos: [7.8, 4.3, -1.6],  rotZ: -0.44, rotY: 0.10, w: 2.5, h: 8.8 },
  ];
  for (const s of shafts) {
    const g = new THREE.PlaneGeometry(s.w, s.h, 1, 1);
    g.rotateZ(s.rotZ);
    g.rotateY(s.rotY);
    g.translate(s.pos[0], s.pos[1], s.pos[2]);
    const ni = g.index ? g.toNonIndexed() : g;
    parts.push(ni);
    if (ni !== g) g.dispose();
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());

  const uStrength = uniform(0.0);
  const uTime = uniform(0.0);
  const uColor = uniform(new THREE.Color(0xffe4a8));

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Monograph_GodRays_TSL',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  mat.colorNode = uColor;
  mat.opacityNode = Fn(() => {
    const tUv = uv();
    const across = sin(tUv.x.mul(3.14159265));
    const along = smoothstep(0.0, 0.25, tUv.y).mul(smoothstep(1.0, 0.15, tUv.y));
    const shimmer = float(0.85).add(sin(tUv.x.mul(18.0).add(uTime.mul(0.45))).mul(0.15));
    return across.mul(across).mul(along).mul(shimmer).mul(uStrength).mul(0.18);
  })();

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Monograph_Volumetric_Sunbeams';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  return {
    mesh,
    update(time, simHour, overcast = 0, hidden = false) {
      uTime.value = time;
      const h = ((simHour % 24) + 24) % 24;
      const morning = Math.exp(-Math.pow((h - 8.8) / 2.6, 2));
      const afternoon = Math.exp(-Math.pow((h - 16.6) / 1.9, 2)) * 0.72;
      const strength = hidden ? 0 : Math.max(morning, afternoon) * (1 - overcast * 0.8);
      uStrength.value = strength;
      mesh.visible = strength > 0.02;
    },
  };
}

export function createHatchEggProp(scene) {
  const group = new THREE.Group();
  group.name = 'Monograph_Hatch_Egg';
  group.visible = false;

  const baseMat = new THREE.MeshStandardMaterial({
    name: 'M_Hatch_Eggshell',
    color: 0xf7efe0,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const mat = patchGouacheMaterial(baseMat, { strength: 0.84, rim: 0.42, warmShadow: true }) || baseMat;

  const topHalf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), mat);
  const botHalf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), mat);
  topHalf.raycast = () => {};
  botHalf.raycast = () => {};
  group.add(topHalf, botHalf);
  scene.add(group);

  return {
    group,
    update(active, pos, progress) {
      group.visible = Boolean(active && pos && progress > 0 && progress < 1);
      if (!group.visible) return;
      group.position.set(pos.x, pos.y + 0.14, pos.z);
      const lift = Math.sin(progress * Math.PI);
      topHalf.position.set(progress * 0.18, 0.08 + lift * 0.36, 0);
      topHalf.rotation.z = -progress * 1.35;
      botHalf.position.set(-progress * 0.12, -0.04 - progress * 0.08, 0);
      botHalf.rotation.z = progress * 0.55;
      const sc = 1 - Math.max(0, (progress - 0.7) / 0.3);
      group.scale.setScalar(Math.max(0.01, sc));
    },
  };
}
