import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDuckHatMesh, getSignatureHatForDesign } from '../src/sanctuary/duck-hats.js';
import {
  stylizeSanctuaryRoot,
  attachCartoonDuckFeatures,
  setDuckStickerHighlight,
  INK_OUTLINE_HEX,
} from '../src/sanctuary/stylized-look.js';

function makeMockDuck(name = 'Duck_Upper_01_classic') {
  const root = new THREE.Group();
  root.name = name;
  root.scale.setScalar(0.38);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 8),
    new THREE.MeshStandardMaterial({ name: 'DuckYellow', color: 0xf2c138 }),
  );
  body.name = `${name}_DuckBody`;
  root.add(body);

  const eyeL = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshStandardMaterial({ name: 'DuckEyeBlack', color: 0x111111 }),
  );
  eyeL.name = `${name}_DuckEye_L`;
  eyeL.position.set(-0.148, 0.764, 0.232);
  root.add(eyeL);

  const eyeR = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshStandardMaterial({ name: 'DuckEyeBlack', color: 0x111111 }),
  );
  eyeR.name = `${name}_DuckEye_R`;
  eyeR.position.set(0.148, 0.764, 0.232);
  root.add(eyeR);

  return root;
}

test('concept-book signature duck accessories build merged single-draw geometries with crooked beret', () => {
  assert.equal(getSignatureHatForDesign('01-classic'), 'towel');
  assert.equal(getSignatureHatForDesign('02-mint'), 'fern');
  assert.equal(getSignatureHatForDesign('03-cherry'), 'beret');
  assert.equal(getSignatureHatForDesign('04-daisy'), 'ribbon');
  assert.equal(getSignatureHatForDesign('17-bookbinder'), 'archivist');

  for (const id of ['towel', 'fern', 'beret', 'ribbon', 'archivist']) {
    const mesh = createDuckHatMesh(id);
    assert.ok(mesh && mesh.isMesh, `expected merged mesh for ${id}`);
    assert.ok(mesh.geometry.attributes.position.count > 24, `${id} should have geometry vertices`);
    assert.ok(mesh.geometry.attributes.color, `${id} should carry vertex colors`);
  }
  const beret = createDuckHatMesh('beret');
  assert.ok(Math.abs(beret.userData.baseTiltRad + (11 * Math.PI) / 180) < 1e-4);
});

test('stylizeSanctuaryRoot applies watercolor gouache toon shader while protecting book pages and glass', () => {
  const root = new THREE.Group();
  const wood = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'M_Hinoki_PBR', color: 0x8b5a2b }),
  );
  wood.name = 'L03_Onsen_Hinoki_Carpentry';
  const page = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ name: 'M_Book_Dynamic_Left', color: 0xffffff }),
  );
  page.name = 'Book_Page_Left';
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'M_Rain_Glass', transparent: true, opacity: 0.3 }),
  );
  glass.name = 'L02_Conservatory_Glass_Vault';
  root.add(wood, page, glass);

  const summary = stylizeSanctuaryRoot(root);
  assert.equal(INK_OUTLINE_HEX, 0x38261b);
  assert.equal(wood.material.userData.gouacheStylized, true);
  assert.equal(Boolean(page.material.userData.gouacheStylized), false);
  assert.equal(Boolean(glass.material.userData.gouacheStylized), false);
  assert.ok(summary.stylizedCount >= 1);
});

test('attachCartoonDuckFeatures adds eyes, cheeks, ink & white sticker outlines, and classic mole only on 01-classic', () => {
  const classic = makeMockDuck('Duck_Upper_01_classic');
  const mint = makeMockDuck('Duck_Upper_02_mint');

  const rigClassic = attachCartoonDuckFeatures(classic, '01-classic');
  const rigMint = attachCartoonDuckFeatures(mint, '02-mint');

  assert.ok(rigClassic.eyeL && rigClassic.eyeR);
  assert.ok(rigClassic.inkOutline && rigClassic.inkOutline.visible === true);
  assert.ok(rigClassic.stickerOutline && rigClassic.stickerOutline.visible === false);
  assert.ok(classic.getObjectByName('DuckBeautyMark'), '01-classic must carry its intentional left-cheek mole');
  assert.equal(mint.getObjectByName('DuckBeautyMark'), undefined, 'non-classic ducks should not copy classic mole');

  setDuckStickerHighlight(rigClassic, true);
  assert.equal(rigClassic.stickerOutline.visible, true);
  assert.equal(rigClassic.inkOutline.visible, false);
  setDuckStickerHighlight(rigClassic, false);
  assert.equal(rigClassic.stickerOutline.visible, false);
  assert.equal(rigClassic.inkOutline.visible, true);
});

test('duck outlines weld UV-seam normals without flipping extruded triangles and swap ink for white sticker highlight', () => {
  const geo = new THREE.SphereGeometry(0.45, 14, 10).toNonIndexed();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  // Introduce UV-seam normal split and concave crease normals like the decimated DuckBody mesh
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (Math.abs(y) < 0.14) {
      const s = y >= 0 ? 1 : -1;
      nrm.setXYZ(i, x * 0.2, -s * 0.96, z * 0.2);
    }
  }
  nrm.needsUpdate = true;

  const root = new THREE.Group();
  root.name = 'Duck_GrottoIntake_00_classic';
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'DuckYellow', color: 0xf2c138 }));
  body.name = 'DuckBody_CleanWeb.001';
  root.add(body);

  const rig = attachCartoonDuckFeatures(root, '01-classic');
  const oGeo = rig.stickerOutline.geometry;
  const oPos = oGeo.attributes.position;
  const oNrm = oGeo.attributes.normal;

  const buckets = new Map();
  for (let i = 0; i < oPos.count; i++) {
    const key = `${Math.round(oPos.getX(i) * 1e3)},${Math.round(oPos.getY(i) * 1e3)},${Math.round(oPos.getZ(i) * 1e3)}`;
    const v = [oNrm.getX(i), oNrm.getY(i), oNrm.getZ(i)];
    if (!buckets.has(key)) buckets.set(key, [v]);
    else buckets.get(key).push(v);
  }
  let maxSeamAngleDeg = 0;
  for (const arr of buckets.values()) {
    for (let a = 0; a < arr.length; a++) {
      for (let b = a + 1; b < arr.length; b++) {
        const d = Math.max(-1, Math.min(1, arr[a][0] * arr[b][0] + arr[a][1] * arr[b][1] + arr[a][2] * arr[b][2]));
        const deg = (Math.acos(d) * 180) / Math.PI;
        if (deg > maxSeamAngleDeg) maxSeamAngleDeg = deg;
      }
    }
  }
  assert.ok(maxSeamAngleDeg < 1.0, `coincident seam vertices should share welded outline normals, got ${maxSeamAngleDeg.toFixed(1)} deg`);

  const idx = oGeo.index;
  const triCount = idx ? idx.count / 3 : oPos.count / 3;
  let flipped = 0;
  const t = 0.048;
  for (let f = 0; f < triCount; f++) {
    const i0 = idx ? idx.getX(f * 3) : f * 3;
    const i1 = idx ? idx.getX(f * 3 + 1) : f * 3 + 1;
    const i2 = idx ? idx.getX(f * 3 + 2) : f * 3 + 2;
    const p0 = [oPos.getX(i0), oPos.getY(i0), oPos.getZ(i0)];
    const p1 = [oPos.getX(i1), oPos.getY(i1), oPos.getZ(i1)];
    const p2 = [oPos.getX(i2), oPos.getY(i2), oPos.getZ(i2)];
    const e0 = [p0[0] + oNrm.getX(i0) * t, p0[1] + oNrm.getY(i0) * t, p0[2] + oNrm.getZ(i0) * t];
    const e1 = [p1[0] + oNrm.getX(i1) * t, p1[1] + oNrm.getY(i1) * t, p1[2] + oNrm.getZ(i1) * t];
    const e2 = [p2[0] + oNrm.getX(i2) * t, p2[1] + oNrm.getY(i2) * t, p2[2] + oNrm.getZ(i2) * t];
    const fnx = (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]);
    const fny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    const fnz = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const gnx = (e1[1] - e0[1]) * (e2[2] - e0[2]) - (e1[2] - e0[2]) * (e2[1] - e0[1]);
    const gny = (e1[2] - e0[2]) * (e2[0] - e0[0]) - (e1[0] - e0[0]) * (e2[2] - e0[2]);
    const gnz = (e1[0] - e0[0]) * (e2[1] - e0[1]) - (e1[1] - e0[1]) * (e2[0] - e0[0]);
    if (fnx * gnx + fny * gny + fnz * gnz < 0) flipped += 1;
  }
  assert.equal(flipped, 0, `extruded outline should flip 0 triangles, got ${flipped}`);
});

test('duck outline normals stay unit-length when opposing faces cancel during spatial smoothing', () => {
  // Symmetric opposing triangles around (0,0,0): both face-normal sum and spatial average cancel to (0,0,0)
  const positions = new Float32Array([
    -0.5, -0.5, 0.0,   0.5, -0.5, 0.0,   0.5,  0.5, 0.0,
    -0.5, -0.5, 0.0,   0.5,  0.5, 0.0,  -0.5,  0.5, 0.0,
    -0.5, -0.5, 0.0,   0.5,  0.5, 0.0,   0.5, -0.5, 0.0,
    -0.5, -0.5, 0.0,  -0.5,  0.5, 0.0,   0.5,  0.5, 0.0,
     0.0,  0.0, 0.0,   0.01, 0.0, 0.0,   0.0,  0.01, 0.0,
     0.0,  0.0, 0.0,   0.0,  0.01, 0.0,  0.01, 0.0, 0.0,
     0.0,  0.0, 0.0,  -0.01, 0.0, 0.0,   0.0, -0.01, 0.0,
     0.0,  0.0, 0.0,   0.0, -0.01, 0.0, -0.01, 0.0, 0.0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();

  const root = new THREE.Group();
  root.name = 'Duck_ThinPlate';
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'DuckYellow', color: 0xf2c138 }));
  body.name = 'DuckBody_ThinPlate';
  root.add(body);

  const rig = attachCartoonDuckFeatures(root, '02-mint');
  const oNrm = rig.inkOutline.geometry.attributes.normal;
  for (let i = 0; i < oNrm.count; i++) {
    const len = Math.hypot(oNrm.getX(i), oNrm.getY(i), oNrm.getZ(i));
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `vertex ${i} outline normal must be unit-length, got ${len}`);
  }
});

test('duck outline excludes inward-facing crease triangles and preserves smooth normals across nearby seam vertices', () => {
  const base = new THREE.SphereGeometry(0.45, 24, 16).toNonIndexed();
  const basePos = base.attributes.position.array;
  // Append an inward-facing wing-crease triangle at x=+0.44 whose normal points -X (inward, like DuckBody f=132)
  const crease = new Float32Array([
    0.44, 0.05,  0.12,
    0.42, 0.14,  0.00,
    0.44, 0.05, -0.12,
  ]);
  const combined = new Float32Array(basePos.length + crease.length);
  combined.set(basePos, 0);
  combined.set(crease, basePos.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(combined, 3));
  geo.computeVertexNormals();

  const root = new THREE.Group();
  root.name = 'Duck_CreaseTest';
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: 'DuckYellow', color: 0xf2c138 }));
  body.name = 'DuckBody_CreaseTest';
  root.add(body);

  const rig = attachCartoonDuckFeatures(root, '01-classic');
  const oGeo = rig.stickerOutline.geometry;
  const oPos = oGeo.attributes.position;
  const oNrm = oGeo.attributes.normal;
  const idx = oGeo.index;
  const triCount = idx ? idx.count / 3 : oPos.count / 3;

  // Verify no kept triangle faces inward toward the center or opposes its smoothed outline normal
  let inwardKept = 0;
  for (let f = 0; f < triCount; f++) {
    const i0 = idx ? idx.getX(f * 3) : f * 3;
    const i1 = idx ? idx.getX(f * 3 + 1) : f * 3 + 1;
    const i2 = idx ? idx.getX(f * 3 + 2) : f * 3 + 2;
    const ax = oPos.getX(i1) - oPos.getX(i0), ay = oPos.getY(i1) - oPos.getY(i0), az = oPos.getZ(i1) - oPos.getZ(i0);
    const bx = oPos.getX(i2) - oPos.getX(i0), by = oPos.getY(i2) - oPos.getY(i0), bz = oPos.getZ(i2) - oPos.getZ(i0);
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    const mx = (oPos.getX(i0) + oPos.getX(i1) + oPos.getX(i2)) / 3;
    const my = (oPos.getY(i0) + oPos.getY(i1) + oPos.getY(i2)) / 3;
    const mz = (oPos.getZ(i0) + oPos.getZ(i1) + oPos.getZ(i2)) / 3;
    const ml = Math.hypot(mx, my, mz) || 1;
    const sx = oNrm.getX(i0) + oNrm.getX(i1) + oNrm.getX(i2);
    const sy = oNrm.getY(i0) + oNrm.getY(i1) + oNrm.getY(i2);
    const sz = oNrm.getZ(i0) + oNrm.getZ(i1) + oNrm.getZ(i2);
    const sl = Math.hypot(sx, sy, sz) || 1;
    if ((nx * sx + ny * sy + nz * sz) / (nl * sl) <= 0.1 || (nx * mx + ny * my + nz * mz) / (nl * ml) < -0.2) {
      inwardKept += 1;
    }
  }
  assert.equal(inwardKept, 0, `outline geometry must exclude inward-facing crease triangles, got ${inwardKept}`);
});
