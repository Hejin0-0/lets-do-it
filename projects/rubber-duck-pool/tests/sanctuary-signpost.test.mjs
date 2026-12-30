import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { context } from 'three/tsl';
import { UPPER, upperEdge, poolEdge } from '../src/sanctuary/grounds.js';
import { PLAN } from '../src/sanctuary/garden.js';
import { OBSTACLES } from '../src/sanctuary/ride-camera.js';
import { SLIDE_CURVES, evalCubic } from '../src/sanctuary/circulation.js';
import {
  SIGNPOST_POS, SIGNPOST_YAW,
  SIGNPOST_BOARDS,
  createSignpost,
} from '../src/sanctuary/signpost.js';

function readHeroCameraFromIndex() {
  const src = readFileSync(new URL('../src/sanctuary/index.js', import.meta.url), 'utf8');
  const heroBlock = src.match(/hero:\s*\{\s*pos:\s*b2t\(([^)]+)\),\s*target:\s*b2t\(([^)]+)\),\s*fov:\s*([0-9.]+)/);
  assert.ok(heroBlock, 'expected CAMERA_PRESETS.hero in src/sanctuary/index.js');
  const toVec = (csv) => {
    const [bx, by, bz] = csv.split(',').map((s) => Number(s.trim()));
    return new THREE.Vector3(bx, bz, -by);
  };
  return {
    pos: toVec(heroBlock[1]),
    target: toVec(heroBlock[2]),
    fov: Number(heroBlock[3]),
  };
}

function makeDummyScan() {
  const data = new Uint8Array([128, 128, 128, 255, 132, 126, 124, 255, 124, 130, 128, 255, 129, 129, 127, 255]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return { color: tex, normal: tex };
}

function buildMaterialWGSL(material) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.setAttribute('stuff', new THREE.BufferAttribute(new Float32Array(24 * 4), 4));
  const mesh = new THREE.Mesh(geo, material);
  const scene = new THREE.Scene();
  scene.add(mesh);
  const canvas = {};
  const renderer = {
    backend: {
      isWebGPUBackend: true,
      compatibilityMode: false,
      getMaxAnisotropy: () => 1,
      hasFeature: () => false,
      utils: { getTextureSampleData: () => ({ samples: 1, primarySamples: 1, isMSAA: false }) },
      capabilities: { getUniformBufferLimit: () => 65536 },
    },
    coordinateSystem: THREE.WebGPUCoordinateSystem,
    outputColorSpace: THREE.SRGBColorSpace,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.0,
    shadowMap: { enabled: false, type: THREE.PCFShadowMap },
    lighting: { enabled: true },
    debug: { diagnostics: false, checkShaderErrors: false },
    contextNode: context(),
    library: new THREE.StandardNodeLibrary(),
    nodes: { getCacheKey: () => 0 },
    isWebGPURenderer: true,
    hasFeature: () => false,
    getDrawingBufferSize: (target) => target.set(1280, 720),
    getPixelRatio: () => 1,
    getOutputRenderTarget: () => null,
    getRenderTarget: () => null,
    getCanvasTarget: () => canvas,
    getMRT: () => null,
    getSamples: () => 1,
    getColorBufferType: () => THREE.HalfFloatType,
  };
  const builder = new THREE.WGSLNodeBuilder(mesh, renderer);
  builder.camera = new THREE.PerspectiveCamera();
  builder.scene = scene;
  builder.build();
  return { vertex: builder.vertexShader, fragment: builder.fragmentShader };
}

test('signpost stands on the upper walk, clear of the pool, the wall and what grows and stands there', () => {
  const [sx, sy, sz] = SIGNPOST_POS;
  assert.equal(sy, UPPER);
  assert.ok(upperEdge(sx, sz) < -0.75, `signpost ${upperEdge(sx, sz)} m from the terrace's edge`);
  assert.ok(poolEdge(sx, sz) > 1, `signpost ${poolEdge(sx, sz)} m from the pool`);
  for (const along of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) for (const o of OBSTACLES) {   // the post from the ground up, the boards over head height of a duck
    if (o.kind === 'signpost' || o.bottom > sy + 2.5 || o.top < sy + (along ? 1.1 : 0.1)) continue;
    const gap = Math.hypot(sx + Math.cos(SIGNPOST_YAW) * along - o.x, sz - Math.sin(SIGNPOST_YAW) * along - o.z) - o.radius;
    assert.ok(gap > (along ? 0.05 : 0.2), `signpost ${gap} m from the ${o.kind} at (${o.x}, ${o.z}), ${along} m along`);
  }

  const scans = { 'wood-grain': makeDummyScan(), limestone: makeDummyScan() }, built = createSignpost(scans), corner = new THREE.Vector3();
  built.group.updateMatrixWorld(true);
  for (const { obj, place } of built.picks) {
    const at = obj.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) {
      corner.fromBufferAttribute(at, i).applyMatrix4(obj.matrixWorld);
      assert.ok(corner.y > UPPER + 0.9, `the board ${place} hangs in the way of whoever walks by`);
      for (const curve of SLIDE_CURVES) for (let k = 0; k <= 50; k++) {
        const p = evalCubic(...curve, k / 50);
        assert.ok(Math.hypot(corner.x - p[0], corner.y - p[1], corner.z - p[2]) > 0.7, `the board ${place} reaches into the slide at ${p.map((v) => v.toFixed(2))}`);
      }
    }
  }
});

test('the boards are large enough to read and to press in the first view on a desktop', () => {
  const hero = readHeroCameraFromIndex(), cam = new THREE.PerspectiveCamera(hero.fov, 1440 / 900, 0.08, 900), built = createSignpost({ 'wood-grain': makeDummyScan(), limestone: makeDummyScan() });
  cam.position.copy(hero.pos); cam.lookAt(hero.target); cam.updateMatrixWorld(true); built.group.updateMatrixWorld(true);
  for (const { obj, place } of built.picks) {
    const at = obj.geometry.attributes.position, box = new THREE.Box2(), p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).applyMatrix4(obj.matrixWorld).project(cam); box.expandByPoint(new THREE.Vector2(p.x * 720, p.y * 450)); }
    const size = box.getSize(new THREE.Vector2());
    assert.ok(size.x > 60 && size.y > 14, `${place} is only ${size.x.toFixed(0)} by ${size.y.toFixed(0)} px`);
  }
});

test('every signpost board centre projects inside the hero camera at 1440x900 and 390x844 with clear sightlines', () => {
  const hero = readHeroCameraFromIndex();
  const scans = { 'wood-grain': makeDummyScan(), limestone: makeDummyScan() };
  const built = createSignpost(scans);
  built.group.updateMatrixWorld(true);

  assert.equal(built.picks.length, 3);
  const centers = built.picks.map((pick) => {
    const c = new THREE.Box3().setFromObject(pick.obj).getCenter(new THREE.Vector3());
    return { place: pick.place, center: c };
  });

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const aspect = width / height;
    const cam = new THREE.PerspectiveCamera(hero.fov, aspect, 0.08, 900);
    cam.position.copy(hero.pos);
    cam.lookAt(hero.target);
    cam.zoom = Math.min(1, aspect / 0.72);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    for (const { place, center } of centers) {
      const p = center.clone().project(cam);
      assert.ok(p.x > -0.98 && p.x < 0.98, `${place} x=${p.x.toFixed(3)} out of bounds at ${width}x${height}`);
      assert.ok(p.y > -0.98 && p.y < 0.98, `${place} y=${p.y.toFixed(3)} out of bounds at ${width}x${height}`);
      assert.ok(p.z > 0 && p.z < 1, `${place} depth=${p.z.toFixed(3)} behind/beyond frustum at ${width}x${height}`);
    }
  }

  // No tree crown or lamp stands along the ray between hero camera and board centers
  const ray = new THREE.Ray();
  for (const { place, center } of centers) {
    const dir = center.clone().sub(hero.pos);
    const dist = dir.length();
    ray.set(hero.pos, dir.normalize());
    for (const m of PLAN.maples) {
      const c = new THREE.Vector3(...m.crown);
      const t = ray.direction.dot(c.clone().sub(ray.origin));
      if (t > 0 && t < dist) {
        assert.ok(ray.distanceSqToPoint(c) > (m.size * 1.6) ** 2, `${place} occluded by maple crown at ${m.crown}`);
      }
    }
  }
});

test('signpost merges geometry into minimal draws, compiles valid WGSL, and has no runtime tick', () => {
  const scans = { 'wood-grain': makeDummyScan(), limestone: makeDummyScan() };
  const a = createSignpost(scans);
  const b = createSignpost(scans);

  assert.equal(a.update, undefined, 'signpost must require no per-frame update');
  assert.deepEqual(SIGNPOST_BOARDS.map((x) => x.id), ['pool', 'sanctuary', 'afterhours']);

  const visibleMeshes = [];
  a.group.traverse((o) => {
    if (o.isMesh && o.visible) visibleMeshes.push(o);
  });
  assert.ok(visibleMeshes.length >= 4 && visibleMeshes.length <= 7, `expected 4..7 merged draw meshes, got ${visibleMeshes.length}`);

  const visibleMeshesB = [];
  b.group.traverse((o) => {
    if (o.isMesh && o.visible) visibleMeshesB.push(o);
  });
  assert.equal(visibleMeshes.length, visibleMeshesB.length);

  for (let i = 0; i < visibleMeshes.length; i++) {
    const mA = visibleMeshes[i];
    const mB = visibleMeshesB[i];
    const posA = mA.geometry.attributes.position.array;
    const posB = mB.geometry.attributes.position.array;
    assert.equal(posA.length, posB.length);
    for (let j = 0; j < posA.length; j++) {
      assert.ok(Number.isFinite(posA[j]), `non-finite position in ${mA.name}`);
      assert.equal(posA[j], posB[j], `non-deterministic geometry in ${mA.name}`);
    }
    const { vertex, fragment } = buildMaterialWGSL(mA.material);
    assert.match(vertex, /@vertex/, `${mA.material.name} vertex WGSL`);
    assert.match(fragment, /@fragment/, `${mA.material.name} fragment WGSL`);
  }

  const pickPlaces = a.picks.map((p) => ({ role: p.role, place: p.place, href: p.href, labelKey: p.labelKey }));
  assert.deepEqual(pickPlaces, [
    { role: 'sign', place: 'pool', href: './index.html', labelKey: 'places.pool' },
    { role: 'sign', place: 'sanctuary', href: '#app', labelKey: 'places.sanctuary' },
    { role: 'sign', place: 'afterhours', href: './afterhours.html', labelKey: 'places.afterhours' },
  ]);
});
