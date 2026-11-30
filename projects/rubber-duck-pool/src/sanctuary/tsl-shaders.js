import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  Break,
  Discard,
  uniform,
  uniformArray,
  float,
  int,
  vec2,
  vec3,
  vec4,
  positionLocal,
  positionWorld,
  cameraPosition,
  viewportCoordinate,
  sin,
  cos,
  abs,
  pow,
  exp,
  sqrt,
  floor,
  fract,
  clamp,
  mix,
  smoothstep,
  step,
  min,
  max,
  dot,
  length,
  normalize,
  reflect,
} from 'three/tsl';

const hash21 = Fn(([p]) => {
  const q = fract(p.mul(vec2(123.34, 456.21)));
  const r = q.add(dot(q, q.add(45.32)));
  return fract(r.x.mul(r.y));
}).setLayout({
  name: 'hash21',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec2' }],
});

const hash22 = Fn(([p]) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973)));
  const s = p3.add(dot(p3, vec3(p3.y, p3.z, p3.x).add(33.33)));
  return fract(vec2(s.x.add(s.y), s.x.add(s.z)).mul(vec2(s.z, s.y)));
}).setLayout({
  name: 'hash22',
  type: 'vec2',
  inputs: [{ name: 'p', type: 'vec2' }],
});

const hash31 = Fn(([p]) => {
  const p3 = fract(p.mul(0.1031));
  const s = p3.add(dot(p3, vec3(p3.y, p3.z, p3.x).add(33.33)));
  return fract(s.x.add(s.y).mul(s.z));
}).setLayout({
  name: 'hash31',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

const hash33 = Fn(([p]) => {
  const p3 = fract(p.mul(vec3(0.1031, 0.1030, 0.0973)));
  const s = p3.add(dot(p3, vec3(p3.y, p3.x, p3.z).add(33.33)));
  return fract(vec3(s.x.add(s.y), s.y.add(s.x), s.x.add(s.x)).mul(vec3(s.z, s.y, s.x)));
}).setLayout({
  name: 'hash33',
  type: 'vec3',
  inputs: [{ name: 'p', type: 'vec3' }],
});

const vnoise2 = Fn(([p]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  const a = hash21(i);
  const b = hash21(i.add(vec2(1.0, 0.0)));
  const c = hash21(i.add(vec2(0.0, 1.0)));
  const d = hash21(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}).setLayout({
  name: 'vnoise2',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec2' }],
});

const gn3 = Fn(([p]) => {
  const i = floor(p);
  const f = p.sub(i);
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6.0).sub(15.0)).add(10.0));

  const n000 = dot(hash33(i.add(vec3(0, 0, 0))).mul(2.0).sub(1.0), f.sub(vec3(0, 0, 0)));
  const n100 = dot(hash33(i.add(vec3(1, 0, 0))).mul(2.0).sub(1.0), f.sub(vec3(1, 0, 0)));
  const n010 = dot(hash33(i.add(vec3(0, 1, 0))).mul(2.0).sub(1.0), f.sub(vec3(0, 1, 0)));
  const n110 = dot(hash33(i.add(vec3(1, 1, 0))).mul(2.0).sub(1.0), f.sub(vec3(1, 1, 0)));
  const n001 = dot(hash33(i.add(vec3(0, 0, 1))).mul(2.0).sub(1.0), f.sub(vec3(0, 0, 1)));
  const n101 = dot(hash33(i.add(vec3(1, 0, 1))).mul(2.0).sub(1.0), f.sub(vec3(1, 0, 1)));
  const n011 = dot(hash33(i.add(vec3(0, 1, 1))).mul(2.0).sub(1.0), f.sub(vec3(0, 1, 1)));
  const n111 = dot(hash33(i.add(vec3(1, 1, 1))).mul(2.0).sub(1.0), f.sub(vec3(1, 1, 1)));

  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  ).mul(1.48);
}).setLayout({
  name: 'gn3',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

export function createEnvSkyNodeMaterial(spec) {
  const uZenith = uniform(new THREE.Color(...spec.zenith));
  const uHorizon = uniform(new THREE.Color(...spec.horizon));
  const uGround = uniform(new THREE.Color(...spec.ground));
  const uWarmGain = uniform(spec.warmGain);
  const uPoolGain = uniform(spec.poolGain);

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_Env_Sky_TSL',
    side: THREE.BackSide,
  });

  mat.colorNode = Fn(() => {
    const dir = normalize(positionLocal);
    const y = clamp(dir.y, -1.0, 1.0);
    const skyUp = mix(uHorizon, uZenith, pow(max(y, 0.0), 0.55));
    const skyDn = mix(uHorizon.mul(0.48), uGround, pow(max(y.negate(), 0.0), 0.5));
    const col = mix(skyDn, skyUp, step(0.0, y)).toVar();

    const p1 = normalize(vec3(0.35, 0.28, -0.35));
    const p2 = normalize(vec3(-0.60, 0.18, -0.25));
    const p3 = normalize(vec3(0.12, -0.35, -0.10));
    const d1 = length(dir.sub(p1));
    const d2 = length(dir.sub(p2));
    const d3 = length(dir.sub(p3));
    const warmPatch = exp(d1.mul(d1).mul(-9.0));
    const warmPatch2 = exp(d2.mul(d2).mul(-11.0));
    const poolGlow = exp(d3.mul(d3).mul(-7.0));

    col.addAssign(vec3(1.15, 0.72, 0.30).mul(warmPatch.mul(0.85).add(warmPatch2.mul(0.55))).mul(uWarmGain));
    col.addAssign(vec3(0.08, 0.68, 0.60).mul(poolGlow).mul(uPoolGain));
    return col;
  })();

  return mat;
}

const voronoiRidge = Fn(([x, t]) => {
  const n = floor(x);
  const f = fract(x);
  const f1 = float(8.0).toVar();
  const f2 = float(8.0).toVar();
  Loop({ start: -1, end: 2, name: 'j' }, ({ j }) => {
    Loop({ start: -1, end: 2, name: 'i' }, ({ i }) => {
      const g = vec2(float(i), float(j));
      const o0 = hash22(n.add(g));
      const o = float(0.5).add(sin(t.mul(0.85).add(o0.mul(6.2831))).mul(0.44));
      const r = g.add(o).sub(f);
      const d = dot(r, r);
      If(d.lessThan(f1), () => {
        f2.assign(f1);
        f1.assign(d);
      }).ElseIf(d.lessThan(f2), () => {
        f2.assign(d);
      });
    });
  });
  const edge = sqrt(f2).sub(sqrt(f1));
  return float(1.0).sub(smoothstep(0.0, 0.24, edge));
}).setLayout({
  name: 'voronoiRidge',
  type: 'float',
  inputs: [
    { name: 'x', type: 'vec2' },
    { name: 't', type: 'float' },
  ],
});

const causticFilament = Fn(([p, t]) => {
  const warp = vec2(
    sin(p.y.mul(1.4).add(t.mul(0.72))),
    cos(p.x.mul(1.3).sub(t.mul(0.64)))
  ).mul(0.14);
  const c1 = voronoiRidge(p.mul(1.35).add(warp).add(vec2(t.mul(0.14), t.mul(-0.09))), t);
  const c2 = voronoiRidge(p.mul(2.15).sub(warp.mul(0.8)).add(vec2(t.mul(-0.11), t.mul(0.16))).add(3.7), t.mul(1.15));
  return clamp(c1.mul(0.65).add(c2.mul(0.55)).add(c1.mul(c2).mul(0.45)), 0.0, 1.35);
}).setLayout({
  name: 'causticFilament',
  type: 'float',
  inputs: [
    { name: 'p', type: 'vec2' },
    { name: 't', type: 'float' },
  ],
});

const capillaryHeight = Fn(([p, t]) => {
  const h = float(0.0).toVar();
  h.addAssign(sin(p.x.mul(2.8).add(p.y.mul(1.7)).add(t.mul(1.8))).mul(0.22));
  h.addAssign(sin(p.x.mul(4.9).sub(p.y.mul(3.6)).sub(t.mul(2.35))).mul(0.14));
  h.addAssign(sin(p.x.mul(8.4).add(p.y.mul(6.8)).add(t.mul(3.1))).mul(0.07));
  h.addAssign(vnoise2(p.mul(3.2).add(vec2(t.mul(0.42), t.mul(-0.31)))).sub(0.5).mul(0.24));
  h.addAssign(vnoise2(p.mul(6.8).sub(vec2(t.mul(0.55), t.mul(0.46)))).sub(0.5).mul(0.12));
  return h;
}).setLayout({
  name: 'capillaryHeight',
  type: 'float',
  inputs: [
    { name: 'p', type: 'vec2' },
    { name: 't', type: 'float' },
  ],
});

const rainRipples = Fn(([p, t, rainAmt]) => {
  const out = float(0.0).toVar();
  If(rainAmt.greaterThan(0.02), () => {
    const cell = floor(p.mul(1.65));
    const f = fract(p.mul(1.65)).sub(0.5);
    const h = hash21(cell);
    const phase = fract(t.mul(0.92).add(h.mul(11.3)));
    const center = hash22(cell.add(19.1)).sub(0.5).mul(0.52);
    const d = length(f.sub(center));
    const radius = phase.mul(0.44);
    const ring = sin(d.sub(radius).mul(44.0)).mul(exp(abs(d.sub(radius)).mul(-26.0)));
    const env = float(1.0).sub(phase).mul(smoothstep(0.0, 0.08, phase));
    out.assign(ring.mul(env).mul(rainAmt));
  });
  return out;
});

export function createSanctuaryWaterNodeMaterial({
  moonDir = new THREE.Vector3(0.4, 0.7, -0.5).normalize(),
  skyColor = new THREE.Color(0x163864),
  horizonColor = new THREE.Color(0x224c72),
  maxWakes = 12,
  waveSim = null,
} = {}) {
  const wakesArr = Array.from({ length: maxWakes }, () => new THREE.Vector4(0, 0, 0.5, 0));
  const uTime = uniform(0.0);
  const uMoonDir = uniform(moonDir.clone());
  const uSkyColor = uniform(skyColor.clone());
  const uHorizonColor = uniform(horizonColor.clone());
  const uBrightness = uniform(1.0);
  const uNight = uniform(0.5);
  const uRain = uniform(0.0);
  const uGpuWaveWeight = uniform(0.0);
  const uMineralColor = uniform(new THREE.Color(0.06, 0.34, 0.30));
  const uMineralStrength = uniform(0.0);
  const uBiolum = uniform(0.0);
  const uWakes = uniformArray(wakesArr);

  const uniforms = {
    uTime,
    uMoonDir,
    uSkyColor,
    uHorizonColor,
    uBrightness,
    uNight,
    uRain,
    uGpuWaveWeight,
    uMineralColor,
    uMineralStrength,
    uBiolum,
    uWakes: { value: wakesArr },
  };

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_Water_TSL',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const waveRead = waveSim
    ? (gx, gz) => {
        const maxIdx = int(waveSim.gridSize - 2);
        const cx = clamp(gx, int(1), maxIdx);
        const cz = clamp(gz, int(1), maxIdx);
        return waveSim.readStorage.element(cz.mul(int(waveSim.gridSize)).add(cx));
      }
    : null;

  const sampleGpuWave = waveSim
    ? Fn(([xz]) => {
        const minX = float(waveSim.bounds.minX);
        const spanX = float(waveSim.bounds.maxX - waveSim.bounds.minX);
        const minZ = float(waveSim.bounds.minZ);
        const spanZ = float(waveSim.bounds.maxZ - waveSim.bounds.minZ);
        const u = xz.x.sub(minX).div(spanX);
        const v = xz.y.sub(minZ).div(spanZ);
        const out = float(0.0).toVar();
        const inBox = u.greaterThan(0.02).and(u.lessThan(0.98)).and(v.greaterThan(0.02)).and(v.lessThan(0.98));
        If(inBox.and(uGpuWaveWeight.greaterThan(0.01)), () => {
          const edgeFade = smoothstep(0.02, 0.06, u)
            .mul(smoothstep(0.98, 0.94, u))
            .mul(smoothstep(0.02, 0.06, v))
            .mul(smoothstep(0.98, 0.94, v));
          const nF = float(waveSim.gridSize - 1);
          const fx = u.mul(nF);
          const fz = v.mul(nF);
          const x0 = int(floor(fx));
          const z0 = int(floor(fz));
          const x1 = x0.add(int(1));
          const z1 = z0.add(int(1));
          const tx = fract(fx);
          const tz = fract(fz);
          const h00 = waveRead(x0, z0);
          const h10 = waveRead(x1, z0);
          const h01 = waveRead(x0, z1);
          const h11 = waveRead(x1, z1);
          const h = mix(mix(h00, h10, tx), mix(h01, h11, tx), tz);
          out.assign(h.mul(uGpuWaveWeight).mul(edgeFade));
        });
        return out;
      })
    : null;

  const sampleGpuWaveAndGrad = waveSim
    ? Fn(([xz]) => {
        const minX = float(waveSim.bounds.minX);
        const spanX = float(waveSim.bounds.maxX - waveSim.bounds.minX);
        const minZ = float(waveSim.bounds.minZ);
        const spanZ = float(waveSim.bounds.maxZ - waveSim.bounds.minZ);
        const u = xz.x.sub(minX).div(spanX);
        const v = xz.y.sub(minZ).div(spanZ);
        const out = vec3(0.0).toVar();
        const inBox = u.greaterThan(0.02).and(u.lessThan(0.98)).and(v.greaterThan(0.02)).and(v.lessThan(0.98));
        If(inBox.and(uGpuWaveWeight.greaterThan(0.01)), () => {
          const edgeFade = smoothstep(0.02, 0.06, u)
            .mul(smoothstep(0.98, 0.94, u))
            .mul(smoothstep(0.02, 0.06, v))
            .mul(smoothstep(0.98, 0.94, v));
          const gain = uGpuWaveWeight.mul(edgeFade);
          const nF = float(waveSim.gridSize - 1);
          const fx = u.mul(nF);
          const fz = v.mul(nF);
          const x0 = int(floor(fx));
          const z0 = int(floor(fz));
          const x1 = x0.add(int(1));
          const z1 = z0.add(int(1));
          const xm = x0.sub(int(1));
          const xp = x1.add(int(1));
          const zm = z0.sub(int(1));
          const zp = z1.add(int(1));
          const tx = fract(fx);
          const tz = fract(fz);

          const h00 = waveRead(x0, z0);
          const h10 = waveRead(x1, z0);
          const h01 = waveRead(x0, z1);
          const h11 = waveRead(x1, z1);
          const h = mix(mix(h00, h10, tx), mix(h01, h11, tx), tz);

          // Bilinearly interpolate central-difference gradients across cell corners so normals stay C0 continuous
          const dx00 = waveRead(xm, z0).sub(h10).mul(0.5);
          const dx10 = h00.sub(waveRead(xp, z0)).mul(0.5);
          const dx01 = waveRead(xm, z1).sub(h11).mul(0.5);
          const dx11 = h01.sub(waveRead(xp, z1)).mul(0.5);
          const gradX = mix(mix(dx00, dx10, tx), mix(dx01, dx11, tx), tz);

          const dz00 = waveRead(x0, zm).sub(h01).mul(0.5);
          const dz10 = waveRead(x1, zm).sub(h11).mul(0.5);
          const dz01 = h00.sub(waveRead(x0, zp)).mul(0.5);
          const dz11 = h10.sub(waveRead(x1, zp)).mul(0.5);
          const gradZ = mix(mix(dz00, dz10, tx), mix(dz01, dz11, tx), tz);

          out.assign(vec3(h, gradX, gradZ).mul(gain));
        });
        return out;
      })
    : null;

  mat.positionNode = Fn(() => {
    const wp = positionWorld;
    const w1 = sin(wp.x.mul(1.65).add(uTime.mul(1.35)).add(wp.z.mul(1.15))).mul(0.011);
    const w2 = cos(wp.x.mul(3.10).sub(uTime.mul(1.85)).sub(wp.z.mul(2.40))).mul(0.006);
    const w3 = sin(wp.x.mul(0.8).sub(wp.z.mul(1.2)).mul(4.6).add(uTime.mul(2.15))).mul(0.0035);
    const gpuDisp = sampleGpuWave ? sampleGpuWave(vec2(wp.x, wp.z)).mul(0.11) : float(0.0);
    return positionLocal.add(vec3(0.0, w1.add(w2).add(w3).add(gpuDisp), 0.0));
  })();

  const evalWater = Fn(() => {
    const wp = positionWorld;
    const p = vec2(wp.x, wp.z);
    const eps = float(0.032);

    const h0 = capillaryHeight(p, uTime);
    const hx = capillaryHeight(p.add(vec2(eps, 0.0)), uTime);
    const hz = capillaryHeight(p.add(vec2(0.0, eps)), uTime);
    const grad = vec2(h0.sub(hx), h0.sub(hz)).mul(3.6).toVar();
    const wakeFoam = float(0.0).toVar();

    if (sampleGpuWaveAndGrad) {
      const gw = sampleGpuWaveAndGrad(p);
      grad.addAssign(vec2(gw.y, gw.z).mul(5.2));
      const crestEdge = smoothstep(0.032, 0.075, abs(gw.x)).mul(float(1.0).sub(smoothstep(0.088, 0.145, abs(gw.x))));
      wakeFoam.addAssign(crestEdge.mul(0.28));
    }

    Loop(maxWakes, ({ i }) => {
      const wk = uWakes.element(i);
      If(wk.w.greaterThan(0.005), () => {
        const dp = p.sub(vec2(wk.x, wk.y));
        const dist = length(dp);
        const maxR = max(0.35, wk.z);
        If(dist.lessThan(maxR).and(dist.greaterThan(0.01)), () => {
          const env = float(1.0).sub(dist.div(maxR)).mul(wk.w);
          const arg = dist.sub(maxR.mul(0.55)).mul(18.0).sub(uTime.mul(5.2));
          const wave = cos(arg);
          const deriv = sin(arg).negate().mul(env).mul(0.48);
          grad.addAssign(dp.div(dist).mul(deriv));
          wakeFoam.addAssign(smoothstep(0.55, 0.98, wave).mul(env).mul(0.28));
        });
      });
    });

    If(uRain.greaterThan(0.02), () => {
      const r0 = rainRipples(p, uTime, uRain);
      const rx = rainRipples(p.add(vec2(eps, 0.0)), uTime, uRain);
      const rz = rainRipples(p.add(vec2(0.0, eps)), uTime, uRain);
      grad.addAssign(vec2(r0.sub(rx), r0.sub(rz)).mul(2.2));
      wakeFoam.addAssign(max(0.0, r0).mul(0.24));
    });

    const N = normalize(vec3(grad.x, 1.0, grad.y));
    const V = normalize(cameraPosition.sub(wp));
    const L = normalize(uMoonDir);
    const H = normalize(V.add(L));

    const ndotv = max(dot(N, V), 0.0);
    const fres = float(0.026).add(float(0.974).mul(pow(clamp(float(1.0).sub(ndotv), 0.0, 1.0), 5.0)));

    // Rich translucent linear-space Jewel Emerald Onsen (#0b4f4a -> #1db8a8) with crisp depth contrast
    const isGrotto = smoothstep(-0.6, -1.5, wp.y);
    const deepEmerald = mix(vec3(0.005, 0.058, 0.060), vec3(0.009, 0.088, 0.078), clamp(uBrightness.mul(0.76), 0.25, 1.0));
    const shallowJade = mix(vec3(0.024, 0.235, 0.228), vec3(0.052, 0.345, 0.312), clamp(uBrightness.mul(0.86), 0.25, 1.0));
    const depthBand = smoothstep(0.20, 0.28, ndotv).mul(0.48).add(smoothstep(0.56, 0.64, ndotv).mul(0.52));
    const baseWater = mix(
      deepEmerald,
      shallowJade,
      float(0.22).add(depthBand.mul(0.42)).add(float(1.0).sub(uNight).mul(0.14)).add(isGrotto.mul(0.08))
    ).toVar();

    const tileUv = fract(p.add(vec2(N.x, N.z).mul(0.14)).mul(2.5));
    const grout = smoothstep(0.03, 0.07, tileUv.x)
      .mul(smoothstep(0.03, 0.07, tileUv.y))
      .mul(smoothstep(0.03, 0.07, float(1.0).sub(tileUv.x)))
      .mul(smoothstep(0.03, 0.07, float(1.0).sub(tileUv.y)));
    baseWater.mulAssign(mix(0.84, 1.05, grout));

    const minMix = clamp(uMineralStrength, 0.0, 1.0);
    const bio = clamp(uBiolum, 0.0, 1.0);
    If(minMix.greaterThan(0.01), () => {
      const fizz = vnoise2(p.mul(5.8).add(vec2(uTime.mul(0.55), uTime.mul(-0.42))));
      const fizzBand = smoothstep(0.68, 0.92, fizz).mul(minMix).mul(0.14);
      const spaBody = mix(uMineralColor.mul(float(0.55).add(depthBand.mul(0.42))), vec3(0.006, 0.016, 0.085), bio.mul(0.88));
      baseWater.assign(mix(baseWater, spaBody, minMix.mul(0.84)));
      baseWater.addAssign(mix(uMineralColor, vec3(0.06, 0.65, 1.0), bio).mul(0.75).mul(fizzBand));
    });

    const causticsRaw = causticFilament(p.mul(0.72).add(vec2(N.x, N.z).mul(0.18)), uTime);
    const celCaustics = smoothstep(0.32, 0.44, causticsRaw).mul(0.62).add(smoothstep(0.68, 0.77, causticsRaw).mul(0.68));
    const baseCausticTint = mix(vec3(0.36, 0.94, 0.88), vec3(0.18, 0.86, 0.84), uNight);
    const bioCausticTint = vec3(0.08, 0.96, 1.32);
    const mineralCaustic = mix(uMineralColor.mul(1.65).add(vec3(0.08, 0.04, 0.06)), bioCausticTint, bio);
    const causticTint = mix(baseCausticTint, mineralCaustic, minMix.mul(0.82));
    const causticGain = float(0.30).add(float(1.0).sub(uNight).mul(0.22)).add(bio.mul(0.48));
    const causticLight = causticTint.mul(celCaustics).mul(causticGain).mul(clamp(uBrightness, 0.55, 1.4));

    const warmBounce = vec3(0.0).toVar();
    const lamps = [vec3(2.8, 5.0, -2.5), vec3(9.4, 4.6, -2.2), vec3(-8.5, 2.8, 3.0)];
    for (const lp of lamps) {
      const toLamp = lp.sub(wp);
      const ld = length(toLamp);
      const lDir = toLamp.div(max(ld, 0.1));
      const hLamp = normalize(lDir.add(V));
      const sp = pow(max(dot(N, hLamp), 0.0), 76.0).div(float(1.0).add(ld.mul(ld).mul(0.032)));
      const spCel = smoothstep(0.18, 0.28, sp).mul(0.78).add(sp.mul(0.48));
      warmBounce.addAssign(vec3(1.25, 0.66, 0.18).mul(spCel).mul(float(0.46).add(uNight.mul(0.92))));
    }
    warmBounce.addAssign(vec3(0.95, 0.40, 0.08).mul(smoothstep(1.5, -5.5, p.x)).mul(float(0.06).add(uNight.mul(0.09))));

    const specRaw = pow(max(dot(N, H), 0.0), 180.0);
    const specSharp = smoothstep(0.28, 0.36, specRaw).mul(0.88).add(specRaw.mul(0.55)).mul(float(0.95).add(float(1.0).sub(uNight).mul(0.45)));
    const specBroad = pow(max(dot(N, H), 0.0), 36.0).mul(0.12);
    const glintNoise = vnoise2(p.mul(11.5).add(vec2(uTime.mul(1.2), uTime.mul(-0.9))));
    const starGlint = smoothstep(0.72, 0.92, glintNoise).mul(pow(max(dot(N, H), 0.0), 28.0)).mul(1.45);
    const specTint = mix(vec3(1.0, 0.94, 0.78), vec3(0.68, 0.88, 1.0), uNight);

    const R = reflect(V.negate(), N);
    const envRefl = mix(uHorizonColor.mul(0.78), uSkyColor.mul(0.84), smoothstep(0.0, 0.56, max(R.y, 0.0)));

    const celWake = smoothstep(0.12, 0.25, wakeFoam).mul(0.34).add(clamp(wakeFoam, 0.0, 0.18));
    const wakeCol = mix(mix(vec3(0.86, 0.98, 0.96), uMineralColor.mul(1.5).add(vec3(0.35, 0.30, 0.32)), minMix.mul(0.65)), vec3(0.16, 1.25, 1.55), bio);

    const bodyCol = baseWater.add(causticLight).add(warmBounce);
    const color = mix(bodyCol, envRefl, clamp(fres.mul(0.92).add(0.04), 0.04, 0.42)).toVar();
    color.addAssign(specTint.mul(specSharp.add(specBroad).add(starGlint)));
    color.addAssign(wakeCol.mul(clamp(celWake, 0.0, 0.48)));
    If(bio.greaterThan(0.02), () => {
      const starCell = vnoise2(p.mul(14.0).add(vec2(uTime.mul(0.3), uTime.mul(0.2))));
      const bioSpark = smoothstep(0.76, 0.94, starCell).mul(bio).mul(1.15);
      color.addAssign(vec3(0.22, 1.05, 1.42).mul(bioSpark));
    });

    const baseAlpha = mix(0.66, 0.90, clamp(fres.mul(1.6).add(clamp(celWake, 0.0, 0.24)), 0.0, 1.0));
    const alpha = mix(baseAlpha, float(0.92), clamp(minMix.mul(0.68).add(bio.mul(0.22)), 0.0, 0.92));
    return vec4(color, alpha);
  });

  const waterRes = evalWater();
  mat.colorNode = waterRes.rgb;
  mat.opacityNode = waterRes.a;

  return { material: mat, uniforms };
}

const fbm3 = Fn(([pIn]) => {
  const p = pIn.toVar();
  const s = float(0.0).toVar();
  const a = float(0.55).toVar();
  Loop({ start: 0, end: 3, name: 'oct' }, () => {
    s.addAssign(a.mul(gn3(p)));
    p.assign(p.mul(2.08).add(vec3(13.7, -5.1, 9.2)));
    a.mulAssign(0.48);
  });
  return s;
}).setLayout({
  name: 'fbm3',
  type: 'float',
  inputs: [{ name: 'pIn', type: 'vec3' }],
});

const flameSheets = Fn(([p]) => {
  const r1 = float(1.0).sub(abs(gn3(p)));
  const r2 = float(1.0).sub(abs(gn3(p.mul(2.25).add(vec3(4.3, -2.1, 7.8)))));
  return pow(clamp(r1, 0.0, 1.0), 2.45).mul(0.66).add(pow(clamp(r2, 0.0, 1.0), 2.65).mul(0.34));
}).setLayout({
  name: 'flameSheets',
  type: 'float',
  inputs: [{ name: 'p', type: 'vec3' }],
});

const bbSoot = Fn(([T]) => {
  const x = clamp(T.sub(900.0).div(1400.0), 0.0, 1.0);
  const rad = pow(x, 2.75).mul(4.2).add(x.mul(0.06));
  const c0 = vec3(1.00, 0.025, 0.000);
  const c1 = vec3(1.00, 0.105, 0.001);
  const c2 = vec3(1.00, 0.320, 0.010);
  const c3 = vec3(1.00, 0.780, 0.240);
  const tint = vec3(0.0).toVar();
  If(x.lessThan(0.36), () => {
    tint.assign(mix(c0, c1, x.div(0.36)));
  }).ElseIf(x.lessThan(0.76), () => {
    tint.assign(mix(c1, c2, x.sub(0.36).div(0.40)));
  }).Else(() => {
    tint.assign(mix(c2, c3, x.sub(0.76).div(0.24)));
  });
  return tint.mul(rad);
}).setLayout({
  name: 'bbSoot',
  type: 'vec3',
  inputs: [{ name: 'T', type: 'float' }],
});

const cameraTonemap = Fn(([c]) => {
  const k = float(0.045);
  const kn = float(0.62);
  const cc = max(c, vec3(0.0));
  const ex = max(cc.sub(kn), vec3(0.0));
  const keep = float(1.0).sub(k.mul(2.0));
  const mEx = vec3(
    ex.x.mul(keep).add(ex.y.mul(k)).add(ex.z.mul(k)),
    ex.x.mul(k).add(ex.y.mul(keep)).add(ex.z.mul(k)),
    ex.x.mul(k).add(ex.y.mul(k)).add(ex.z.mul(keep))
  );
  const v = cc.sub(ex).add(mEx);
  const rolled = vec3(kn).add(vec3(float(1.0).sub(kn)).mul(vec3(1.0).sub(exp(v.sub(kn).negate().div(float(1.0).sub(kn))))));
  const mapped = mix(rolled, v, step(v, vec3(kn)));
  return clamp(mapped, 0.0, 1.0).mul(1.35);
}).setLayout({
  name: 'cameraTonemap',
  type: 'vec3',
  inputs: [{ name: 'c', type: 'vec3' }],
});

export function createProceduralFireNodeMaterial() {
  const uTime = uniform(0.0);
  const uFireSize = uniform(1.0);
  const uStoke = uniform(0.0);
  const uPop = uniform(0.0);
  const uGust = uniform(new THREE.Vector2(0, 0));
  const uCamLocal = uniform(new THREE.Vector3(0, 0, 2));
  const uDetail = uniform(0.0);

  const uniforms = { uTime, uFireSize, uStoke, uPop, uGust, uCamLocal, uDetail };

  const sampleFlame = Fn(([p]) => {
    const out = vec3(0.0).toVar();
    const h = clamp(p.y.add(0.5), 0.0, 1.0);
    const sizeK = clamp(uFireSize.add(uStoke.mul(0.28)).add(uPop.mul(0.16)), 0.35, 1.48);
    const hScaled = h.div(max(sizeK, 0.35));
    const pxz = vec2(p.x, p.z);
    const inBounds = hScaled.lessThanEqual(1.02).and(dot(pxz, pxz).lessThanEqual(0.24));

    If(inBounds, () => {
      const puff = float(1.0).add(sin(uTime.mul(11.4).add(p.x.mul(5.0))).mul(0.12)).add(cos(uTime.mul(18.1).sub(p.z.mul(5.0))).mul(0.07));
      const lean = uGust.mul(h.mul(h).mul(0.52)).add(vec2(sin(uTime.mul(2.1)), cos(uTime.mul(1.7))).mul(h.mul(h).mul(0.045)));
      const qxz = pxz.sub(lean);
      const q = vec3(qxz.x, p.y, qxz.y);
      const maxEnvR = mix(0.46, 0.32, clamp(hScaled, 0.0, 1.0));

      If(dot(qxz, qxz).lessThanEqual(maxEnvR.mul(maxEnvR)), () => {
        const rise = float(1.85).add(uStoke.mul(0.85)).mul(float(0.50).add(smoothstep(0.0, 0.90, h).mul(1.55)));
        const ph = uTime.div(0.65);
        const f0 = fract(ph);
        const f1 = fract(ph.add(0.5));
        const w0 = float(1.0).sub(abs(f0.mul(2.0).sub(1.0)));
        const o0 = vec3(0.37, 0.0, 0.61).mul(floor(ph));
        const o1 = vec3(0.71, 0.0, 0.29).mul(floor(ph.add(0.5)));

        const turbEnv = smoothstep(0.03, 0.38, h);
        const sPos0 = q.mul(vec3(7.4, 2.0, 7.4)).sub(vec3(0.0, rise.mul(f0).mul(2.3), 0.0)).add(o0);
        const sPos1 = q.mul(vec3(7.4, 2.0, 7.4)).sub(vec3(0.0, rise.mul(f1).mul(2.3), 0.0)).add(o1);

        const w1 = float(1.0).sub(w0);
        const curlX = gn3(sPos0.mul(0.72).add(vec3(5.2, 0.0, 1.3))).mul(w0).add(gn3(sPos1.mul(0.72).add(vec3(5.2, 0.0, 1.3))).mul(w1));
        const curlZ = gn3(sPos0.mul(0.72).add(vec3(1.7, 3.1, 8.4))).mul(w0).add(gn3(sPos1.mul(0.72).add(vec3(1.7, 3.1, 8.4))).mul(w1));
        const xz = qxz.add(vec2(curlX, curlZ).mul(turbEnv.mul(0.195).add(0.025)));

        const hClamped = clamp(hScaled, 0.0, 1.0);
        const plumeR = mix(0.28, 0.10, pow(hClamped, 0.74)).mul(puff);
        const field = exp(dot(xz, xz).negate().div(max(plumeR.mul(plumeR), 0.001))).mul(0.88).toVar();
        const rad = mix(0.24, 0.085, pow(hClamped, 0.68));
        const rT = mix(0.095, 0.032, pow(hClamped, 0.60));
        const invRT2 = float(1.0).div(max(rT.mul(rT), 0.0004));

        Loop({ start: 0, end: 6, name: 'k' }, ({ k }) => {
          const fk = float(k);
          const ang = fk.mul(1.0472).add(0.35).add(sin(uTime.mul(3.1).add(fk.mul(2.3))).mul(0.26));
          const tc = vec2(cos(ang), sin(ang)).mul(rad);
          const diff = xz.sub(tc);
          const d2 = dot(diff, diff).mul(invRT2);
          const peakH = float(0.60).add(float(0.5).add(sin(fk.mul(3.7).add(uTime.mul(3.8))).mul(0.5)).mul(0.40));
          const hMask = float(1.0).sub(smoothstep(peakH.mul(0.50), peakH, hScaled));
          field.assign(max(field, exp(d2.mul(-1.55)).mul(hMask).mul(1.12)));
        });

        const baseFade = smoothstep(0.0, 0.04, h);
        const topFade = float(1.0).sub(smoothstep(0.45, 0.98, hScaled));
        const edgeBox = float(1.0).sub(smoothstep(0.42, 0.495, max(abs(p.x), abs(p.z))));
        const envMask = field.mul(baseFade).mul(topFade).mul(edgeBox);

        // Skip the 10-call flameSheets + fbm3 evaluation when envMask cannot reach rawFuel >= 0.24
        If(envMask.greaterThan(0.11), () => {
          const rMix = mix(flameSheets(sPos1), flameSheets(sPos0), w0);
          const fMix = mix(fbm3(sPos1.mul(0.62)), fbm3(sPos0.mul(0.62)), w0);
          const sheetMod = mix(float(0.70).add(rMix.mul(0.48)), rMix.mul(1.52).add(fMix.mul(0.36)), turbEnv);

          const rawFuel = envMask.mul(sheetMod);
          const soot = smoothstep(0.32, 0.58, rawFuel);
          const hotCore = smoothstep(0.60, 0.96, rawFuel).mul(float(1.0).sub(smoothstep(0.10, 0.42, hScaled)));
          const T = mix(920.0, 1660.0, smoothstep(0.32, 0.86, rawFuel)).add(hotCore.mul(560.0)).add(uStoke.mul(95.0)).add(uPop.mul(80.0));
          const blueZone = smoothstep(0.01, 0.04, h).mul(float(1.0).sub(smoothstep(0.06, 0.12, h)));
          const blueChem = blueZone.mul(smoothstep(0.24, 0.46, rawFuel)).mul(exp(soot.mul(-3.0)));
          out.assign(vec3(soot, T, blueChem));
        });
      });
    });

    return out;
  });

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Procedural_Fire_TSL',
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });

  mat.colorNode = Fn(() => {
    const ro = uCamLocal;
    const rd = normalize(positionLocal.sub(uCamLocal));
    const invD = vec3(1.0).div(rd.add(vec3(1e-6)));
    const t0 = vec3(-0.5).sub(ro).mul(invD);
    const t1 = vec3(0.5).sub(ro).mul(invD);
    const tMin = min(t0, t1);
    const tMax = max(t0, t1);
    const tNear = max(max(max(tMin.x, tMin.y), tMin.z), 0.0);
    const tFar = min(min(tMax.x, tMax.y), tMax.z);
    If(tFar.lessThanEqual(tNear), () => { Discard(); });

    const stepsF = mix(float(14.0), float(24.0), step(0.5, uDetail));
    const stepsI = int(stepsF);
    const ds = tFar.sub(tNear).div(stepsF);
    const px = vec2(viewportCoordinate.x, viewportCoordinate.y).add(fract(uTime.mul(13.0)).mul(97.0));
    const jitter = fract(float(52.9829189).mul(fract(dot(px, vec2(0.06711056, 0.00583715)))));
    const t = tNear.add(ds.mul(jitter)).toVar();

    const accum = vec3(0.0).toVar();
    const transmittance = float(1.0).toVar();

    Loop({ start: 0, end: 24, name: 'stepIdx' }, ({ stepIdx }) => {
      If(int(stepIdx).greaterThanEqual(stepsI).or(transmittance.lessThan(0.02)), () => {
        Break();
      });
      const p = ro.add(rd.mul(t));
      const sf = sampleFlame(p);
      const soot = sf.x;
      const T = sf.y;
      const blueChem = sf.z;
      If(soot.greaterThan(0.01).or(blueChem.greaterThan(0.005)), () => {
        const emit = bbSoot(T).mul(soot.mul(9.8)).add(vec3(0.12, 0.30, 1.0).mul(blueChem).mul(2.2));
        const sigmaT = soot.mul(7.2).add(0.001);
        const atten = exp(sigmaT.negate().mul(ds));
        const w = float(1.0).sub(atten).div(sigmaT);
        accum.addAssign(emit.mul(transmittance).mul(w));
        transmittance.mulAssign(atten);
      });
      t.addAssign(ds);
    });

    const alpha = clamp(float(1.0).sub(transmittance), 0.0, 0.99);
    If(alpha.lessThan(0.02), () => { Discard(); });
    const linearFlame = accum.mul(1.12).div(max(alpha, 0.24));
    const outRgb = cameraTonemap(linearFlame);
    return outRgb.mul(pow(alpha, 0.88));
  })();

  return { material: mat, uniforms };
}

const cloudFbm = Fn(([pIn]) => {
  const p = pIn.toVar();
  const v = float(0.0).toVar();
  const a = float(0.5).toVar();
  Loop(4, () => {
    v.addAssign(a.mul(vnoise2(p)));
    p.assign(p.mul(2.06).add(vec2(7.3, 11.4)));
    a.mulAssign(0.5);
  });
  return v;
});

export function createSkyDomeNodeMaterial() {
  const uSky = uniform(new THREE.Color(0x0b1628));
  const uHaze = uniform(new THREE.Color(0x1f3652));
  const uSunDir = uniform(new THREE.Vector3(0.5, 0.3, -0.7).normalize());
  const uSunTint = uniform(new THREE.Color(0xffb570));
  const uNight = uniform(0.4);
  const uOvercast = uniform(0.0);
  const uTime = uniform(0.0);
  const uAuroraBoost = uniform(0.0);

  const uniforms = { uSky, uHaze, uSunDir, uSunTint, uNight, uOvercast, uTime, uAuroraBoost };
  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_SkyDome_TSL',
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  mat.colorNode = Fn(() => {
    const dir = normalize(positionLocal);
    const elev = clamp(dir.y, 0.0, 1.0);
    const horizonBand = pow(float(1.0).sub(elev), 2.55);
    const col = mix(uSky, uHaze, horizonBand).toVar();

    const sunDir = normalize(uSunDir);
    const sunDot = max(dot(dir, sunDir), 0.0);
    const sunGlow = pow(sunDot, 10.0).mul(0.52).add(pow(sunDot, 180.0).mul(1.35));
    const sunDisc = smoothstep(0.9978, 0.9992, sunDot).mul(2.1);
    const twilight = clamp(float(1.0).sub(abs(sunDir.y).mul(2.1)), 0.0, 1.0);
    col.addAssign(uSunTint.mul(sunGlow.add(sunDisc)).mul(float(0.52).add(twilight.mul(0.52))).mul(float(1.0).sub(uOvercast.mul(0.68))));

    If(dir.y.greaterThan(0.02), () => {
      const cloudUv = vec2(dir.x, dir.z).div(dir.y.add(0.24)).mul(1.42).add(vec2(uTime.mul(0.008), uTime.mul(-0.005)));
      const c = cloudFbm(cloudUv);
      const cov = mix(0.54, 0.34, uOvercast);
      const cloudMask = smoothstep(cov, cov.add(0.26), c)
        .mul(smoothstep(0.02, 0.22, dir.y))
        .mul(float(1.0).sub(smoothstep(0.65, 0.98, dir.y)));
      const rimEdge = smoothstep(cov, cov.add(0.14), c).mul(float(1.0).sub(smoothstep(cov.add(0.14), cov.add(0.32), c)));
      const cloudDay = mix(uHaze.mul(1.22).add(0.18), uSunTint.mul(1.25), pow(sunDot, 3.0).mul(0.72))
        .add(uSunTint.mul(rimEdge).mul(float(0.45).add(twilight.mul(0.55))));
      const cloudNight = uHaze.mul(0.85).add(vec3(0.04, 0.07, 0.12));
      const cloudCol = mix(cloudDay, cloudNight, uNight);
      col.assign(mix(col, cloudCol, cloudMask.mul(float(0.50).add(uOvercast.mul(0.30)))));
    });

    const auroraAmt = smoothstep(0.34, 0.78, uNight).mul(float(0.58).add(uAuroraBoost.mul(0.75))).mul(float(1.0).sub(uOvercast.mul(0.75)));
    If(auroraAmt.greaterThan(0.02).and(dir.y.greaterThan(0.06)), () => {
      const aCoord = vec2(dir.x.mul(3.4).add(sin(dir.z.mul(2.6).add(uTime.mul(0.22))).mul(0.85)), dir.y.mul(2.4));
      const waveA = sin(aCoord.x.mul(2.3).add(uTime.mul(0.42))).mul(0.5).add(0.5);
      const waveB = sin(aCoord.x.mul(4.1).sub(uTime.mul(0.31)).add(dir.z.mul(2.2))).mul(0.5).add(0.5);
      const curtain = pow(waveA.mul(waveB), 1.65)
        .mul(smoothstep(0.07, 0.24, dir.y))
        .mul(float(1.0).sub(smoothstep(0.46, 0.78, dir.y)));
      const auroraCol = mix(vec3(0.08, 0.92, 0.68), vec3(0.58, 0.24, 0.98), smoothstep(0.18, 0.56, dir.y));
      col.addAssign(auroraCol.mul(curtain).mul(auroraAmt).mul(0.72));
    });

    If(uNight.greaterThan(0.14).and(dir.y.greaterThan(0.05)).and(uOvercast.lessThan(0.75)), () => {
      const mwDist = abs(dir.x.mul(0.65).add(dir.z.mul(0.35)).sub(dir.y.mul(0.42)));
      const mwBand = exp(mwDist.mul(mwDist).mul(-12.0)).mul(smoothstep(0.08, 0.42, dir.y)).mul(smoothstep(0.30, 0.80, uNight));
      col.addAssign(vec3(0.16, 0.24, 0.44).mul(mwBand).mul(0.45));

      const cell = floor(dir.mul(185.0));
      const h = hash31(cell);
      If(h.greaterThan(0.989), () => {
        const twinkle = float(0.58).add(sin(uTime.mul(float(1.8).add(fract(h.mul(91.7)).mul(3.2))).add(h.mul(60.0))).mul(0.42));
        const mask = smoothstep(0.05, 0.28, dir.y).mul(smoothstep(0.14, 0.68, uNight)).mul(float(1.0).sub(uOvercast));
        const starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.90, 0.74), fract(h.mul(43.1)));
        col.addAssign(starTint.mul(twinkle).mul(mask).mul(1.18));
      });
    });

    const overcastCol = mix(vec3(0.42, 0.49, 0.56), vec3(0.06, 0.10, 0.16), uNight);
    col.assign(mix(col, overcastCol, uOvercast.mul(0.42)));
    return col;
  })();

  return { material: mat, uniforms };
}

const islandFootprintDist = Fn(([xz]) => {
  const qUp = abs(xz.sub(vec2(-0.5, -2.8))).sub(vec2(18.6, 10.6));
  const dUp = length(max(qUp, vec2(0.0))).add(min(max(qUp.x, qUp.y), 0.0));
  const qLo = abs(xz.sub(vec2(0.0, 13.4))).sub(vec2(15.2, 6.4));
  const dLo = length(max(qLo, vec2(0.0))).add(min(max(qLo.x, qLo.y), 0.0));
  const h = clamp(float(0.5).add(dLo.sub(dUp).mul(0.5).div(2.2)), 0.0, 1.0);
  return mix(dLo, dUp, h).sub(h.mul(float(1.0).sub(h)).mul(2.2));
});

export function createCoastalOceanNodeMaterial() {
  const uSea = uniform(new THREE.Color(0x0c344c));
  const uShallow = uniform(new THREE.Color(0x1e6b6e));
  const uHaze = uniform(new THREE.Color(0x1f3652));
  const uSunDir = uniform(new THREE.Vector3(0.5, 0.3, -0.7).normalize());
  const uSunTint = uniform(new THREE.Color(0xffb570));
  const uNight = uniform(0.4);
  const uOvercast = uniform(0.0);
  const uTime = uniform(0.0);
  const uAuroraBoost = uniform(0.0);

  const uniforms = { uSea, uShallow, uHaze, uSunDir, uSunTint, uNight, uOvercast, uTime, uAuroraBoost };
  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_CoastalOcean_TSL',
    fog: false,
  });

  mat.positionNode = Fn(() => {
    const wp = positionWorld;
    const w1 = sin(wp.x.mul(0.12).add(wp.z.mul(0.04)).add(uTime.mul(0.92))).mul(0.15);
    const w2 = cos(wp.z.mul(0.16).sub(wp.x.mul(0.05)).sub(uTime.mul(0.74))).mul(0.13);
    const w3 = sin(wp.x.mul(0.09).sub(wp.z.mul(0.11)).add(uTime.mul(1.24))).mul(0.08);
    return positionLocal.add(vec3(0.0, w1.add(w2).add(w3), 0.0));
  })();

  mat.colorNode = Fn(() => {
    const wp = positionWorld;
    const xz = vec2(wp.x, wp.z);
    const V = normalize(cameraPosition.sub(wp));

    const dx = cos(wp.x.mul(0.12).add(wp.z.mul(0.04)).add(uTime.mul(0.92))).mul(0.12 * 0.15)
      .add(sin(wp.z.mul(0.16).sub(wp.x.mul(0.05)).sub(uTime.mul(0.74))).mul(0.05 * 0.13))
      .add(cos(wp.x.mul(0.09).sub(wp.z.mul(0.11)).add(uTime.mul(1.24))).mul(0.09 * 0.08));
    const dz = cos(wp.x.mul(0.12).add(wp.z.mul(0.04)).add(uTime.mul(0.92))).mul(0.04 * 0.15)
      .sub(sin(wp.z.mul(0.16).sub(wp.x.mul(0.05)).sub(uTime.mul(0.74))).mul(0.16 * 0.13))
      .sub(cos(wp.x.mul(0.09).sub(wp.z.mul(0.11)).add(uTime.mul(1.24))).mul(0.11 * 0.08));

    const n1 = vnoise2(xz.mul(0.42).add(vec2(uTime.mul(0.48), uTime.mul(-0.34))));
    const n2 = vnoise2(xz.mul(1.15).sub(vec2(uTime.mul(0.62), uTime.mul(0.51))));
    const n3 = sin(xz.x.mul(0.65).add(xz.y.mul(0.38)).add(uTime.mul(1.85))).mul(0.5).add(0.5);
    const microX = n1.sub(0.5).mul(0.14).add(n2.sub(0.5).mul(0.09)).add(n3.sub(0.5).mul(0.05));
    const microZ = n2.sub(0.5).mul(0.14).sub(n1.sub(0.5).mul(0.09));
    const N = normalize(vec3(dx.negate().add(microX), 1.0, dz.negate().add(microZ)));

    const shoreD = islandFootprintDist(xz);
    const rockJitter = vnoise2(xz.mul(0.28)).sub(0.5).mul(1.4);
    const sd = shoreD.add(rockJitter);

    const shallowBand = float(1.0).sub(smoothstep(0.0, 11.0, max(0.0, sd)));
    const waterCol = mix(uSea, uShallow, shallowBand.mul(0.44)).toVar();

    const crest = smoothstep(0.08, 0.34, wp.y.add(4.15));
    waterCol.addAssign(uShallow.mul(crest).mul(float(0.22).sub(uNight.mul(0.12))));

    const fresnel = float(0.03).add(float(0.97).mul(pow(float(1.0).sub(max(dot(N, V), 0.0)), 4.2)));
    const reflCol = mix(uHaze.mul(float(0.92).sub(uNight.mul(0.18))), uSea.mul(1.25), 0.18);
    waterCol.assign(mix(waterCol, reflCol, clamp(fresnel.mul(0.74), 0.05, 0.78)));

    const L = normalize(uSunDir);
    const H = normalize(L.add(V));
    const specTight = pow(max(dot(N, H), 0.0), 210.0).mul(2.35);
    const specWide = pow(max(dot(N, H), 0.0), 32.0).mul(0.32);
    const glitterPath = smoothstep(0.58, 0.92, n2).mul(pow(max(dot(N, H), 0.0), 56.0)).mul(1.65);
    waterCol.addAssign(uSunTint.mul(specTight.add(specWide).add(glitterPath)).mul(float(1.0).sub(uNight.mul(0.32))).mul(float(1.0).sub(uOvercast.mul(0.72))));

    const seaAurora = smoothstep(0.38, 0.80, uNight).mul(float(0.32).add(uAuroraBoost.mul(0.55))).mul(float(1.0).sub(uOvercast.mul(0.75)));
    If(seaAurora.greaterThan(0.02), () => {
      const aWave = sin(xz.x.mul(0.08).add(uTime.mul(0.55))).mul(0.5).add(0.5);
      const aTint = mix(vec3(0.06, 0.62, 0.48), vec3(0.36, 0.16, 0.68), aWave);
      waterCol.addAssign(aTint.mul(fresnel).mul(seaAurora).mul(0.45));
    });

    const foamNoise = vnoise2(xz.mul(1.85).add(vec2(uTime.mul(0.32), uTime.mul(-0.26)))).mul(0.60)
      .add(vnoise2(xz.mul(4.6).sub(vec2(uTime.mul(0.52), uTime.mul(0.44)))).mul(0.40));
    const waveBand1 = sin(sd.mul(3.4).sub(uTime.mul(2.15))).mul(0.5).add(0.5);
    const tightEdge = float(1.0).sub(smoothstep(-0.15, 1.45, sd)).mul(smoothstep(-1.0, 0.10, sd));
    const lacyFoam = smoothstep(0.54, 0.84, foamNoise.add(tightEdge.mul(0.36)).add(waveBand1.mul(0.16))).mul(tightEdge);
    const foamCol = mix(vec3(0.76, 0.86, 0.90), uHaze.mul(1.12).add(0.10), float(0.45).add(uNight.mul(0.35)));
    waterCol.assign(mix(waterCol, foamCol, clamp(lacyFoam.mul(0.46), 0.0, 0.46)));

    const pierDist = length(xz.sub(vec2(-2.62, 22.42)));
    const pierShimmer = exp(pierDist.mul(-0.32)).mul(float(0.45).add(n2.mul(0.55))).mul(float(0.35).add(uNight.mul(0.75)));
    waterCol.addAssign(vec3(1.0, 0.68, 0.28).mul(pierShimmer).mul(0.42));

    const camDist = length(xz.sub(vec2(cameraPosition.x, cameraPosition.z)));
    const fogStart = mix(72.0, 42.0, uOvercast);
    const fogEnd = mix(310.0, 195.0, uOvercast);
    const fogF = smoothstep(fogStart, fogEnd, camDist);
    waterCol.assign(mix(waterCol, uHaze, fogF));

    return waterCol;
  })();

  return { material: mat, uniforms };
}
