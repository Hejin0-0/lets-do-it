import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { context } from 'three/tsl';
import {
  createEnvSkyNodeMaterial,
  createSanctuaryWaterNodeMaterial,
  createProceduralFireNodeMaterial,
  createSkyDomeNodeMaterial,
  createCoastalOceanNodeMaterial,
} from '../src/sanctuary/tsl-shaders.js';
import {
  createGpuPoolWaveSim,
  createGpuSanctuaryParticles,
  POOL_WAVE_BOUNDS,
} from '../src/sanctuary/webgpu-compute.js';
import { patchGouacheMaterial, stylizeSanctuaryRoot, setStylizedSunDir, attachCartoonDuckFeatures } from '../src/sanctuary/stylized-look.js';
import { createDramaVfx } from '../src/sanctuary/drama-vfx.js';
import { createSanctuarySpectacleVfx } from '../src/sanctuary/spectacle-vfx.js';
import { readFileSync } from 'node:fs';

function createNodeShaderBuilderRenderer() {
  return {
    backend: {
      isWebGPUBackend: true,
      compatibilityMode: false,
      getMaxAnisotropy: () => 1,
      hasFeature: () => false,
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
    getMRT: () => null,
    getSamples: () => 1,
    getColorBufferType: () => THREE.HalfFloatType,
  };
}

function buildMaterialWGSL(material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  const scene = new THREE.Scene();
  scene.add(mesh);
  const builder = new THREE.WGSLNodeBuilder(mesh, createNodeShaderBuilderRenderer());
  builder.camera = new THREE.PerspectiveCamera();
  builder.scene = scene;
  builder.build();
  return { vertex: builder.vertexShader, fragment: builder.fragmentShader };
}

function findShadowedLoopVars(wgsl) {
  const shadowed = [];
  const activeLoops = [];
  let depth = 0;
  const lines = String(wgsl || '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/\bfor\s*\(\s*var\s+([A-Za-z_]\w*)\b/);
    if (match) {
      const name = match[1];
      if (activeLoops.some((loop) => loop.name === name)) {
        shadowed.push({ line: i + 1, name, code: line.trim() });
      }
      activeLoops.push({ name, depth });
    }
    for (let c = 0; c < line.length; c++) {
      if (line[c] === '{') depth += 1;
      else if (line[c] === '}') {
        depth -= 1;
        while (activeLoops.length && activeLoops[activeLoops.length - 1].depth >= depth) {
          activeLoops.pop();
        }
      }
    }
  }
  return shadowed;
}

test('all sanctuary TSL materials compile as NodeMaterials with expected uniform handles', () => {
  const envMat = createEnvSkyNodeMaterial({
    zenith: [0.05, 0.1, 0.2],
    horizon: [0.24, 0.25, 0.38],
    ground: [0.06, 0.06, 0.08],
    warmGain: 1.0,
    poolGain: 0.5,
  });
  assert.equal(envMat.isNodeMaterial, true);
  assert.equal(envMat.side, THREE.BackSide);

  const water = createSanctuaryWaterNodeMaterial({
    moonDir: new THREE.Vector3(0.4, 0.7, -0.5).normalize(),
    skyColor: new THREE.Color(0x163864),
    horizonColor: new THREE.Color(0x224c72),
    maxWakes: 12,
  });
  assert.equal(water.material.isNodeMaterial, true);
  assert.equal(water.uniforms.uWakes.value.length, 12);
  assert.ok(water.uniforms.uMineralColor);
  assert.ok(water.uniforms.uMineralStrength);
  assert.equal(water.material.transparent, true);

  const fire = createProceduralFireNodeMaterial();
  assert.equal(fire.material.isNodeMaterial, true);
  assert.equal(fire.material.blending, THREE.AdditiveBlending);
  assert.equal(fire.material.side, THREE.BackSide);

  const sky = createSkyDomeNodeMaterial();
  const ocean = createCoastalOceanNodeMaterial();
  assert.equal(sky.material.isNodeMaterial, true);
  assert.equal(ocean.material.isNodeMaterial, true);
});

test('all sanctuary TSL materials build valid WGSL shaders without nested loop variable shadowing', () => {
  const waveSim = createGpuPoolWaveSim(64);
  const gouache = patchGouacheMaterial(
    new THREE.MeshStandardMaterial({ name: 'M_Stone_Test', color: 0x777777, roughness: 0.4 }),
    { strength: 0.8, rim: 0.4, moss: 0.85, warmShadow: false }
  );

  const duckRoot = new THREE.Group();
  duckRoot.name = 'Duck_WGSL_Test';
  const duckBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 6),
    new THREE.MeshStandardMaterial({ name: 'DuckYellow', color: 0xf2c138 })
  );
  duckBody.name = 'DuckBody_Test';
  duckRoot.add(duckBody);
  const duckRig = attachCartoonDuckFeatures(duckRoot, '01-classic');

  const materials = [
    ['envSky', createEnvSkyNodeMaterial({
      zenith: [0.05, 0.1, 0.2],
      horizon: [0.24, 0.25, 0.38],
      ground: [0.06, 0.06, 0.08],
      warmGain: 1.0,
      poolGain: 0.5,
    })],
    ['water', createSanctuaryWaterNodeMaterial({
      moonDir: new THREE.Vector3(0.4, 0.7, -0.5).normalize(),
      skyColor: new THREE.Color(0x163864),
      horizonColor: new THREE.Color(0x224c72),
      maxWakes: 12,
      waveSim,
    }).material],
    ['waterNoWave', createSanctuaryWaterNodeMaterial().material],
    ['fire', createProceduralFireNodeMaterial().material],
    ['skyDome', createSkyDomeNodeMaterial().material],
    ['coastalOcean', createCoastalOceanNodeMaterial().material],
    ['gouache', gouache],
    ['duckInkOutline', duckRig.inkOutline.material],
    ['duckStickerOutline', duckRig.stickerOutline.material],
  ];

  for (const [name, mat] of materials) {
    const { vertex, fragment } = buildMaterialWGSL(mat);
    assert.ok(typeof vertex === 'string' && vertex.includes('@vertex'), `${name} should emit a WGSL vertex shader`);
    assert.ok(typeof fragment === 'string' && fragment.includes('@fragment'), `${name} should emit a WGSL fragment shader`);

    const vertShadowed = findShadowedLoopVars(vertex);
    const fragShadowed = findShadowedLoopVars(fragment);
    assert.deepEqual(vertShadowed, [], `${name} vertex shader shadows nested loop variable(s)`);
    assert.deepEqual(fragShadowed, [], `${name} fragment shader shadows nested loop variable(s)`);
  }
});

test('pool water WGSL bilinearly interpolates GPU wave height and continuous gradient instead of nearest-neighbor cells', () => {
  const waveSim = createGpuPoolWaveSim(96);
  const { material } = createSanctuaryWaterNodeMaterial({ waveSim });
  const { vertex, fragment } = buildMaterialWGSL(material);
  const vertWaveReads = (vertex.match(/\.value\[/g) || []).length;
  const fragWaveReads = (fragment.match(/\.value\[/g) || []).length;
  assert.ok(vertWaveReads >= 4, `water vertex shader should read 4 bilinear wave neighbors, got ${vertWaveReads}`);
  assert.ok(vertex.includes('mix('), 'water vertex shader should bilinearly mix wave samples');
  assert.ok(fragWaveReads >= 12, `water fragment shader should read smooth wave height + continuous central-diff gradient (>=12 reads), got ${fragWaveReads}`);
});

test('procedural fire WGSL emits modular noise functions instead of an inlined monolithic shader', () => {
  const { material } = createProceduralFireNodeMaterial();
  const { fragment } = buildMaterialWGSL(material);
  assert.ok(/fn\s+gn3\s*\(/.test(fragment), 'fire WGSL should emit a shared gn3 helper function');
  assert.ok(fragment.length < 22000, `fire WGSL fragment shader should stay compact (<22 KB), got ${fragment.length} bytes`);
});

test('pool water WGSL emits modular caustic and noise helpers instead of an inlined monolithic shader', () => {
  const waveSim = createGpuPoolWaveSim(96);
  const { material } = createSanctuaryWaterNodeMaterial({ waveSim });
  const { fragment } = buildMaterialWGSL(material);
  assert.ok(/fn\s+voronoiRidge\s*\(/.test(fragment), 'water WGSL should emit a shared voronoiRidge helper function');
  assert.ok(fragment.length < 24000, `water WGSL fragment shader should stay compact (<24 KB), got ${fragment.length} bytes`);
});

test('WebGPU compute pool wave simulator maps world coords deterministically and builds compute kernels', () => {
  const defaultSim = createGpuPoolWaveSim();
  assert.equal(defaultSim.gridSize, 96);
  assert.equal(defaultSim.cellCount, 9216);

  const sim = createGpuPoolWaveSim(64);
  assert.equal(sim.gridSize, 64);
  assert.equal(sim.cellCount, 4096);
  assert.equal(sim.computeNode.isComputeNode, true);
  assert.equal(sim.readStorage.isStorageBufferNode, true);

  const cCenter = sim.worldToGrid(
    (POOL_WAVE_BOUNDS.minX + POOL_WAVE_BOUNDS.maxX) * 0.5,
    (POOL_WAVE_BOUNDS.minZ + POOL_WAVE_BOUNDS.maxZ) * 0.5
  );
  assert.ok(cCenter.gx >= 30 && cCenter.gx <= 33);
  assert.ok(cCenter.gz >= 30 && cCenter.gz <= 33);

  sim.queueImpulse(2.0, -1.5, 0.8, 1.2);
  sim.queueImpulse(4.0, -2.0, 0.5, 0.9);
  assert.equal(sim.getQueuedCount(), 2);
  sim.commitImpulses(0.016);
  assert.equal(sim.getQueuedCount(), 0);
});

test('WebGPU compute atmospheric particles initialize deterministically and create a single instanced mesh', () => {
  const sceneA = new THREE.Scene();
  const sceneB = new THREE.Scene();
  const pA = createGpuSanctuaryParticles(sceneA, 256, 1968);
  const pB = createGpuSanctuaryParticles(sceneB, 256, 1968);

  assert.equal(pA.mesh.isInstancedMesh, true);
  assert.equal(pA.mesh.count, 256);
  assert.equal(pA.computeNode.isComputeNode, true);
  assert.deepEqual(Array.from(pA.posAttr.array.slice(0, 12)), Array.from(pB.posAttr.array.slice(0, 12)));
  pA.updateUniforms(0.016, 1.0, 0.5, 0.2, { tempSteam: 1.28, mineralColor: [0.9, 0.4, 0.6], mineralStrength: 0.9 });
  setStylizedSunDir(0.5, 0.7, -0.4, 0.3);
});

test('patchGouacheMaterial returns a MeshStandardNodeMaterial preserving albedo/roughness and World-Normal-Y moss', () => {
  const src = new THREE.MeshStandardMaterial({
    name: 'M_Stone_Basalt',
    color: 0x777777,
    roughness: 0.4,
    metalness: 0.2,
  });
  const nodeMat = patchGouacheMaterial(src, { strength: 0.8, rim: 0.4, moss: 0.85, warmShadow: false });
  assert.equal(nodeMat.isNodeMaterial, true);
  assert.equal(nodeMat.userData.gouacheStylized, true);
  assert.ok(nodeMat.roughness >= 0.86);
  assert.ok(nodeMat.colorNode);
  assert.ok(nodeMat.emissiveNode);

  const root = new THREE.Group();
  const stone = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), src);
  stone.name = 'L01_Pool_Wall_Stone';
  root.add(stone);
  stylizeSanctuaryRoot(root);
  assert.equal(stone.material.isNodeMaterial, true);
  assert.equal(stone.material.userData.gouacheStylized, true);
});

test('per-instance colored InstancedMeshes allocate instanceColor before first WebGPU pipeline compile', () => {
  const scene = new THREE.Scene();
  createDramaVfx(scene);
  createSanctuarySpectacleVfx(scene, 1968);

  const names = [
    'DramaMotes',
    'NocturnalDuckHalos',
    'WeatherParticles',
    'VFX_Mineral_Surface_Props',
  ];
  for (const name of names) {
    const mesh = scene.getObjectByName(name);
    assert.ok(mesh && mesh.isInstancedMesh, `expected InstancedMesh ${name}`);
    assert.ok(mesh.instanceColor, `${name} must allocate instanceColor at construction before first WebGPU render`);

    const buildScene = new THREE.Scene();
    const probeMesh = new THREE.InstancedMesh(mesh.geometry, mesh.material, mesh.count);
    probeMesh.instanceColor = mesh.instanceColor;
    buildScene.add(probeMesh);
    const builder = new THREE.WGSLNodeBuilder(probeMesh, createNodeShaderBuilderRenderer());
    builder.camera = new THREE.PerspectiveCamera();
    builder.scene = buildScene;
    builder.build();
    assert.match(
      builder.vertexShader,
      /instanceColor|nodeBuffer\d+.*vec3/i,
      `${name} WebGPU vertex shader must include instance color buffer on initial build`
    );
  }

  const indexSrc = readFileSync(new URL('../src/sanctuary/index.js', import.meta.url), 'utf8');
  assert.match(
    indexSrc,
    /const sparkMesh = new THREE\.InstancedMesh\([^)]+\);\s*sparkMesh\.setColorAt\(/,
    'sparkMesh must initialize instanceColor immediately after construction'
  );
});
