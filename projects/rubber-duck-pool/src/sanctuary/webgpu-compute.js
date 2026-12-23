import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  uniform,
  uniformArray,
  storage,
  instanceIndex,
  float,
  int,
  uint,
  vec2,
  vec3,
  vec4,
  sin,
  cos,
  exp,
  fract,
  clamp,
  mix,
  smoothstep,
  length,
  cameraPosition,
  positionLocal,
} from 'three/tsl';

export const POOL_WAVE_BOUNDS = Object.freeze({
  minX: -5.6,
  maxX: 11.4,
  minZ: -6.8,
  maxZ: 3.4,
});

const MAX_IMPULSES = 8;

function createSeededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function createGpuPoolWaveSim(gridSize = 96) {
  const N = Math.max(16, Math.min(128, Math.round(gridSize)));
  const cellCount = N * N;

  const currAttr = new THREE.StorageBufferAttribute(new Float32Array(cellCount), 1);
  const prevAttr = new THREE.StorageBufferAttribute(new Float32Array(cellCount), 1);
  const nextAttr = new THREE.StorageBufferAttribute(new Float32Array(cellCount), 1);

  const currStore = storage(currAttr, 'float', cellCount);
  const prevStore = storage(prevAttr, 'float', cellCount);
  const nextStore = storage(nextAttr, 'float', cellCount);

  const impulseVecs = Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4(-10, -10, 1, 0));
  const uImpulses = uniformArray(impulseVecs);
  const uImpulseCount = uniform(0);
  const uDamping = uniform(0.974);
  const uSpeedSq = uniform(0.21);

  const stepCompute = Fn(() => {
    const idx = int(instanceIndex);
    const nInt = int(N);
    const gx = idx.mod(nInt);
    const gz = idx.div(nInt);

    const isBorder = gx.lessThanEqual(int(0))
      .or(gx.greaterThanEqual(nInt.sub(int(1))))
      .or(gz.lessThanEqual(int(0)))
      .or(gz.greaterThanEqual(nInt.sub(int(1))));

    const nextVal = float(0.0).toVar();

    If(isBorder.not(), () => {
      const c = currStore.element(idx);
      const p = prevStore.element(idx);
      const l = currStore.element(idx.sub(int(1)));
      const r = currStore.element(idx.add(int(1)));
      const d = currStore.element(idx.sub(nInt));
      const u = currStore.element(idx.add(nInt));

      const lap = l.add(r).add(d).add(u).sub(c.mul(4.0));
      const wave = c.mul(2.0).sub(p).add(lap.mul(uSpeedSq)).mul(uDamping).toVar();

      const fx = float(gx);
      const fz = float(gz);
      Loop(MAX_IMPULSES, ({ i }) => {
        If(int(i).lessThan(uImpulseCount), () => {
          const imp = uImpulses.element(i);
          const dx = fx.sub(imp.x);
          const dz = fz.sub(imp.y);
          const r2 = imp.z.mul(imp.z).max(0.5);
          const d2 = dx.mul(dx).add(dz.mul(dz));
          wave.addAssign(exp(d2.negate().div(r2)).mul(imp.w));
        });
      });

      nextVal.assign(clamp(wave, -0.45, 0.45));
    });

    nextStore.element(idx).assign(nextVal);
  })().compute(cellCount);

  const copyCompute = Fn(() => {
    const idx = instanceIndex;
    const c = currStore.element(idx);
    const n = nextStore.element(idx);
    prevStore.element(idx).assign(c);
    currStore.element(idx).assign(n);
  })().compute(cellCount);

  const pending = [];

  function worldToGrid(wx, wz) {
    const u = (wx - POOL_WAVE_BOUNDS.minX) / (POOL_WAVE_BOUNDS.maxX - POOL_WAVE_BOUNDS.minX);
    const v = (wz - POOL_WAVE_BOUNDS.minZ) / (POOL_WAVE_BOUNDS.maxZ - POOL_WAVE_BOUNDS.minZ);
    return {
      u,
      v,
      gx: Math.max(1, Math.min(N - 2, u * (N - 1))),
      gz: Math.max(1, Math.min(N - 2, v * (N - 1))),
      inBounds: u >= 0 && u <= 1 && v >= 0 && v <= 1,
    };
  }

  function queueImpulse(wx, wz, radiusM = 0.6, strength = 0.08) {
    const g = worldToGrid(wx, wz);
    if (!g.inBounds) return false;
    const cellsPerM = N / (POOL_WAVE_BOUNDS.maxX - POOL_WAVE_BOUNDS.minX);
    const radCells = Math.max(1.0, Math.min(6.0, radiusM * cellsPerM));
    if (pending.length < MAX_IMPULSES) {
      pending.push([g.gx, g.gz, radCells, Math.max(-0.25, Math.min(0.25, strength))]);
    } else {
      pending[pending.length - 1] = [g.gx, g.gz, radCells, Math.max(-0.25, Math.min(0.25, strength))];
    }
    return true;
  }

  function commitImpulses() {
    const count = Math.min(MAX_IMPULSES, pending.length);
    for (let i = 0; i < MAX_IMPULSES; i++) {
      if (i < count) {
        const [gx, gz, r, s] = pending[i];
        impulseVecs[i].set(gx, gz, r, s);
      } else {
        impulseVecs[i].set(-10, -10, 1, 0);
      }
    }
    uImpulseCount.value = count;
    pending.length = 0;
  }

  return {
    gridSize: N,
    cellCount,
    bounds: POOL_WAVE_BOUNDS,
    computeNode: stepCompute,
    stepCompute,
    copyCompute,
    readStorage: currStore,
    worldToGrid,
    queueImpulse,
    commitImpulses,
    getQueuedCount: () => pending.length,
    stepOnGpu(renderer) {
      commitImpulses();
      renderer.compute(stepCompute);
      renderer.compute(copyCompute);
    },
  };
}

export function createGpuSanctuaryParticles(scene, count = 1536, seed = 1968) {
  const rng = createSeededRng(seed);
  const posArray = new Float32Array(count * 4);
  const velArray = new Float32Array(count * 4);

  const fireflyEnd = Math.floor(count * 0.24); // the rest are glints over bath salts
  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    if (i < fireflyEnd) {
      posArray[i4]     = -11.0 + rng() * 26.0;
      posArray[i4 + 1] = 0.25 + rng() * 2.6;
      posArray[i4 + 2] = -8.5 + rng() * 21.0;
      posArray[i4 + 3] = 1.0;
      velArray[i4]     = (rng() - 0.5) * 0.28;
      velArray[i4 + 1] = 0.04 + rng() * 0.10;
      velArray[i4 + 2] = (rng() - 0.5) * 0.28;
    } else {
      posArray[i4]     = -4.6 + rng() * 14.8;
      posArray[i4 + 1] = -0.06 + rng() * 2.4;
      posArray[i4 + 2] = -6.0 + rng() * 8.6;
      posArray[i4 + 3] = 2.0;
      velArray[i4]     = (rng() - 0.5) * 0.22;
      velArray[i4 + 1] = 0.20 + rng() * 0.30;
      velArray[i4 + 2] = (rng() - 0.5) * 0.22;
    }
    velArray[i4 + 3] = rng() * Math.PI * 2;
  }

  const posAttr = new THREE.StorageInstancedBufferAttribute(posArray, 4);
  const velAttr = new THREE.StorageInstancedBufferAttribute(velArray, 4);
  const posStore = storage(posAttr, 'vec4', count);
  const velStore = storage(velAttr, 'vec4', count);

  const uDt = uniform(0.016);
  const uTime = uniform(0.0);
  const uNight = uniform(0.5);
  const uMineralStrength = uniform(0.0);
  const uMineralColor = uniform(new THREE.Color(0.85, 0.72, 0.35));

  const computeNode = Fn(() => {
    const idx = uint(instanceIndex);
    const p = posStore.element(idx).toVar();
    const v = velStore.element(idx);
    const isSparkle = p.w.greaterThan(1.5);
    const isFirefly = p.w.greaterThan(0.5).and(isSparkle.not());
    const ph = v.w;

    const driftX = sin(uTime.mul(0.85).add(ph).add(p.y.mul(0.7))).mul(0.24);
    const driftZ = cos(uTime.mul(0.72).add(ph.mul(1.3)).sub(p.x.mul(0.4))).mul(0.24);

    If(isFirefly, () => {
      p.x.addAssign(v.x.add(driftX).mul(uDt));
      p.y.addAssign(sin(uTime.mul(1.4).add(ph)).mul(0.18).mul(uDt));
      p.z.addAssign(v.z.add(driftZ).mul(uDt));
      If(p.x.greaterThan(15.5), () => { p.x.assign(-11.0); });
      If(p.x.lessThan(-11.5), () => { p.x.assign(15.0); });
      If(p.z.greaterThan(13.0), () => { p.z.assign(-8.5); });
      If(p.z.lessThan(-9.0), () => { p.z.assign(12.5); });
      p.y.assign(clamp(p.y, 0.2, 3.0));
    }).ElseIf(isSparkle, () => {
      p.x.addAssign(v.x.add(driftX.mul(0.9)).mul(uDt));
      p.y.addAssign(v.y.mul(float(0.75).add(uMineralStrength.mul(0.65))).mul(uDt));
      p.z.addAssign(v.z.add(driftZ.mul(0.9)).mul(uDt));
      If(p.y.greaterThan(2.5), () => {
        p.y.assign(-0.06);
      });
    });

    posStore.element(idx).assign(p);
  })().compute(count);

  const geo = new THREE.SphereGeometry(0.015, 6, 4);
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const isSparkle = posStore.element(instanceIndex).w.greaterThan(1.5).toFloat();
  const phase = velStore.element(instanceIndex).w;
  // a firefly lights quickly, fades slowly, and stays dark for most of its few seconds
  const beat = fract(uTime.div(phase.mul(0.35).add(3.6)).add(phase)).mul(5);
  const flash = smoothstep(0, 0.35, beat).mul(float(1).sub(smoothstep(0.35, 2.2, beat)));
  const glint = sin(uTime.mul(5.2).add(phase.mul(1.7))).mul(0.45).add(0.55);

  mat.positionNode = positionLocal.mul(mix(flash.mul(0.45).add(0.75), glint.mul(0.88), isSparkle)).add(posStore.element(instanceIndex).xyz);
  mat.colorNode = mix(vec3(1.9, 1.75, 0.42), uMineralColor.mul(1.35).add(vec3(0.18, 0.16, 0.12)), isSparkle);
  mat.opacityNode = Fn(() => {
    const p = posStore.element(instanceIndex);
    const camFade = smoothstep(1.2, 3.0, length(cameraPosition.sub(p.xyz)));
    const band = smoothstep(-0.04, 0.28, p.y).mul(float(1.0).sub(smoothstep(1.3, 2.45, p.y)));
    return mix(smoothstep(0.30, 0.8, uNight).mul(flash), band.mul(glint).mul(uMineralStrength).mul(0.72), isSparkle).mul(camFade);
  })();

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'WebGPU_Compute_Sanctuary_Particles';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.visible = false;
  scene.add(mesh);

  return {
    mesh,
    computeNode,
    posAttr,
    velAttr,
    updateUniforms(dt, time, night, overcast, extra = {}) {
      uDt.value = Math.min(0.05, Math.max(0.001, dt));
      uTime.value = time;
      uNight.value = night;
      if (Number.isFinite(extra.mineralStrength)) uMineralStrength.value = extra.mineralStrength;
      if (Array.isArray(extra.mineralColor) && extra.mineralColor.length >= 3) {
        uMineralColor.value.setRGB(extra.mineralColor[0], extra.mineralColor[1], extra.mineralColor[2], THREE.LinearSRGBColorSpace);
      }
    },
    stepOnGpu(renderer, dt, time, night, overcast, visible = true, extra = {}) {
      mesh.visible = visible;
      if (!visible) return;
      uDt.value = Math.min(0.05, Math.max(0.001, dt));
      uTime.value = time;
      uNight.value = night;
      if (Number.isFinite(extra.mineralStrength)) uMineralStrength.value = extra.mineralStrength;
      if (Array.isArray(extra.mineralColor) && extra.mineralColor.length >= 3) {
        uMineralColor.value.setRGB(extra.mineralColor[0], extra.mineralColor[1], extra.mineralColor[2], THREE.LinearSRGBColorSpace);
      }
      renderer.compute(computeNode);
    },
  };
}
