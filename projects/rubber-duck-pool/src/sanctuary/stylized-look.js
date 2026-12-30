import * as THREE from 'three/webgpu';
import {
  Fn, uniform, float, vec3, vec4, abs, positionLocal, positionWorld, normalLocal, normalWorldGeometry, normalWorld,
  normalViewGeometry, cameraPosition, modelWorldMatrixInverse, sin, dot, max, mix, smoothstep, step, saturate,
  normalize, positionWorldDirection, reflect, texture, materialColor, materialEmissive, vertexColor, length, fwidth, uniformArray, vec2, diffuseColor,
  If,
} from 'three/tsl';
import { noise } from './noise.js';
import { rainOn } from './weather-fx.js';
import { share, skyAt } from './skylight.js';

/** The wall sconces, stair lights and stone lanterns: too many to be lights of the scene, so the masonry round them adds
 * up what they throw on it. xyz: where the flame is; w: how strong, 0 for an empty place. */
export const smallLamps = Array.from({ length: 80 }, () => new THREE.Vector4(0, -99, 0, 0));
const uSmallLamps = uniformArray(smallLamps);
// The plan in squares: each lists the lamps (up to eight) that reach into it, so a wall asks only its neighbours.
const PLAN = { x: -21, z: -15, size: 2.5, nx: 17, nz: 16 }, LAMP_REACH = 2.89;
const lampSquares = Array.from({ length: PLAN.nx * PLAN.nz * 2 }, () => new THREE.Vector4(-1, -1, -1, -1)), uLampSquares = uniformArray(lampSquares);
/** Call when smallLamps has changed. */
export function sortSmallLamps() {
  for (let c = 0; c < PLAN.nx * PLAN.nz; c++) {
    const x = PLAN.x + (c % PLAN.nx) * PLAN.size, z = PLAN.z + Math.floor(c / PLAN.nx) * PLAN.size;
    const near = smallLamps.map((l, i) => ({ i, w: l.w, d: Math.hypot(Math.max(x - l.x, 0, l.x - x - PLAN.size), Math.max(z - l.z, 0, l.z - z - PLAN.size)) })).filter((l) => l.w > 0 && l.d < LAMP_REACH).sort((a, b) => a.d - b.d);
    for (let k = 0; k < 8; k++) lampSquares[c * 2 + (k >> 2)].setComponent(k & 3, near[k]?.i ?? -1);
  }
}
export const lampPools = Fn(() => {
  const sum = float(0).toVar(), at = positionWorld.xz.sub(vec2(PLAN.x, PLAN.z)).div(PLAN.size).floor().toVar();
  If(uStylizedNight.greaterThan(0.01).and(at.x.greaterThanEqual(0)).and(at.y.greaterThanEqual(0)).and(at.x.lessThan(PLAN.nx)).and(at.y.lessThan(PLAN.nz)), () => {
    const square = at.y.mul(PLAN.nx).add(at.x).mul(2).toInt().toVar();
    for (const row of [0, 1]) { const ids = uLampSquares.element(square.add(row)).toVar(); for (const k of ['x', 'y', 'z', 'w']) If(ids[k].greaterThanEqual(0), () => {
      const lamp = uSmallLamps.element(ids[k].toInt()), to = lamp.xyz.sub(positionWorld), d2 = dot(to, to).add(0.012).toVar();
      const facing = saturate(dot(normalWorld, to).div(d2.sqrt()).mul(0.85).add(0.15)), reach = saturate(float(1).sub(d2.mul(0.12)));
      sum.addAssign(lamp.w.mul(facing).mul(reach.mul(reach)).div(d2));
    }); }
  });
  return sum.mul(smoothstep(0, 0.2, uStylizedNight));
});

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

let sharedMoleGeo = null;
let sharedMoleMat = null;
const weatheredMats = new WeakMap();
const smoothOutlineGeoCache = new WeakMap();
export const uStylizedNight = uniform(0.5);
export const uStylizedWet = uniform(0.25); // how full the paving's puddles are: dry in the sun, brimming in the rain

export function setStylizedWet(wet) {
  uStylizedWet.value = wet;
}

export function setStylizedNight(night) {
  uStylizedNight.value = Math.max(0, Math.min(1, night));
}

function getSmoothOutlineGeometry(srcGeo, maxThickness = 0.055) {
  if (!srcGeo || !srcGeo.attributes?.position) return srcGeo;
  const cached = smoothOutlineGeoCache.get(srcGeo);
  if (cached) return cached;

  const posAttr = srcGeo.attributes.position;
  const nV = posAttr.count;
  const indexAttr = srcGeo.index;
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(nV / 3);

  const keyToW = new Map();
  const vToW = new Int32Array(nV);
  const wPos = [];
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < nV; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
    const key = `${Math.round(px * 1000)},${Math.round(py * 1000)},${Math.round(pz * 1000)}`;
    let wid = keyToW.get(key);
    if (wid === undefined) {
      wid = wPos.length / 3;
      keyToW.set(key, wid);
      wPos.push(px, py, pz);
    }
    vToW[i] = wid;
  }

  const nW = wPos.length / 3;
  const wNrm = new Float32Array(nW * 3);
  const wArea = new Float32Array(nW);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const maxDim = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-3);

  for (let f = 0; f < triCount; f++) {
    const i0 = indexAttr ? indexAttr.getX(f * 3) : f * 3;
    const i1 = indexAttr ? indexAttr.getX(f * 3 + 1) : f * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(f * 3 + 2) : f * 3 + 2;
    const w0 = vToW[i0], w1 = vToW[i1], w2 = vToW[i2];
    const o0 = w0 * 3, o1 = w1 * 3, o2 = w2 * 3;
    const ax = wPos[o1] - wPos[o0], ay = wPos[o1 + 1] - wPos[o0 + 1], az = wPos[o1 + 2] - wPos[o0 + 2];
    const bx = wPos[o2] - wPos[o0], by = wPos[o2 + 1] - wPos[o0 + 1], bz = wPos[o2 + 2] - wPos[o0 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const area2 = Math.hypot(nx, ny, nz);
    wNrm[o0] += nx; wNrm[o0 + 1] += ny; wNrm[o0 + 2] += nz; wArea[w0] += area2;
    wNrm[o1] += nx; wNrm[o1 + 1] += ny; wNrm[o1 + 2] += nz; wArea[w1] += area2;
    wNrm[o2] += nx; wNrm[o2 + 1] += ny; wNrm[o2 + 2] += nz; wArea[w2] += area2;
  }

  for (let w = 0; w < nW; w++) {
    const o = w * 3;
    const len = Math.hypot(wNrm[o], wNrm[o + 1], wNrm[o + 2]);
    if (len > 1e-8) {
      wNrm[o] /= len; wNrm[o + 1] /= len; wNrm[o + 2] /= len;
    } else {
      const dx = wPos[o] - cx, dy = wPos[o + 1] - cy, dz = wPos[o + 2] - cz;
      const rl = Math.hypot(dx, dy, dz);
      if (rl > 1e-8) {
        wNrm[o] = dx / rl; wNrm[o + 1] = dy / rl; wNrm[o + 2] = dz / rl;
      } else {
        wNrm[o] = 0; wNrm[o + 1] = 1; wNrm[o + 2] = 0;
      }
    }
  }

  // Smooth normals spatially across disconnected Draco/UV islands weighted by face area so tiny
  // crease slivers cannot pull the outward shell normal inward.
  const radius = maxDim * 0.14;
  const invCell = 1 / radius;
  const grid = new Map();
  for (let w = 0; w < nW; w++) {
    const o = w * 3;
    const gx = Math.floor(wPos[o] * invCell);
    const gy = Math.floor(wPos[o + 1] * invCell);
    const gz = Math.floor(wPos[o + 2] * invCell);
    const cellKey = `${gx},${gy},${gz}`;
    let bucket = grid.get(cellKey);
    if (!bucket) {
      bucket = [];
      grid.set(cellKey, bucket);
    }
    bucket.push(w);
  }

  const smoothNrm = new Float32Array(nW * 3);
  const r2 = radius * radius;
  for (let w = 0; w < nW; w++) {
    const o = w * 3;
    const px = wPos[o], py = wPos[o + 1], pz = wPos[o + 2];
    const gx = Math.floor(px * invCell);
    const gy = Math.floor(py * invCell);
    const gz = Math.floor(pz * invCell);
    let sx = 0, sy = 0, sz = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(`${gx + dx},${gy + dy},${gz + dz}`);
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const nb = bucket[bi];
            const no = nb * 3;
            const ddx = wPos[no] - px, ddy = wPos[no + 1] - py, ddz = wPos[no + 2] - pz;
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < r2) {
              const t = 1 - Math.sqrt(d2) / radius;
              const wt = t * t * Math.max(wArea[nb], 1e-6);
              sx += wNrm[no] * wt;
              sy += wNrm[no + 1] * wt;
              sz += wNrm[no + 2] * wt;
            }
          }
        }
      }
    }
    const len = Math.hypot(sx, sy, sz);
    if (len > 1e-6) {
      smoothNrm[o] = sx / len;
      smoothNrm[o + 1] = sy / len;
      smoothNrm[o + 2] = sz / len;
    } else {
      smoothNrm[o] = wNrm[o];
      smoothNrm[o + 1] = wNrm[o + 1];
      smoothNrm[o + 2] = wNrm[o + 2];
    }
  }

  // Drop inward-facing wing-crease walls, inverted-winding faces, and slivers that flip under
  // extrusion instead of bending individual seam vertices and opening silhouette saw-teeth.
  const tTest = maxThickness;
  const keptIndices = [];
  for (let f = 0; f < triCount; f++) {
    const i0 = indexAttr ? indexAttr.getX(f * 3) : f * 3;
    const i1 = indexAttr ? indexAttr.getX(f * 3 + 1) : f * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(f * 3 + 2) : f * 3 + 2;
    const o0 = vToW[i0] * 3, o1 = vToW[i1] * 3, o2 = vToW[i2] * 3;
    const p0x = wPos[o0], p0y = wPos[o0 + 1], p0z = wPos[o0 + 2];
    const p1x = wPos[o1], p1y = wPos[o1 + 1], p1z = wPos[o1 + 2];
    const p2x = wPos[o2], p2y = wPos[o2 + 1], p2z = wPos[o2 + 2];
    const fnx = (p1y - p0y) * (p2z - p0z) - (p1z - p0z) * (p2y - p0y);
    const fny = (p1z - p0z) * (p2x - p0x) - (p1x - p0x) * (p2z - p0z);
    const fnz = (p1x - p0x) * (p2y - p0y) - (p1y - p0y) * (p2x - p0x);
    const fl = Math.hypot(fnx, fny, fnz);
    if (fl <= 1e-8) continue;

    const snx = smoothNrm[o0] + smoothNrm[o1] + smoothNrm[o2];
    const sny = smoothNrm[o0 + 1] + smoothNrm[o1 + 1] + smoothNrm[o2 + 1];
    const snz = smoothNrm[o0 + 2] + smoothNrm[o1 + 2] + smoothNrm[o2 + 2];
    const sl = Math.hypot(snx, sny, snz);
    if (sl <= 1e-8 || fnx * snx + fny * sny + fnz * snz <= 0.25 * fl * sl) continue;

    const e0x = p0x + smoothNrm[o0] * tTest, e0y = p0y + smoothNrm[o0 + 1] * tTest, e0z = p0z + smoothNrm[o0 + 2] * tTest;
    const e1x = p1x + smoothNrm[o1] * tTest, e1y = p1y + smoothNrm[o1 + 1] * tTest, e1z = p1z + smoothNrm[o1 + 2] * tTest;
    const e2x = p2x + smoothNrm[o2] * tTest, e2y = p2y + smoothNrm[o2 + 1] * tTest, e2z = p2z + smoothNrm[o2 + 2] * tTest;
    const gnx = (e1y - e0y) * (e2z - e0z) - (e1z - e0z) * (e2y - e0y);
    const gny = (e1z - e0z) * (e2x - e0x) - (e1x - e0x) * (e2z - e0z);
    const gnz = (e1x - e0x) * (e2y - e0y) - (e1y - e0y) * (e2x - e0x);
    const gl = Math.hypot(gnx, gny, gnz);
    if (gl <= 1e-8 || fnx * gnx + fny * gny + fnz * gnz < 0.08 * fl * gl) continue;

    keptIndices.push(i0, i1, i2);
  }

  const outNormals = new Float32Array(nV * 3);
  for (let i = 0; i < nV; i++) {
    const o = vToW[i] * 3;
    outNormals[i * 3] = smoothNrm[o];
    outNormals[i * 3 + 1] = smoothNrm[o + 1];
    outNormals[i * 3 + 2] = smoothNrm[o + 2];
  }

  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute('position', posAttr);
  outlineGeo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
  if (keptIndices.length > 0) {
    const IndexArray = nV > 65535 ? Uint32Array : Uint16Array;
    outlineGeo.setIndex(new THREE.BufferAttribute(new IndexArray(keptIndices), 1));
  } else if (indexAttr) {
    outlineGeo.setIndex(indexAttr);
  }
  outlineGeo.computeBoundingBox();
  outlineGeo.computeBoundingSphere();

  smoothOutlineGeoCache.set(srcGeo, outlineGeo);
  return outlineGeo;
}

function createOutlineNodeMaterial(hex, thickness, { shakeable = false, opacity = 1.0 } = {}) {
  const uColor = uniform(new THREE.Color(hex));
  const uThickness = uniform(thickness);
  const uOpacity = uniform(opacity);
  const uShake = uniform(0.0);
  const uTime = uniform(0.0);

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sticker_Outline',
    side: THREE.BackSide,
    transparent: opacity < 0.99,
    depthWrite: true,
  });

  mat.positionNode = Fn(() => {
    const n = normalize(normalLocal);
    const camLocal = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1.0)).xyz;
    const toCam = normalize(camLocal.sub(positionLocal));
    // Keep BackSide hull behind the front surface at concave creases while preserving full silhouette width
    const pushBack = max(dot(n, toCam), float(0.0)).add(0.95);
    const nSafe = n.sub(toCam.mul(pushBack));
    const jitter = shakeable
      ? uShake.mul(0.022).mul(sin(uTime.mul(54.0).add(positionLocal.y.mul(19.0)).add(positionLocal.x.mul(13.0))))
      : float(0.0);
    return positionLocal.add(nSafe.mul(uThickness.add(jitter)));
  })();
  mat.colorNode = uColor;
  if (opacity < 0.99) mat.opacityNode = uOpacity;
  mat.uniforms = { uColor, uThickness, uOpacity, uShake, uTime };
  return mat;
}

function createStickerOutlineMat() {
  return createOutlineNodeMaterial(STICKER_OUTLINE_HEX, 0.048, { shakeable: true });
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

/** Moss at this point: its colour, and how much of it there is (w). It settles on what faces up, in patches with ragged
 * edges and stray cushions round them; a patch is cushions crowded together, dark between, fuzzed at the tips. */
export const mossGrowth = Fn(() => {
  const p = positionWorld;
  const up = smoothstep(0.45, 0.92, normalize(normalWorldGeometry).y), moss = vec4(0).toVar();
  If(up.greaterThan(0), () => {
    const pixel = length(fwidth(p));
    const near = float(1.0).sub(smoothstep(0.004, 0.016, pixel)), mid = float(1.0).sub(smoothstep(0.014, 0.05, pixel));
    // cushions of every size run into one another; from afar only their mean is left
    const swell = noise(p.mul(8.5)).mul(0.42).add(noise(p.mul(21.0).add(4.0)).mul(0.30)).add(noise(p.mul(47.0).add(8.0)).mul(0.16));
    const cushion = saturate(swell.mul(mid).add(0.58)).toVar();
    const patch = noise(p.mul(1.15)).mul(0.75).add(noise(p.mul(4.1).add(9.0)).mul(0.42));
    const depth = patch.add(up.mul(0.40)).add(cushion.sub(0.55).mul(0.55)).sub(0.36).toVar(); // how thick it lies
    const cover = smoothstep(0.0, 0.05, depth).mul(up);
    const fuzz = noise(p.mul(230.0)).mul(0.30).add(noise(p.mul(96.0)).mul(0.24)).mul(near);
    const lit = smoothstep(0.22, 0.95, cushion.add(fuzz)).mul(smoothstep(-0.02, 0.24, depth).mul(0.65).add(0.35));
    const hue = smoothstep(-0.35, 0.4, noise(p.mul(0.63).add(31.0)));
    const deep = vec3(0.012, 0.024, 0.007), tip = mix(vec3(0.052, 0.096, 0.018), vec3(0.118, 0.136, 0.026), hue);
    moss.assign(vec4(mix(deep, tip, lit), cover));
  });
  return moss;
});

/** Metres between a surface and where it looks up its shadow. */
export const SHADOW_SKIN = 0.025;
/** Where the sun (by night the moon) stands; the page keeps it. */
export const uSunDir = uniform(new THREE.Vector3(0, 1, 0));

/** How much of the bath house's own lamp gets to where this is: all of it in the room and just round its paper walls, and
 * beyond them only what the doorway lets by, under the curtain. */
const fromTheRoom = Fn(([lamp]) => {
  const p = positionWorld, inside = float(1).sub(smoothstep(2.98, 3.25, abs(p.x.add(14.325)))).mul(float(1).sub(smoothstep(5.86, 6.12, abs(p.z.add(3.175)))));
  const at = mix(lamp, p, saturate(float(2.72).sub(lamp.z).div(max(p.z.sub(lamp.z), 0.01)))); // where the ray meets the front wall
  const door = smoothstep(-15.66, -15.52, at.x).mul(float(1).sub(smoothstep(-13.12, -12.98, at.x))).mul(float(1).sub(smoothstep(1.55, 1.85, at.y))).mul(step(0.40, at.y));
  return max(inside, door.mul(step(2.6, p.z)));
});

/** Works a lamp out only where its light arrives. The first light (the sun) is worked out everywhere, and with it all that the
 * others share. */
export function whereItReaches(model) {
  const direct = model.direct.bind(model); let first = true;
  model.direct = (light, builder) => {
    if (first) { first = false; direct(light, builder); return; }
    const { room } = light.lightNode.light.userData, lightColor = (room ? light.lightColor.mul(fromTheRoom(room)) : light.lightColor).toVar();
    If(max(lightColor.r, max(lightColor.g, lightColor.b)).greaterThan(1e-4), () => { direct({ ...light, lightColor }, builder); });
  };
  return model;
}

/** Bumps cannot catch a lamp that is behind the surface itself: light fades out where the smooth surface turns from it. */
export class GroundedLighting extends THREE.PhysicalLightingModel {
  direct(light, builder) {
    const lightColor = light.lightColor.mul(smoothstep(0.0, 0.12, dot(normalViewGeometry, light.lightDirection)));
    super.direct({ ...light, lightColor }, builder);
  }
  // under the bath house's roof no sky is mirrored: what comes back is its own paper and cedar
  indirect(builder) {
    const q = positionWorld.add(normalWorldGeometry.mul(0.08)), x = abs(q.x.add(14.325));
    const rise = float(1).sub(x.div(5.1)), inside = step(x, 2.98).mul(step(abs(q.z.add(3.175)), 5.86)).mul(step(0.45, q.y)).mul(step(q.y, rise.mul(rise).mul(0.48).add(rise.mul(0.52)).mul(2.95).add(3.12)));
    // by day it comes low through the paper and is lost among the rafters; by night the lamps leave the corners dark
    const room = mix(vec3(0.56, 0.52, 0.455), vec3(0.40, 0.27, 0.155), uStylizedNight).mul(mix(float(1), float(0.42), smoothstep(2.2, 5.0, q.y)));
    const { radiance, irradiance, iblIrradiance } = builder.context, sky = skyAt(positionWorld, normalWorldGeometry).toVar(), from = share(sky, normalWorld), back = share(sky, reflect(positionWorldDirection, normalWorld));
    for (const [light, much] of [[radiance, back], [iblIrradiance, from], [irradiance, from]]) light.assign(mix(light.mul(much), room.mul(dot(light, vec3(0.3, 0.5, 0.2))), inside));
    super.indirect(builder);
  }
}

/** How dirty this is (0 to 1): broad stains, and on what stands upright the runs that rain leaves down it. */
export const soiling = Fn(() => {
  const p = positionWorld, upright = float(1.0).sub(smoothstep(0.35, 0.75, abs(normalWorldGeometry.y)));
  const near = float(1.0).sub(smoothstep(0.02, 0.09, length(fwidth(p))));
  const stains = noise(p.mul(1.3)).mul(0.62).add(noise(p.mul(4.7).add(7.0)).mul(0.38));
  const runs = noise(vec3(p.x.mul(11.0), p.y.mul(0.7), p.z.mul(11.0))).mul(upright).mul(near);
  return smoothstep(-0.25, 0.62, stains.add(runs.mul(0.55)));
});

/** Turns a loaded material into one that weathers. It is lit by the sun, the lamps and its surroundings only.
 * toy: moulded vinyl, glossy under a thin clear skin; masonry: takes the small lamps' light; moss: how much grows on it. */
export function weatherMaterial(mat, { toy = false, moss = 0, masonry = moss > 0 } = {}) {
  if (!mat || !mat.isMeshStandardMaterial) return null;
  if (mat.userData?.weathered && mat.isNodeMaterial) return mat;
  if (weatheredMats.has(mat)) return weatheredMats.get(mat);

  const nodeMat = mat.isNodeMaterial ? mat : toy ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
  if (nodeMat !== mat) copyStandardPropsToNode(mat, nodeMat);
  const metal = nodeMat.metalness >= 0.75;
  if (nodeMat.side !== THREE.DoubleSide) {
    nodeMat.setupLightingModel = () => whereItReaches(new GroundedLighting(toy));
    // three lifts the shadow lookup off the surface along its bumped normal, which drew islands of false shadow on rough
    // stone: lift it along the smooth one
    nodeMat.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.sub(normalWorld).mul(SHADOW_SKIN));
  }
  if (nodeMat.aoMap) nodeMat.aoMapIntensity = 0.8;

  // materialColor already holds colour times map
  const albedo = () => (nodeMat.vertexColors ? materialColor.rgb.mul(vertexColor().rgb) : materialColor.rgb);
  const rough = nodeMat.roughness;
  if (toy) {
    nodeMat.metalness = 0;
    nodeMat.clearcoat = 0.75;
    nodeMat.clearcoatRoughness = 0.10;
    // handled: the skin is scuffed in patches, and scuffs scatter
    nodeMat.roughnessNode = Fn(() => {
      const p = positionLocal, scuff = noise(p.mul(6.0)).mul(0.6).add(noise(p.mul(27.0)).mul(0.4));
      return saturate(float(0.36).add(scuff.mul(0.12)));
    })();
    nodeMat.colorNode = albedo();
  } else if (metal) {
    nodeMat.colorNode = Fn(() => albedo().mul(mix(float(1.0), float(0.52), soiling().mul(0.7))))();
    nodeMat.roughnessNode = Fn(() => {
      const worn = noise(positionWorld.mul(5.0)).mul(0.6).add(noise(positionWorld.mul(21.0)).mul(0.4));
      const base = nodeMat.roughnessMap ? texture(nodeMat.roughnessMap).g.mul(rough) : float(Math.max(rough, 0.2));
      return saturate(base.add(worn.mul(0.18)).add(soiling().mul(0.16)));
    })();
  } else {
    nodeMat.colorNode = Fn(() => {
      const alb = albedo().toVar();
      alb.mulAssign(mix(vec3(1.0), vec3(0.50, 0.46, 0.40), soiling().mul(0.62)));
      if (moss > 0.01) {
        const grown = mossGrowth().toVar();
        alb.assign(mix(alb, grown.xyz, grown.w.mul(moss)));
      }
      return alb;
    })();
    nodeMat.roughnessNode = Fn(() => {
      const dry = (nodeMat.roughnessMap ? texture(nodeMat.roughnessMap).g.mul(rough) : float(rough)).add(soiling().mul(0.14)).clamp(0.34, 0.98);
      // stone out in the open is damp more often than not, and rain leaves a film on it
      return moss > 0.01 ? mix(dry.max(0.74), float(0.34), max(uStylizedWet.mul(0.7), rainOn(positionWorld)).mul(0.7)) : dry;
    })();
  }
  if (masonry && !metal) nodeMat.emissiveNode = Fn(() => materialEmissive.add(diffuseColor.rgb.mul(vec3(0.318, 0.165, 0.048)).mul(lampPools())))();

  nodeMat.userData.weathered = true;
  nodeMat.needsUpdate = true;
  weatheredMats.set(mat, nodeMat);
  return nodeMat;
}

/** Weathers every material of a loaded chunk. Returns how many. */
export function weatherSanctuary(root) {
  let count = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (obj.name.endsWith('_StickerOutline')) return;
    const isDuckMesh = obj.name.includes('DuckBody') || obj.name.includes('DuckBeak') || obj.name.startsWith('TrophyDuck_');
    if (obj.material.name?.includes('DuckEyeCatchlight')) {
      obj.material.emissive?.setHex(0xffffff);
      obj.material.emissiveIntensity = 0.6;
      obj.material.color?.setHex(0xffffff);
      obj.material.roughness = 0.08;
      obj.material.needsUpdate = true;
      return;
    }
    const next = [obj.material].flat().map((m) => {
      if (shouldSkipStylize(obj.name, m)) return m;
      const mn = (m.name || '').toLowerCase();
      const isStone = mn.includes('basalt') || mn.includes('stone');
      count += 1;
      return weatherMaterial(m, {
        toy: isDuckMesh || mn.includes('vinyl'),
        moss: isStone ? 0.92 : 0.0,
        masonry: isStone || mn.includes('brick'),
      });
    });
    obj.material = Array.isArray(obj.material) ? next : next[0];
  });
  return count;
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
        const patched = weatherMaterial(m, { toy: true });
        if (patched) {
          nextMats[i] = patched;
          replaced = true;
        }
      }
    }
    if (replaced) ch.material = isMulti ? nextMats : nextMats[0];
  });

  let stickerOutline = null;
  const drawOutline = () => {
    if (!bodyMesh?.geometry) return null;
    stickerOutline = new THREE.Mesh(getSmoothOutlineGeometry(bodyMesh.geometry, 0.055), createStickerOutlineMat());
    stickerOutline.name = `${duckRoot.name}_StickerOutline`;
    stickerOutline.visible = false;
    stickerOutline.castShadow = false;
    stickerOutline.receiveShadow = false;
    stickerOutline.raycast = () => {};
    bodyMesh.add(stickerOutline);
    return stickerOutline;
  };

  let beautyMark = null;
  if (designId === '01-classic' && eyeL) { // it belongs under the modelled eye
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
    /** Made when it is first asked for: working one out takes about 12 ms. */
    get stickerOutline() { return stickerOutline ?? drawOutline(); },
    beautyMark,
    stickerActive: false,
  };
  duckRoot.userData.cartoonRig = rig;
  return rig;
}

export function setDuckStickerHighlight(rig, active, shake = 0) {
  if (!rig || (!active && !rig.stickerActive) || !rig.stickerOutline) return;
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
  if (rig.stickerActive && rig.stickerOutline.material?.uniforms) {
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
  const mat = weatherMaterial(baseMat);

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
