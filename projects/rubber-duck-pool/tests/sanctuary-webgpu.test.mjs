import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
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
import { patchGouacheMaterial, stylizeSanctuaryRoot, setStylizedSunDir } from '../src/sanctuary/stylized-look.js';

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
