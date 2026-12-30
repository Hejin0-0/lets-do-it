import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraViewMatrix, clamp, diffuseColor, float, fwidth, length, mix, normalize,
  normalWorld, normalWorldGeometry, positionWorld, select, sin, smoothstep, step, texture, vec2, vec3, vec4,
} from 'three/tsl';
import {
  V, TAU, own, heap, meshOf, pour, place, eased, pipe, lathe, plate, ball, boulder,
} from './shapes.js';
import { UPPER } from './grounds.js';
import { timber, cutStone, agedBrass, leaning, fade } from './finishes.js';
import { GroundedLighting, SHADOW_SKIN, lampPools, mossGrowth, soiling, whereItReaches } from './stylized-look.js';
import { noise } from './noise.js';
import { SIGN_LETTERS } from './sign-letters.js';

export const SIGNPOST_POS = Object.freeze([-5.6, UPPER, 6.6]);
export const SIGNPOST_YAW = 0.2;
export const SIGNPOST_HEIGHT = 1.56;
/** How much larger it stands than it is drawn here: its words are read from the first view, some 25 m away. */
export const SIGNPOST_SCALE = 1.5;

const POST_BASE_RADIUS = 0.056;
const POST_TOP_RADIUS = 0.044;
const POST_FOOT_DEPTH = 0.06;
const POST_CAP_RADIUS = 0.054;

const PEBBLE_COUNT = 9;
const PEBBLE_RING_RADIUS = 0.088;
const PEBBLE_SCALE_MIN = 0.028;
const PEBBLE_SCALE_MAX = 0.052;

const ROPE_COIL_Y = 0.36;
const ROPE_COIL_TURNS = 5;
const ROPE_RADIUS = 0.0115;

const DUCK_TOP_SCALE = 0.24;

const BOARD_HEIGHT = 0.235;
const BOARD_TIP = 0.105;
const BOARD_THICKNESS = 0.036;
const BOARD_NOTCH = 0.032;
const BOARD_BORDER_INSET = 0.018;
const BOARD_BORDER_RADIUS = 0.0042;
const BOARD_FACE_Z = 0.052;
const NAIL_RADIUS = 0.0092;
const NAIL_Y_OFFSET = 0.068;

const PALE_PAINT_HEX = 0xf5efe0;
const ROPE_HEX = 0xf0e9d7;
const DUCK_YELLOW_HEX = 0xf5c52b;
const DUCK_BILL_HEX = 0xeb6f20;
const DUCK_EYE_HEX = 0x18171c;

export const SIGNPOST_BOARDS = Object.freeze([
  { id: 'pool', label: 'The Pool', labelKey: 'places.pool', href: './index.html', y: 1.33, width: 0.96, way: 1, color: 0x2f9a94, yaw: -0.05, tilt: 0.018 },
  { id: 'sanctuary', label: 'The Sanctuary', labelKey: 'places.sanctuary', href: '#app', y: 1.06, width: 1.18, way: -1, color: 0xcf5a3c, yaw: 0.05, tilt: -0.014 },
  { id: 'afterhours', label: 'After Hours', labelKey: 'places.afterhours', href: './afterhours.html', y: 0.79, width: 1.10, way: 1, color: 0x2c4f78, yaw: 0.04, tilt: 0.012 },
]);

const linVec = (hex) => vec3(...new THREE.Color(hex).toArray());

function postSplineCenter(y) {
  const t = Math.max(0, Math.min(1, y / SIGNPOST_HEIGHT));
  return [
    0.007 * Math.sin(t * Math.PI * 1.3),
    y,
    0.004 * Math.sin(t * Math.PI * 2.1),
  ];
}

function postRadiusAt(y) {
  const t = Math.max(0, Math.min(1, (y + POST_FOOT_DEPTH) / (SIGNPOST_HEIGHT + POST_FOOT_DEPTH)));
  return POST_BASE_RADIUS + (POST_TOP_RADIUS - POST_BASE_RADIUS) * t;
}

function arrowPolygon(width, height, tip, notch, way, inset = 0) {
  const raw = [
    [-width / 2 + inset, -height / 2 + inset],
    [width / 2 - tip - inset * 0.4, -height / 2 + inset],
    [width / 2 - inset * 1.45, 0],
    [width / 2 - tip - inset * 0.4, height / 2 - inset],
    [-width / 2 + inset, height / 2 - inset],
    [-width / 2 + notch + inset, 0],
  ];
  const turned = raw.map(([x, y]) => [way * x, y]);
  return way < 0 ? turned.reverse() : turned;
}

function finishSignMaterial(name, lookFn, { clearcoat = 0 } = {}) {
  const mat = clearcoat > 0
    ? new THREE.MeshPhysicalNodeMaterial({ name, metalness: 0, clearcoat, clearcoatRoughness: 0.24 })
    : new THREE.MeshStandardNodeMaterial({ name, metalness: 0 });
  const bump = vec3().toVar();
  const out = Fn(() => lookFn(bump))().toVar();
  mat.colorNode = out.xyz;
  mat.roughnessNode = out.w;
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(bump, 0)).xyz);
  mat.setupLightingModel = () => whereItReaches(new GroundedLighting(false));
  mat.receivedShadowPositionNode = positionWorld.add(normalWorldGeometry.sub(normalWorld).mul(SHADOW_SKIN));
  mat.emissiveNode = diffuseColor.rgb.mul(vec3(0.318, 0.165, 0.048)).mul(lampPools());
  mat.userData.weathered = true;
  return mat;
}

function createPostMaterial(woodMaps) {
  const mat = timber(woodMaps, [0.245, 0.118, 0.052], { handled: true, gloss: 0.36, name: 'M_Signpost_Wood' });
  const baseColor = mat.colorNode;
  mat.colorNode = Fn(() => {
    const moss = mossGrowth().toVar();
    const footBlend = smoothstep(0.26, 0.01, positionWorld.y.sub(UPPER));
    return mix(baseColor, moss.xyz, moss.w.mul(footBlend).mul(0.88));
  })();
  return mat;
}

function createBoardMaterial(woodMaps) {
  return finishSignMaterial('M_Signpost_Boards', (bump) => {
    const s = attribute('stuff', 'vec4');
    const p = positionWorld;
    const N = normalize(normalWorldGeometry);
    const near = fade(0.002, 0.012, length(fwidth(p)));

    const uv = vec2(s.x.mul(0.75).add(s.z.mul(1.7)), s.y.mul(2.1).add(s.z.mul(3.1)));
    const grainColor = texture(woodMaps.color, uv).rgb;
    const grainSlope = texture(woodMaps.normal, uv).xy.mul(2).sub(1);

    const coat0 = linVec(SIGNPOST_BOARDS[0].color);
    const coat1 = linVec(SIGNPOST_BOARDS[1].color);
    const coat2 = linVec(SIGNPOST_BOARDS[2].color);
    const paint = select(s.z.lessThan(0.5), coat0, select(s.z.lessThan(1.5), coat1, coat2)).toVar();

    paint.mulAssign(grainColor.mul(0.55).add(0.82));
    paint.mulAssign(mix(vec3(1.0), vec3(0.62, 0.58, 0.52), soiling().mul(0.32)));

    const chip = smoothstep(-0.12, 0.42, noise(p.mul(22).add(s.z.mul(3.7))).add(noise(p.mul(68)).mul(0.45)));
    const rimWear = clamp(s.w, 0, 1).mul(chip.mul(0.76).add(0.24));
    const bareCedar = grainColor.mul(vec3(0.62, 0.36, 0.17)).add(vec3(0.06, 0.035, 0.015));
    const finalColor = mix(paint, bareCedar, rimWear.mul(0.78)).toVar();

    const moss = mossGrowth().toVar();
    finalColor.assign(mix(finalColor, moss.xyz, moss.w.mul(clamp(s.w, 0, 1)).mul(0.22)));

    bump.assign(leaning(N, grainSlope.mul(0.26).mul(near), s.xy));
    return vec4(finalColor, clamp(float(0.50).add(rimWear.mul(0.26)).add(grainColor.r.mul(0.10)), 0.36, 0.90));
  });
}

function createLetteringMaterial() {
  return finishSignMaterial('M_Signpost_Letters', (bump) => {
    const s = attribute('stuff', 'vec4');
    const p = positionWorld;
    const N = normalize(normalWorldGeometry);
    const blotch = noise(p.mul(28)).mul(0.08).add(0.96);
    const rub = smoothstep(0.15, 0.65, noise(p.mul(44)).add(0.2)).mul(clamp(s.w, 0, 1)).mul(0.14);
    bump.assign(N);
    return vec4(linVec(PALE_PAINT_HEX).mul(blotch).mul(float(1).sub(rub)), float(0.54));
  });
}

function createRopeMaterial() {
  return finishSignMaterial('M_Signpost_Rope', (bump) => {
    const s = attribute('stuff', 'vec4');
    const p = positionWorld;
    const N = normalize(normalWorldGeometry);
    const near = fade(0.001, 0.006, length(fwidth(p)));
    const twist = sin(s.x.mul(360).add(s.y.mul(220)));
    const grime = smoothstep(0.0, 0.20, p.y.sub(UPPER + (ROPE_COIL_Y - 0.12) * SIGNPOST_SCALE));
    const tone = linVec(ROPE_HEX)
      .mul(twist.mul(0.14).mul(near).add(noise(p.mul(36)).mul(0.14)).add(0.94))
      .mul(mix(float(0.84), float(1.0), grime));
    bump.assign(leaning(N, vec2(twist.mul(0.32).mul(near), 0), s.xy));
    return vec4(tone, float(0.86));
  });
}

function createDuckMaterial() {
  return finishSignMaterial('M_Signpost_Duck', (bump) => {
    const s = attribute('stuff', 'vec4');
    const p = positionWorld;
    const N = normalize(normalWorldGeometry);
    const yellow = linVec(DUCK_YELLOW_HEX);
    const bill = linVec(DUCK_BILL_HEX);
    const eye = linVec(DUCK_EYE_HEX);
    const isBody = step(s.z, 0.5);
    const isBill = step(0.5, s.z).mul(step(s.z, 1.5));
    const c = select(isBody.greaterThan(0.5), yellow, select(isBill.greaterThan(0.5), bill, eye)).toVar();
    c.mulAssign(noise(p.mul(32)).mul(0.08).add(0.96));
    bump.assign(N);
    const rough = mix(float(0.38), float(0.22), step(1.5, s.z));
    return vec4(c, rough);
  }, { clearcoat: 0.45 });
}

function addTopDuck(heapOut, m) {
  const addEllipsoid = (x, y, z, sx, sy, sz, id, tiltZ = 0, seg = 16) => {
    const local = new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), tiltZ),
      V(sx, sy, sz),
    );
    ball(heapOut, m.clone().multiply(local), seg, id);
  };
  addEllipsoid(0, 0.24, 0, 0.43, 0.26, 0.29, 0);
  addEllipsoid(-0.34, 0.36, 0, 0.19, 0.12, 0.14, 0, -0.68, 12);
  addEllipsoid(0.18, 0.43, 0, 0.16, 0.22, 0.17, 0, -0.16, 12);
  addEllipsoid(0.22, 0.65, 0, 0.21, 0.20, 0.195, 0);
  for (const s of [-1, 1]) {
    addEllipsoid(-0.04, 0.28, s * 0.23, 0.25, 0.15, 0.085, 0, -0.12, 12);
    addEllipsoid(0.33, 0.70, s * 0.155, 0.028, 0.032, 0.024, 2, 0, 8);
  }
  addEllipsoid(0.45, 0.61, 0, 0.135, 0.042, 0.115, 1, -0.08, 12);
}

function addBoardWord(heapOut, text, boardWidth, boardWay, boardMatrix) {
  const entry = SIGN_LETTERS[text];
  if (!entry) return;
  const availW = boardWidth - BOARD_TIP - 0.092;
  const availH = BOARD_HEIGHT * 0.56;
  const k = Math.min(availW / entry.w, availH / entry.h);
  const offsetX = -boardWay * (BOARD_TIP * 0.46 - 0.016);
  const strokeRadius = Math.max(0.0046, entry.line * k * 0.52);
  const faceMatrix = boardMatrix.clone()
    .multiply(new THREE.Matrix4().makeTranslation(offsetX, 0, BOARD_THICKNESS / 2 + 0.0012))
    .multiply(new THREE.Matrix4().makeScale(1, 1, 0.45));

  for (const rawPath of entry.paths) {
    const pts = [];
    for (const [px, py] of rawPath) {
      const p = V((px - entry.w / 2) * k, (entry.h / 2 - py) * k, 0);
      if (!pts.length || p.distanceToSquared(pts[pts.length - 1]) > 1e-8) pts.push(p);
    }
    if (pts.length < 2) continue;
    if (pts[0].distanceTo(pts[pts.length - 1]) < strokeRadius * 0.5 && pts.length === 2) {
      ball(heapOut, faceMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(pts[0].x, pts[0].y, 0)).scale(V(strokeRadius * 1.25, strokeRadius * 1.25, strokeRadius * 1.25)), 8, 1);
    } else {
      pipe(heapOut, pts, strokeRadius, { seg: 8, m: faceMatrix, id: 1 });
    }
  }
}

function addMesh(group, geometry, material, name) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  group.add(mesh);
  return mesh;
}

/** Builds the painted wooden directional signpost for the Sanctuary lower terrace. */
export function createSignpost(scans) {
  const group = new THREE.Group();
  group.name = 'Sanctuary_Signpost';
  group.position.set(...SIGNPOST_POS);
  group.rotation.y = SIGNPOST_YAW;
  group.scale.setScalar(SIGNPOST_SCALE);

  const woodHeap = heap();
  const pebbleHeap = heap();
  const ropeHeap = heap();
  const boardHeap = heap();
  const letterHeap = heap();
  const brassHeap = heap();
  const duckHeap = heap();

  const postPoints = Array.from({ length: 9 }, (_, i) => {
    const y = -POST_FOOT_DEPTH + (i / 8) * (SIGNPOST_HEIGHT - 0.01 + POST_FOOT_DEPTH);
    return V(...postSplineCenter(y));
  });
  pipe(woodHeap, postPoints, (t) => {
    const y = -POST_FOOT_DEPTH + t * (SIGNPOST_HEIGHT - 0.01 + POST_FOOT_DEPTH);
    return postRadiusAt(y);
  }, { seg: 20 });

  const capOrigin = postSplineCenter(SIGNPOST_HEIGHT - 0.012);
  lathe(woodHeap, [
    [0, 0],
    [POST_CAP_RADIUS * 0.92, 0],
    [POST_CAP_RADIUS, 0.012],
    [POST_CAP_RADIUS, 0.024],
    [POST_CAP_RADIUS * 0.80, 0.036],
    [0, 0.038],
  ], { seg: 24, m: place(capOrigin[0], capOrigin[1], capOrigin[2]) });

  for (let i = 0; i < PEBBLE_COUNT; i++) {
    const a = (i / PEBBLE_COUNT) * TAU + (own(i, 0) - 0.5) * 0.35;
    const dist = PEBBLE_RING_RADIUS * (0.85 + own(i, 1) * 0.38);
    const scale = PEBBLE_SCALE_MIN + own(i, 2) * (PEBBLE_SCALE_MAX - PEBBLE_SCALE_MIN);
    const m = new THREE.Matrix4().compose(
      V(Math.cos(a) * dist, scale * 0.34, Math.sin(a) * dist),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((own(i, 3) - 0.5) * 0.25, a + own(i, 4) * TAU, (own(i, 5) - 0.5) * 0.25)),
      V(scale * (1.05 + own(i, 6) * 0.35), scale * (0.56 + own(i, 7) * 0.16), scale * (0.90 + own(i, 0) * 0.28)),
    );
    boulder(pebbleHeap, 31 + i * 7, { detail: 3, edge: 0.14, m });
  }

  const coilSteps = ROPE_COIL_TURNS * 18;
  const coilPts = Array.from({ length: coilSteps + 1 }, (_, i) => {
    const turns = i / 18;
    const a = turns * TAU;
    const y = ROPE_COIL_Y + turns * ROPE_RADIUS * 1.92;
    const [cx, , cz] = postSplineCenter(y);
    const r = postRadiusAt(y) + ROPE_RADIUS * 0.85;
    return V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
  });
  pipe(ropeHeap, coilPts, ROPE_RADIUS, { seg: 8 });

  const tailTopY = ROPE_COIL_Y + ROPE_COIL_TURNS * ROPE_RADIUS * 1.92;
  const [tx, , tz] = postSplineCenter(ROPE_COIL_Y);
  const tr = postRadiusAt(ROPE_COIL_Y) + ROPE_RADIUS * 0.92;
  pipe(ropeHeap, [
    V(tx + Math.cos(0.65) * tr, tailTopY - 0.01, tz + Math.sin(0.65) * tr),
    V(tx + Math.cos(0.72) * (tr + 0.012), tailTopY - 0.06, tz + Math.sin(0.72) * (tr + 0.012)),
    V(tx + Math.cos(0.62) * (tr + 0.016), ROPE_COIL_Y - 0.02, tz + Math.sin(0.62) * (tr + 0.016)),
    V(tx + Math.cos(0.70) * (tr + 0.024), ROPE_COIL_Y - 0.11, tz + Math.sin(0.70) * (tr + 0.024)),
  ], ROPE_RADIUS * 0.82, { seg: 7 });

  const duckSpot = postSplineCenter(SIGNPOST_HEIGHT + 0.023);
  addTopDuck(duckHeap, place(duckSpot[0], duckSpot[1], duckSpot[2] + 0.01, 0.18, DUCK_TOP_SCALE));

  const picks = [];
  SIGNPOST_BOARDS.forEach((board, idx) => {
    const [pcx, , pcz] = postSplineCenter(board.y);
    const anchorX = board.way * (board.width * 0.20);
    const boardMatrix = place(pcx + anchorX, board.y, pcz + BOARD_FACE_Z, board.yaw)
      .multiply(new THREE.Matrix4().makeRotationZ(board.tilt));
    const centeredZ = boardMatrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -BOARD_THICKNESS / 2));

    const outerPts = arrowPolygon(board.width, BOARD_HEIGHT, BOARD_TIP, BOARD_NOTCH, board.way, 0);
    const shape = new THREE.Shape(outerPts.map(([x, y]) => new THREE.Vector2(x, y)));
    plate(boardHeap, shape, BOARD_THICKNESS, { bevel: 0.0045, m: centeredZ, id: idx, curve: 4 });

    const borderPts2D = arrowPolygon(board.width, BOARD_HEIGHT, BOARD_TIP, BOARD_NOTCH, board.way, BOARD_BORDER_INSET);
    const roundedBorder = eased(borderPts2D, 0.008, 2, true);
    roundedBorder.pop();
    const borderPts3D = roundedBorder.map((q) => V(q.d, q.y, 0));
    const borderMatrix = boardMatrix.clone()
      .multiply(new THREE.Matrix4().makeTranslation(0, 0, BOARD_THICKNESS / 2 + 0.0008))
      .multiply(new THREE.Matrix4().makeScale(1, 1, 0.45));
    pipe(letterHeap, borderPts3D, BOARD_BORDER_RADIUS, { seg: 6, closed: true, m: borderMatrix, id: 0 });

    addBoardWord(letterHeap, board.label, board.width, board.way, boardMatrix);

    for (const s of [-1, 1]) {
      const nailM = boardMatrix.clone()
        .multiply(new THREE.Matrix4().makeTranslation(-anchorX, s * NAIL_Y_OFFSET, BOARD_THICKNESS / 2))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      lathe(brassHeap, [[NAIL_RADIUS, 0], [NAIL_RADIUS, 0.0025], [NAIL_RADIUS * 0.68, 0.006], [0, 0.0075]], { seg: 12, m: nailM });
    }

    const pickMesh = new THREE.Mesh(
      new THREE.BoxGeometry(board.width + 0.08, BOARD_HEIGHT + 0.04, BOARD_THICKNESS + 0.08),
    );
    pickMesh.name = `Signpost_Pick_${board.id}`;
    pickMesh.visible = false;
    pickMesh.applyMatrix4(boardMatrix);
    group.add(pickMesh);
    picks.push({
      obj: pickMesh,
      role: 'sign',
      place: board.id,
      href: board.href,
      labelKey: board.labelKey,
      label: board.label,
    });
  });

  addMesh(group, meshOf(woodHeap), createPostMaterial(scans['wood-grain']), 'Signpost_Post');
  addMesh(group, meshOf(pebbleHeap), cutStone(scans.limestone), 'Signpost_Pebbles');
  addMesh(group, meshOf(ropeHeap), createRopeMaterial(), 'Signpost_Rope');
  addMesh(group, meshOf(boardHeap), createBoardMaterial(scans['wood-grain']), 'Signpost_Boards');
  addMesh(group, meshOf(letterHeap), createLetteringMaterial(), 'Signpost_Letters');
  addMesh(group, meshOf(brassHeap), agedBrass([0.82, 0.56, 0.22], 'M_Signpost_Nails', { handled: true }), 'Signpost_Nails');
  addMesh(group, meshOf(duckHeap), createDuckMaterial(), 'Signpost_Duck');

  return { group, picks };
}
