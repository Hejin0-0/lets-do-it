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

export function createGpuPoolWaveSim(gridSize = 64) {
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
  const uDamping = uniform(0.968);
  const uSpeedSq = uniform(0.22);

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

export function createGpuSanctuaryParticles(scene, count = 1024, seed = 1968) {
  const rng = createSeededRng(seed);
  const posArray = new Float32Array(count * 4);
  const velArray = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    const isFirefly = i < count * 0.45;
    if (isFirefly) {
      posArray[i4]     = -11.0 + rng() * 26.0;
      posArray[i4 + 1] = 0.25 + rng() * 4.4;
      posArray[i4 + 2] = -8.5 + rng() * 21.0;
      posArray[i4 + 3] = 1.0;
    } else {
      posArray[i4]     = -4.8 + rng() * 15.6;
      posArray[i4 + 1] = -0.05 + rng() * 3.6;
      posArray[i4 + 2] = -6.2 + rng() * 9.0;
      posArray[i4 + 3] = 0.0;
    }
    velArray[i4]     = (rng() - 0.5) * 0.28;
    velArray[i4 + 1] = isFirefly ? (0.04 + rng() * 0.10) : (0.14 + rng() * 0.24);
    velArray[i4 + 2] = (rng() - 0.5) * 0.28;
    velArray[i4 + 3] = rng() * Math.PI * 2;
  }

  const posAttr = new THREE.StorageInstancedBufferAttribute(posArray, 4);
  const velAttr = new THREE.StorageInstancedBufferAttribute(velArray, 4);
  const posStore = storage(posAttr, 'vec4', count);
  const velStore = storage(velAttr, 'vec4', count);

  const uDt = uniform(0.016);
  const uTime = uniform(0.0);
  const uNight = uniform(0.5);
  const uOvercast = uniform(0.0);

  const computeNode = Fn(() => {
    const idx = uint(instanceIndex);
    const p = posStore.element(idx).toVar();
    const v = velStore.element(idx);
    const isFirefly = p.w.greaterThan(0.5);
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
      p.y.assign(clamp(p.y, 0.2, 5.0));
    }).Else(() => {
      p.x.addAssign(driftX.mul(0.55).mul(uDt));
      p.y.addAssign(v.y.mul(uDt));
      p.z.addAssign(driftZ.mul(0.55).mul(uDt));
      If(p.y.greaterThan(3.9), () => {
        p.y.assign(-0.04);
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

  mat.positionNode = Fn(() => {
    const p = posStore.element(instanceIndex);
    const v = velStore.element(instanceIndex);
    const isFirefly = p.w.greaterThan(0.5);
    const pulse = float(0.65).add(sin(uTime.mul(2.8).add(v.w)).mul(0.35));
    const scale = mix(float(1.1), float(0.95).mul(pulse), isFirefly.toFloat());
    return positionLocal.mul(scale).add(p.xyz);
  })();

  mat.colorNode = Fn(() => {
    const p = posStore.element(instanceIndex);
    const isFirefly = p.w.toFloat();
    const mistCol = vec3(0.76, 0.94, 0.92);
    const flyCol = vec3(1.0, 0.72, 0.24);
    return mix(mistCol, flyCol, isFirefly);
  })();

  mat.opacityNode = Fn(() => {
    const p = posStore.element(instanceIndex);
    const v = velStore.element(instanceIndex);
    const isFirefly = p.w.toFloat();
    const camFade = smoothstep(2.0, 4.8, length(cameraPosition.sub(p.xyz)));
    const twinkle = float(0.45).add(sin(uTime.mul(3.4).add(v.w)).mul(0.55));
    const flyAlpha = smoothstep(0.24, 0.72, uNight).mul(twinkle).mul(0.68);
    const mistBand = smoothstep(-0.02, 0.60, p.y).mul(float(1.0).sub(smoothstep(2.0, 3.85, p.y)));
    const mistAlpha = mistBand.mul(float(0.08).add(uOvercast.mul(0.05))).mul(float(1.0).sub(uNight.mul(0.35)));
    return mix(mistAlpha, flyAlpha, isFirefly).mul(camFade);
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
    updateUniforms(dt, time, night, overcast) {
      uDt.value = Math.min(0.05, Math.max(0.001, dt));
      uTime.value = time;
      uNight.value = night;
      uOvercast.value = overcast;
    },
    stepOnGpu(renderer, dt, time, night, overcast, visible = true) {
      mesh.visible = visible;
      if (!visible) return;
      uDt.value = Math.min(0.05, Math.max(0.001, dt));
      uTime.value = time;
      uNight.value = night;
      uOvercast.value = overcast;
      renderer.compute(computeNode);
    },
  };
}
