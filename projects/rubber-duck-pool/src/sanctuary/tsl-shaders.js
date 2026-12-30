import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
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
  sin,
  cos,
  sign,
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
  cross,
  dot,
  length,
  normalize,
  reflect,
  refract,
  fwidth,
  screenUV,
  cameraViewMatrix,
  cameraProjectionMatrix,
  viewportOpaqueMipTexture,
  lightShadowMatrix,
  log2,
  screenSize,
  texture,
} from 'three/tsl';
import { createCloudSky, hazeToward } from './cloud-sky.js';
import { createSeaWaves } from './sea-waves.js';
import { poolSlope } from './pool-light.js';
import { rainOn } from './weather-fx.js';
import { share, skyAt } from './skylight.js';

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

const rainRipples = Fn(([p, t, rainAmt]) => {
  const out = float(0.0).toVar();
  If(rainAmt.greaterThan(0.02), () => {
    // two nets of cells, a drop to each at its own moment, never twice in one place nor of one size
    for (const [wide, pace, off] of [[1.75, 0.95, 0], [3.3, 1.35, 5.7]]) {
      const q = p.mul(wide).add(off), cell = floor(q), h = hash21(cell), beat = t.mul(pace).add(h.mul(11.3)), phase = fract(beat), turn = floor(beat);
      const center = hash22(cell.add(turn.mul(3.7)).add(19.1)).sub(0.5).mul(0.44), size = fract(h.mul(7.1).add(turn.mul(0.618)));
      const d = length(fract(q).sub(0.5).sub(center)).sub(phase.mul(size.mul(0.30).add(0.12)));
      out.addAssign(sin(d.mul(44.0)).mul(exp(abs(d).mul(-26.0))).mul(float(1.0).sub(phase)).mul(smoothstep(0.0, 0.08, phase)).mul(size.mul(0.8).add(0.3)));
    }
    out.mulAssign(rainAmt);
  });
  return out;
});

/** What is already drawn behind the water: { straight, at(uv) }. The picture so far is copied once, for both looks and for the
 * pillar in the siphon (a copy breaks the frame in two, which costs), and read smoothly: its own filter is nearest, and a bent
 * look through that would show contour lines. */
const behind = () => {
  const straight = viewportOpaqueMipTexture(screenUV, 0);
  straight.value.magFilter = THREE.LinearFilter;
  return { straight, at: (uv) => viewportOpaqueMipTexture(uv, 0) };
};

export function createSanctuaryWaterNodeMaterial({
  moonDir = new THREE.Vector3(0.4, 0.7, -0.5).normalize(),
  skyColor = new THREE.Color(0x163864),
  horizonColor = new THREE.Color(0x224c72),
  maxWakes = 12,
  waveSim = null,
  lamps = [],
  mirrors = null,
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
  const trailArr = Array.from({ length: 24 }, () => new THREE.Vector4()), uTrail = uniformArray(trailArr); // the wakes of ducks under way, two each: where, which way (x, z); how strong, how bent
  const uLamps = lamps.length ? uniformArray(lamps) : null;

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
    uTrail: { value: trailArr },
  };

  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_Water_TSL',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true, // it is flat: drawing its two sides one after the other only copies the picture twice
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

    // The slope: the pool's own waves, and close up the fine ripples riding on them.
    const near = float(1.0).sub(smoothstep(0.012, 0.05, length(fwidth(p))));
    const fine = vec2(
      cos(p.x.mul(23.0).add(p.y.mul(9.0)).add(uTime.mul(5.2))).add(cos(p.x.mul(17.0).sub(p.y.mul(21.0)).sub(uTime.mul(5.9)))),
      cos(p.y.mul(26.0).sub(p.x.mul(7.0)).add(uTime.mul(5.6))).sub(cos(p.y.mul(15.0).add(p.x.mul(22.0)).add(uTime.mul(6.3))))
    ).mul(0.014).mul(near);
    const grad = poolSlope(p, uTime).mul(-0.36).add(fine).toVar();
    const wakeFoam = float(0.0).toVar();

    if (sampleGpuWaveAndGrad) {
      const gw = sampleGpuWaveAndGrad(p);
      grad.addAssign(vec2(gw.y, gw.z).mul(4.2));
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
          grad.addAssign(dp.div(dist).mul(sin(arg).negate().mul(env).mul(0.40)));
        });
      });
    });

    // a duck's wake: two arms opening behind it, feathered, with low waves across between them
    Loop(trailArr.length / 2, ({ i }) => {
      const at = uTrail.element(i.mul(2)), how = uTrail.element(i.mul(2).add(1));
      If(how.x.greaterThan(0.01), () => {
        const rel = p.sub(at.xy), way = at.zw, back = dot(rel, way).negate().add(0.10).toVar(), side = rel.x.mul(way.y).sub(rel.y.mul(way.x)).add(how.y.mul(back).mul(back).mul(0.5)).toVar();
        If(back.greaterThan(0).and(back.lessThan(1.7)).and(abs(side).lessThan(0.85)), () => {
          const wide = back.mul(0.36).add(0.06), off = abs(side).sub(wide).div(back.mul(0.030).add(0.038)), fades = exp(back.mul(-1.5)).mul(smoothstep(0.0, 0.14, back)).mul(smoothstep(1.7, 1.2, back)).mul(how.x);
          const arm = off.mul(exp(off.mul(off).negate())).mul(sin(back.mul(34)).mul(0.35).add(0.75)), across = sin(back.mul(24)).mul(smoothstep(1.0, 0.5, abs(side).div(wide))).mul(0.16);
          const right = vec2(way.y, way.x.negate());
          grad.addAssign(right.mul(sign(side)).mul(0.94).add(way.mul(0.34)).mul(arm).add(way.mul(across)).mul(fades).mul(2.1));
          wakeFoam.addAssign(exp(off.mul(off).negate()).mul(exp(back.mul(-3.2))).mul(fades).mul(how.x).mul(0.75));
        });
      });
    });

    const rain = rainOn(wp).toVar();
    If(rain.greaterThan(0.02), () => {
      const r0 = rainRipples(p, uTime, rain);
      const rx = rainRipples(p.add(vec2(eps, 0.0)), uTime, rain);
      const rz = rainRipples(p.add(vec2(0.0, eps)), uTime, rain);
      grad.addAssign(vec2(r0.sub(rx), r0.sub(rz)).mul(2.2));
      wakeFoam.addAssign(max(0.0, r0).mul(0.16));
    });

    const N = normalize(vec3(grad.x, 1.0, grad.y));
    const V = normalize(cameraPosition.sub(wp));
    const L = normalize(uMoonDir);
    const day = float(1.0).sub(uNight);
    const isGrotto = step(wp.y, -1.0);
    const inPool = max(isGrotto, step(abs(wp.y.add(0.1)), 0.16));

    // How deep it is here: the floors are a metre down, the west steps climb out, anything else is a film of water.
    const steps = smoothstep(-3.4, -5.8, p.x).mul(smoothstep(2.9, 1.9, abs(p.y.add(1.5)))).mul(float(1.0).sub(isGrotto));
    const depth = mix(float(0.10), mix(float(1.0), float(0.32), steps), inPool);

    // Look through it: the floor seen by a ray bent at the true surface, against one bent at a flat surface.
    const bentFlat = refract(V.negate(), vec3(0.0, 1.0, 0.0), 0.752);
    const bent = refract(V.negate(), N, 0.752);
    const shift = bent.xz.div(max(bent.y.negate(), 0.4)).sub(bentFlat.xz.div(max(bentFlat.y.negate(), 0.4))).mul(depth);
    const seen = wp.sub(V.mul(depth.div(max(V.y, 0.16))));
    const clipA = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(seen, 1.0)));
    const clipB = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(seen.x.add(shift.x), seen.y, seen.z.add(shift.y), 1.0)));
    const offset = clipB.xy.div(clipB.w).sub(clipA.xy.div(clipA.w)).mul(vec2(0.5, -0.5));
    // no look reaches past the edge of the picture: there is nothing there to see
    const edge = min(screenUV, vec2(1).sub(screenUV)), room = smoothstep(0, 0.16, min(edge.x, edge.y));
    // only the bed bends: a duck or a post standing before the water would leave a second, shifted outline in it
    const back = behind(), straight = back.straight.toVar(), bentLook = back.at(screenUV.add(clamp(offset, vec2(-0.03), vec2(0.03)).mul(room))).toVar();
    const below = mix(straight.rgb, bentLook.rgb, step(max(straight.a, bentLook.a), 0.62));

    // Water takes the red first and gives back its own colour with depth.
    const path = depth.div(max(bentFlat.y.negate(), 0.66));
    const through = exp(vec3(1.05, 0.16, 0.13).mul(path).negate());
    const bodyLight = clamp(uBrightness, 0.4, 1.4).mul(mix(float(0.16), float(1.0), day));
    const body = mix(vec3(0.004, 0.088, 0.104), vec3(0.006, 0.108, 0.098), isGrotto).mul(bodyLight);
    const color = below.mul(through).add(body.mul(float(1.0).sub(exp(path.mul(-0.9))))).toVar();

    // Bath salts dye what is seen through it and cloud it a little; starlight salts glow.
    const minMix = clamp(uMineralStrength, 0.0, 1.0);
    const bio = clamp(uBiolum, 0.0, 1.0);
    If(minMix.greaterThan(0.01), () => {
      const swirl = vnoise2(p.mul(1.1).add(poolSlope(p.mul(0.5), uTime.mul(0.3)).mul(1.6)).add(vec2(uTime.mul(0.10), uTime.mul(-0.07))));
      const dye = mix(uMineralColor.div(max(uMineralColor.r, max(uMineralColor.g, uMineralColor.b))), vec3(0.03, 0.22, 0.75), bio.mul(0.88)).toVar();
      const dyed = dye.mul(dot(color, vec3(0.20, 0.62, 0.18)).mul(2.3)), milk = mix(dye, vec3(1.0), 0.10).mul(mix(float(0.07), float(0.62), day));
      color.assign(mix(color, mix(dyed, milk, clamp(float(0.30).add(swirl.mul(0.42)), 0.0, 0.7)), minMix));
      // points of light, each winking in its own time, none thinner than a pixel
      const cell = floor(p.mul(7.0)), luck = hash21(cell), spot = cell.add(hash22(cell.add(7.3)).mul(0.7).add(0.15)).div(7.0);
      const size = max(float(0.011), length(fwidth(p)).mul(0.8)), wink = pow(sin(uTime.mul(luck.mul(1.6).add(0.7)).add(luck.mul(90.0))).mul(0.5).add(0.5), 3.0);
      const star = exp(length(p.sub(spot)).div(size).pow(2.0).negate()).mul(wink).mul(step(0.35, luck)).mul(min(float(0.011).div(size).pow(2.0).mul(2.0), 1.0));
      color.addAssign(vec3(0.16, 0.95, 1.40).mul(star.mul(1.6).add(smoothstep(0.55, 0.95, swirl).mul(0.05))).mul(bio));
    });

    // What it mirrors: the sky, and at a low angle the dark parapet and pots round the pool.
    const ndotv = max(dot(N, V), 0.0);
    const fres = float(0.035).add(float(0.965).mul(pow(clamp(float(1.0).sub(ndotv), 0.0, 1.0), 4.4)));
    const R = reflect(V.negate(), N);
    const up = max(R.y, 0.06);
    const sky = mix(uHorizonColor, uSkyColor, smoothstep(0.02, 0.7, up)).mul(mix(1.0, 0.85, uNight)).toVar();
    const wall = mix(vec3(0.030, 0.046, 0.042), vec3(0.008, 0.012, 0.016), uNight);
    sky.assign(mix(wall, sky, smoothstep(0.10, 0.34, up).mul(0.92).add(0.08)));
    // ... or, where there is one, the true mirror at the pool's height, pulled about by the ripples
    if (mirrors) {
      // a slope moves the reflection up and down more than sideways, the more so the lower one looks; steep ripples no longer
      // add to it, and between two of them the picture is drawn out into a streak
      const lean = cameraViewMatrix.mul(vec4(N.x, 0, N.z, 0)).xy, tilt = lean.div(length(lean).mul(5).add(1)).mul(vec2(V.y.mul(-0.9).sub(0.08), -0.9)).toVar(), at = mix(mirrors.upper.here(), mirrors.lower.here(), isGrotto).add(tilt).toVar();
      const spread = fwidth(at.y).max(0.0008).mul(1.5).add(length(tilt).mul(0.42)).min(0.07).toVar(), blur = log2(max(length(fwidth(at)).mul(screenSize.y).mul(0.5), 1)).max(spread.mul(46)).max(1.7).min(5).sub(0.5).toVar();
      If(inPool.greaterThan(0.5), () => {
        const sum = vec3(0).toVar();
        for (const [k, w] of [[-1, 0.2], [-0.45, 0.25], [0, 0.1], [0.45, 0.25], [1, 0.2]]) { const q = clamp(at.add(vec2(0, spread.mul(k))), 0.001, 0.999); sum.addAssign(mix(mirrors.upper.sample(q).level(blur).rgb, mirrors.lower.sample(q).level(blur).rgb, isGrotto).mul(w)); }
        sky.assign(sum);
      });
    }
    color.assign(mix(color, sky, clamp(fres, 0.0, 0.92)));

    // The hanging lamps, mirrored: each a bright ring of glass round its bulb, pulled about by the ripples.
    if (uLamps) If(uNight.greaterThan(0.05).and(R.y.greaterThan(0.12)).and(isGrotto.lessThan(0.5)), () => {
      const seenLamps = vec3(0.0).toVar();
      Loop(lamps.length, ({ i }) => {
        const lamp = uLamps.element(i), up = lamp.y.sub(wp.y), hit = wp.xz.add(R.xz.mul(up.div(R.y)));
        const d = length(hit.sub(lamp.xz)).div(max(lamp.w, 0.01)), soft = clamp(up.mul(length(fwidth(N.xz))).div(max(lamp.w, 0.01)), 0.22, 0.6);
        // the wider a rough patch of water spreads it, the fainter
        const wide = soft.add(1.0), bulb = soft.add(0.24);
        seenLamps.addAssign(vec3(0.75, 0.38, 0.11).div(wide.mul(wide)).mul(float(1.0).sub(smoothstep(float(1.0).sub(soft), wide, d)))
          .add(vec3(1.0, 0.66, 0.28).div(bulb.mul(bulb)).mul(float(1.0).sub(smoothstep(0.10, bulb, d)))).mul(step(0.01, lamp.w)));
      });
      color.addAssign(seenLamps.mul(fres).mul(uNight));
    });
    // The sun's glitter.
    const ndoth = max(dot(N, normalize(V.add(L))), 0.0);
    const glitter = pow(ndoth, 900.0).mul(5.0).add(pow(ndoth, 90.0).mul(0.10));
    color.addAssign(mix(vec3(1.0, 0.95, 0.84), vec3(0.34, 0.44, 0.56), uNight).mul(glitter).mul(mix(0.55, 1.0, near)));

    const foam = smoothstep(0.10, 0.26, wakeFoam).mul(0.22).add(clamp(wakeFoam, 0.0, 0.16));
    const foamCol = mix(mix(vec3(0.80, 0.92, 0.90), uMineralColor.mul(1.5).add(vec3(0.35, 0.30, 0.32)), minMix.mul(0.65)), vec3(0.16, 1.25, 1.55), bio);
    color.assign(mix(color, foamCol.mul(mix(0.35, 1.0, day)), clamp(foam, 0.0, 0.36)));
    return color;
  });

  mat.colorNode = evalWater();

  return { material: mat, uniforms };
}

/** Heaped cloud, 0..1: broad masses with ever smaller round billows on them. */
const cloudHeap = Fn(([pIn]) => {
  const p = pIn.toVar();
  const v = float(0.0).toVar();
  const a = float(0.5).toVar();
  Loop(5, () => {
    const n = vnoise2(p);
    v.addAssign(a.mul(mix(n, float(1.0).sub(abs(n.mul(2.0).sub(1.0))), 0.35)));
    p.assign(vec2(p.x.mul(1.62).sub(p.y.mul(1.24)), p.x.mul(1.24).add(p.y.mul(1.62))).add(vec2(7.3, 11.4)));
    a.mulAssign(0.5);
  });
  return v;
}).setLayout({ name: 'cloudHeap', type: 'float', inputs: [{ name: 'pIn', type: 'vec2' }] });

/** The clear sky along `dir`: its height, the haze along the horizon, and at sundown, between the apricot and the blue, a
 * band of pale gold and then one of thin green. The dome shows it and the sea mirrors it. */
const clearSky = (u, dir) => {
  const elev = clamp(dir.y, 0.0, 1.0), sun = normalize(u.uSunDir), gold = elev.sub(0.17).div(0.13), jade = elev.sub(0.36).div(0.17);
  const setting = clamp(float(1.0).sub(sun.y.mul(2.1)), 0.0, 1.0).mul(float(1.0).sub(u.uNight)).mul(dot(dir.xz, sun.xz).mul(0.35).add(0.65));
  return mix(u.uSky.mul(float(1.0).sub(elev.mul(0.22))), hazeToward(u, dir), exp(elev.mul(-5.2)).mul(0.94))
    .add(vec3(0.420, 0.235, 0.075).mul(exp(gold.mul(gold).negate())).add(vec3(0.045, 0.110, 0.095).mul(exp(jade.mul(jade).negate()))).mul(setting))
    .add(u.uSunTint.mul(pow(max(dot(dir, sun), 0.0), 10.0).mul(0.52)).mul(float(0.52).add(clamp(float(1.0).sub(abs(sun.y).mul(2.1)), 0.0, 1.0).mul(0.52))).mul(float(1.0).sub(u.uOvercast.mul(0.68))));
};

export function createSkyDomeNodeMaterial() {
  const clouds = createCloudSky();
  const { uSky, uHaze, uSunDir, uSunTint, uNight, uOvercast } = clouds.uniforms;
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
    const col = clearSky(uniforms, dir).toVar(), sunDir = normalize(uSunDir);
    const sunDot = max(dot(dir, sunDir), 0.0);
    const sunGlow = pow(sunDot, 180.0).mul(1.35);
    const moon = smoothstep(0.30, 0.55, uNight), sunDisc = smoothstep(0.9978, 0.9992, sunDot).mul(2.1).mul(float(1.0).sub(moon)); // the moon has a face of its own, below
    const twilight = clamp(float(1.0).sub(abs(sunDir.y).mul(2.1)), 0.0, 1.0);
    col.addAssign(uSunTint.mul(sunGlow.add(sunDisc)).mul(float(0.52).add(twilight.mul(0.52))).mul(float(1.0).sub(uOvercast.mul(0.68))));

    // high thin streaks
    If(dir.y.greaterThan(0.06), () => {
      const high = vec2(dir.x, dir.z).div(dir.y.add(0.15)).mul(0.92).add(vec2(uTime.mul(0.0012), uTime.mul(-0.0008)));
      const wisp = vnoise2(vec2(high.x.mul(0.9).add(high.y.mul(0.5)), high.y.mul(3.6).sub(high.x.mul(1.9))).add(cloudHeap(high.mul(0.7)).mul(2.2)));
      const bright = mix(vec3(1.08, 1.07, 1.05), uSunTint.mul(1.35), twilight.mul(0.8));
      col.assign(mix(col, mix(bright, uHaze, 0.35), smoothstep(0.55, 0.95, wisp).mul(0.20).mul(smoothstep(0.10, 0.45, dir.y)).mul(float(1.0).sub(uNight))));
    });

    const auroraAmt = smoothstep(0.34, 0.78, uNight).mul(float(0.16).add(uAuroraBoost.mul(1.0))).mul(float(1.0).sub(uOvercast.mul(0.75)));
    If(auroraAmt.greaterThan(0.02).and(dir.y.greaterThan(0.06)), () => {
      // folded curtains hung over the bay: winding lines in the sky, each seen at ten heights at once, so every part of one draws up into a ray
      const flat = vec2(dir.x, dir.z).div(dir.y.add(0.16)).mul(0.62), glow = vec3(0).toVar(), wide = length(flat).mul(0.030).add(0.030);
      for (let k = 0; k < 10; k++) {
        const up = k / 9, q = flat.mul(1 + up * 0.36), x = q.x.mul(0.9).add(uTime.mul(0.008));
        const v = q.y.div(1.5).add(vnoise2(vec2(x, 3.1)).mul(1.1)).add(vnoise2(vec2(x.mul(3.7), uTime.mul(0.03))).mul(0.30)), line = fract(v).sub(0.5).abs();
        const there = smoothstep(0.26, 0.82, vnoise2(vec2(x.mul(0.62).add(5), floor(v).mul(7.3).add(uTime.mul(0.012)))));   // a curtain thins and narrows a long way before it ends: none stops at a cut edge
        const ray = vnoise2(vec2(q.x.mul(21).add(uTime.mul(0.12)), floor(v).mul(3.7))).mul(0.75).add(0.25);
        glow.addAssign(mix(vec3(0.10, 0.95, 0.55), vec3(0.42, 0.22, 0.85), up).mul(smoothstep(wide.mul(there.mul(0.75).add(0.25)), 0.0, line)).mul(ray).mul(there).mul(1.25).mul((1 - up) ** 1.4 * 0.30 + 0.03));
      }
      const curtain = smoothstep(0.08, 0.22, dir.y).mul(float(1.0).sub(smoothstep(0.50, 0.85, dir.y)));
      col.addAssign(glow.mul(curtain).mul(auroraAmt).mul(0.95));
    });

    If(uNight.greaterThan(0.14).and(dir.y.greaterThan(0.05)).and(uOvercast.lessThan(0.75)), () => {
      const mwDist = abs(dir.x.mul(0.65).add(dir.z.mul(0.35)).sub(dir.y.mul(0.42)));
      const mwBand = exp(mwDist.mul(mwDist).mul(-16.0)).mul(smoothstep(0.08, 0.42, dir.y)).mul(smoothstep(0.30, 0.80, uNight));
      const mwDust = cloudHeap(vec2(dir.x.sub(dir.z), dir.y).mul(5.5));
      col.addAssign(vec3(0.13, 0.17, 0.27).mul(mwBand).mul(smoothstep(0.28, 0.72, mwDust)).mul(0.42).mul(float(1.0).sub(uOvercast)));

      // Stars: one at a random spot in some cells of a grid through the sky, a round point never thinner than a pixel;
      // most are faint, a few bright.
      const grid = dir.mul(78.0);
      const cell = floor(grid);
      const h = hash31(cell);
      If(h.greaterThan(0.90), () => {
        const at = normalize(cell.add(hash33(cell).mul(0.6).add(0.2)));
        const pixel = length(fwidth(dir));
        const size = max(float(0.0011), pixel.mul(0.75));
        const point = float(1.0).sub(smoothstep(size.mul(0.35), size, length(dir.sub(at))));
        const power = pow(fract(h.mul(417.3)), 7.0).mul(2.1).add(0.13);
        const twinkle = float(0.82).add(sin(uTime.mul(float(1.3).add(fract(h.mul(91.7)).mul(2.6))).add(h.mul(600.0))).mul(0.18));
        const mask = smoothstep(0.9988, 0.9980, sunDot).mul(smoothstep(0.03, 0.30, dir.y)).mul(smoothstep(0.14, 0.68, uNight)).mul(float(1.0).sub(uOvercast));
        const starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.86, 0.68), fract(h.mul(43.1)));
        col.addAssign(starTint.mul(point).mul(power).mul(twinkle).mul(mask));
      });
    });
    If(sunDot.greaterThan(0.9985).and(moon.greaterThan(0.001)), () => { // the moon: grey seas on it, darker toward its limb, and no star shines through
      const right = normalize(cross(vec3(0, 1, 0), sunDir)), top = cross(sunDir, right), R = 0.031;
      const m = vec2(dot(dir, right), dot(dir, top)).div(R), r2 = dot(m, m), seas = vnoise2(m.mul(1.55).add(3.7)).mul(0.65).add(vnoise2(m.mul(4.1).add(9.1)).mul(0.35));
      const face = vec3(1.0, 0.965, 0.89).mul(mix(float(1.0), float(0.56), smoothstep(0.47, 0.66, seas))).mul(float(1.0).sub(r2.mul(0.28))).mul(1.55);
      const edge = fwidth(r2).max(0.02);
      col.assign(mix(col, face, smoothstep(float(1.0).add(edge), float(1.0).sub(edge), r2).mul(moon).mul(float(1.0).sub(uOvercast.mul(0.85)))));
    });

    col.assign(clouds.over(col, dir));
    const overcastCol = mix(vec3(0.42, 0.49, 0.56), vec3(0.06, 0.10, 0.16), uNight);
    col.assign(mix(col, overcastCol, uOvercast.mul(0.42)));
    return col;
  })();

  return { material: mat, uniforms, clouds };
}

/** The sea's swell: [rad/m along x, along z, rad/s, phase, metres] of each wave. */
const SWELL = [[0.12, 0.04, 0.92, 0, 0.15], [-0.05, 0.16, -0.74, Math.PI / 2, 0.13], [0.09, -0.11, 1.24, 0, 0.08]];
/** How high the sea stands at (x, z), within 70 m of the middle: what floats there goes by it. */
export const seaLevel = (x, z, t) => SWELL.reduce((y, [kx, kz, w, ph, high]) => y + Math.sin(x * kx + z * kz + t * w + ph) * high, -4.15);

/** `shore`: how far each point of the sea is from the rocks ({ texture, uvAt }); open water without it. `clouds`: the sky's,
 * mirrored in it. */
export function createCoastalOceanNodeMaterial({ shore = null, clouds = null, posts = [] } = {}) {
  const waves = createSeaWaves(), land = { sun: null }; // land.sun: the light whose shadows fall on the sea, once it has drawn them
  const uPosts = posts.length ? uniformArray(posts.map((p) => new THREE.Vector4(...p))) : null;
  const uSea = uniform(new THREE.Color(0x0c344c));
  const uShallow = uniform(new THREE.Color(0x1e6b6e));
  const uSky = uniform(new THREE.Color(0x0b1628));
  const uHaze = uniform(new THREE.Color(0x1f3652));
  const uSunDir = uniform(new THREE.Vector3(0.5, 0.3, -0.7).normalize());
  const uSunTint = uniform(new THREE.Color(0xffb570));
  const uNight = uniform(0.4);
  const uOvercast = uniform(0.0);
  const uTime = uniform(0.0);
  const uAuroraBoost = uniform(0.0);

  const uniforms = { uSea, uShallow, uSky, uHaze, uSunDir, uSunTint, uNight, uOvercast, uTime, uAuroraBoost };
  const mat = new THREE.MeshBasicNodeMaterial({
    name: 'M_Sanctuary_CoastalOcean_TSL',
  });

  mat.positionNode = Fn(() => {
    const wp = positionWorld;
    const swell = SWELL.map(([x, z, w, ph, high]) => sin(wp.x.mul(x).add(wp.z.mul(z)).add(uTime.mul(w)).add(ph)).mul(high)).reduce((a, b) => a.add(b));
    const near = float(1.0).sub(smoothstep(70.0, 240.0, length(wp.xz))); // the horizon is a straight line
    return positionLocal.add(vec3(0.0, swell.mul(near), 0.0));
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

    // The sea's own chop, stronger under the gusts that wander across the bay.
    const pixel = length(fwidth(xz)).add(0.0001);
    const n2 = vnoise2(xz.mul(1.15).sub(vec2(uTime.mul(0.62), uTime.mul(0.51))));
    const gust = vnoise2(xz.mul(0.035).add(vec2(uTime.mul(0.05), uTime.mul(0.03)))).mul(0.75).add(vnoise2(xz.mul(0.011)).mul(0.5)).add(0.42).toVar();
    const chop = waves.slopes(xz).toVar();
    const slope = vec2(dx, dz).add(chop.xy.mul(gust)).toVar();
    const N = normalize(vec3(slope.x.negate(), 1.0, slope.y.negate()));
    const rough = chop.w.mul(gust).mul(gust).toVar(), spread = rough.sqrt().toVar();

    const stone = shore ? texture(shore.texture, shore.uvAt(xz)).r.toVar() : float(40.0);
    const sd = stone.add(vnoise2(xz.mul(0.28)).sub(0.5).mul(0.9)).toVar();

    const shallowBand = float(1.0).sub(smoothstep(0.0, 11.0, max(0.0, sd))).toVar();
    // what comes back up out of the water: next to nothing from the deep, more off the island's shelf; less under a low sun
    const lit = smoothstep(-0.1, 0.6, uSunDir.y).mul(0.82).add(0.18).toVar();
    const shelf = uShallow.mul(lit).toVar();
    // under the pier and the arches little light goes in, and little comes back
    const open = shore ? share(skyAt(wp, vec3(0, 1, 0), 0.5), vec3(0, 1, 0)).toVar() : float(1), sunny = float(1).toVar();
    if (land.sun?.shadow.map) {
      const inSun = lightShadowMatrix(land.sun).mul(vec4(wp.add(vec3(chop.x, 0, chop.y).mul(0.9)), 1)).xyz.toVar(), within = step(abs(inSun.x.sub(0.5)).max(abs(inSun.y.sub(0.5))), 0.499).mul(step(inSun.z, 1));
      sunny.assign(mix(float(1), texture(land.sun.shadow.map.depthTexture, vec2(inSun.x, inSun.y.oneMinus())).compare(inSun.z).r, within));
    }
    shelf.mulAssign(sunny.mul(0.62).add(0.38).mul(open.mul(0.85).add(0.15)));
    // the bed shows through: weed and rock in dark patches on pale sand, wandering as the surface tilts
    If(shallowBand.greaterThan(0), () => {
      const bedAt = xz.sub(V.xz.div(max(V.y, 0.3)).mul(0.9)).add(slope.mul(0.8)), weed = smoothstep(0.42, 0.62, vnoise2(bedAt.mul(0.42)).mul(0.65).add(vnoise2(bedAt.mul(1.35)).mul(0.35))).mul(smoothstep(0.12, 0.5, V.y));
      shelf.mulAssign(mix(vec3(1), vec3(0.30, 0.36, 0.40), weed.mul(shallowBand)));
    });
    const waterCol = mix(uSea.mul(vec3(1.2, 0.60, 0.42)).mul(lit).mul(open.mul(0.7).add(0.3)).add(vec3(0.001, 0.003, 0.004)), shelf, shallowBand.mul(0.36)).toVar();

    const crest = smoothstep(0.08, 0.34, wp.y.add(4.15));
    waterCol.addAssign(shelf.mul(crest).mul(float(0.14).sub(uNight.mul(0.06))));

    // a facet turned from the eye is hidden behind the wave before it: what shows leans back into sight
    const nv = dot(N, V), facing = min(nv.add(sqrt(nv.mul(nv).add(0.010))).mul(0.5), 1);
    // a rough sea turns its facets to the eye: it never quite becomes a mirror toward the horizon
    const fresnel = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(facing), exp(spread.mul(-2.69)).mul(5.0))).div(pow(spread, 1.5).mul(22.7).add(1.0))).toVar();
    // under a low sun the near sea is dark and the far sea takes the sky's fire: the sky's rim is by far the brightest thing there is
    const low = float(1).sub(smoothstep(0.04, 0.42, uSunDir.y)).mul(float(1).sub(uNight.mul(uNight).mul(0.95))).toVar();
    fresnel.assign(min(fresnel.mul(low.mul(1.9).add(1)), 0.92));
    // (nor does a facet that leans too far mirror the horizon's bright rim: it shows the wave in front, so the look-up eases off)
    const ry = reflect(V.negate(), N).y, up = ry.add(sqrt(ry.mul(ry).add(0.05))).mul(0.5).add(spread.mul(0.55)).toVar();
    const RN = reflect(V.negate(), N).toVar(), reflCol = clearSky(uniforms, normalize(vec3(RN.x, up.add(0.03), RN.z))).mul(mix(0.92, 0.72, uNight)).toVar();
    reflCol.assign(mix(reflCol, uHaze, float(0.16).mul(float(1.0).sub(uNight)))); // the thin streaks high up, blurred together
    // (at dusk the waves lean every which way, and most of what they find is the glow along the horizon)
    reflCol.assign(mix(reflCol, hazeToward(uniforms, normalize(vec3(RN.x, 0.05, RN.z))).mul(1.1), low.mul(0.52)));
    if (clouds) {
      const R = reflect(V.negate(), N);
      reflCol.assign(mix(reflCol, clouds.over(reflCol, normalize(vec3(R.x, up.add(0.03), R.z)), float(1).sub(smoothstep(0.05, 0.55, length(R.xz))).mul(3.5).add(5.5)), 0.85));
    }
    reflCol.mulAssign(open.mul(0.9).add(0.1));
    // a rock stands on its own dark image, which the chop breaks up; and where it goes under, its foot shades the water
    if (shore) If(stone.lessThan(4), () => {
      const R = reflect(V.negate(), N).toVar(), flat = length(R.xz).max(1e-3), to = R.xz.div(flat), climb = R.y.max(0.02).div(flat), seen = float(0).toVar();
      for (const far of [0.25, 0.6, 1.1, 1.9, 3.0]) seen.assign(max(seen, float(1).sub(smoothstep(0.02, 0.32, texture(shore.texture, shore.uvAt(xz.add(to.mul(far)))).level(0).r)).mul(float(1).sub(smoothstep(0.45, 1.15, climb.mul(far))))));
      reflCol.assign(mix(reflCol, vec3(0.085, 0.080, 0.072).mul(uSky.r.add(uSky.g).add(uSky.b).mul(0.5)), seen.mul(0.85)));
      waterCol.mulAssign(float(1).sub(float(1).sub(smoothstep(0.0, 0.55, stone)).mul(0.55)));
    });
    // light coming up through the back of a wave
    waterCol.addAssign(shelf.mul(clamp(chop.z.mul(0.16).add(0.04), 0.0, 0.3)).mul(mix(0.55, 0.12, uNight)));
    waterCol.assign(mix(waterCol, reflCol, fresnel.div(fresnel.mul(0.35).add(1.0))));

    const L = normalize(uSunDir);
    const H = normalize(L.add(V));
    const h2 = max(dot(N, H), 0.05).pow(2.0), lobe = rough.mul(0.5).add(0.0020);
    const glitter = exp(float(1.0).sub(h2).div(h2).div(lobe.mul(-2.0))).mul(float(0.0040).div(lobe)).mul(n2.mul(0.7).add(0.6));
    const sheen = pow(max(dot(N, H), 0.0), 60.0).mul(0.07);
    waterCol.addAssign(uSunTint.mul(mix(vec3(1), vec3(0.95, 0.56, 0.24), low.mul(uNight.oneMinus()))).mul(sunny).mul(glitter.add(sheen)).mul(float(1.0).sub(uNight.mul(0.32))).mul(float(1.0).sub(uOvercast.mul(0.72))));

    const seaAurora = smoothstep(0.38, 0.80, uNight).mul(float(0.08).add(uAuroraBoost.mul(0.8))).mul(float(1.0).sub(uOvercast.mul(0.75)));
    If(seaAurora.greaterThan(0.02), () => {
      const aTint = vec3(0.05, 0.60, 0.40).mul(vnoise2(xz.mul(vec2(0.011, 0.004)).add(uTime.mul(0.02)))); // a breath of green, wide and slow: the sea is far too rough to show the curtains
      waterCol.addAssign(aTint.mul(fresnel).mul(seaAurora).mul(0.22));
    });

    // The pier's lantern: its light on the water (W/m2 on a flat patch), thrown back by the facets that happen to face it.
    const toLamp = vec3(-2.62, -0.05, 22.46).sub(wp), lampD2 = dot(toLamp, toLamp), lampL = toLamp.div(lampD2.sqrt());
    const lamplight = vec3(1.0, 0.515, 0.107).mul(uNight.mul(20.0)).mul(max(dot(N, lampL), 0.0)).div(lampD2).toVar();
    const lampH = normalize(lampL.add(V)), lh2 = max(dot(N, lampH), 0.05).pow(2.0), facets = lobe.mul(2.0);
    const lampF = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(clamp(dot(V, lampH), 0.0, 1.0)), 5.0)));
    waterCol.addAssign(lamplight.mul(exp(float(1.0).sub(lh2).div(lh2).div(facets.negate())).div(facets.mul(lh2).mul(lh2).mul(Math.PI))).mul(lampF).div(max(facing, 0.12).mul(4.0)));
    waterCol.addAssign(shelf.mul(lamplight).mul(shallowBand.mul(0.8).add(0.2).div(Math.PI)));

    // Broken water round the rock. Waves run in and break one after another; each leaves its foam behind it, which opens into
    // a net of holes and thins away before the next one comes. At the stone itself the water never quite clears.
    const reach = float(1.0).sub(smoothstep(0.3, 5.6, sd)).toVar();
    const wash = vec2(sin(uTime.mul(0.72).add(xz.y.mul(0.5))), cos(uTime.mul(0.61).add(xz.x.mul(0.5)))).mul(0.16); // it is dragged to and fro as it goes
    const f1 = waves.foam(xz.add(wash).add(slope.mul(0.5)).add(uTime.mul(0.05))), f2 = waves.foam(vec2(xz.x.mul(0.62).sub(xz.y.mul(0.78)), xz.x.mul(0.78).add(xz.y.mul(0.62))).mul(1.73).sub(wash.mul(1.3)).add(slope.mul(0.4)));
    const lasting = f1.r.mul(0.62).add(f2.r.mul(0.38)).toVar(), bubbles = f1.g.mul(0.5).add(f2.g.mul(0.5)), torn = lasting.sub(0.5);
    const foam = float(0).toVar(), thick = float(0).toVar();
    If(sd.lessThan(5.7), () => { // (further out there is none)
      const beat = fract(sd.mul(0.27).add(uTime.mul(0.115)).add(vnoise2(xz.mul(0.17)).mul(1.9)).add(vnoise2(xz.mul(0.9)).mul(0.22)).add(torn.mul(0.16))).toVar(); // 0 as a wave passes, 1 just before the next
      const spent = exp(beat.mul(-2.6)).mul(smoothstep(0.0, 0.10, beat)).toVar();
      const collar = float(1.0).sub(smoothstep(0.0, 0.85, min(sd, stone.add(0.12)).add(sin(uTime.mul(0.9).add(vnoise2(xz.mul(0.5)).mul(6.0))).mul(0.22)))).toVar();
      const much = reach.mul(spent.mul(0.70).add(0.20)).mul(vnoise2(xz.mul(0.23).add(3.7)).mul(0.9).add(0.55)).add(collar.mul(0.42)).toVar();
      foam.assign(smoothstep(0.0, 0.34, lasting.sub(float(0.94).sub(much))).mul(smoothstep(0.0, 0.05, much))); thick.assign(smoothstep(0.12, 0.55, lasting.sub(float(0.94).sub(much))));
      // under and round it the water is pale with the air beaten into it
      waterCol.addAssign(shelf.mul(smoothstep(0.10, 0.80, much)).mul(lasting.mul(0.9).add(0.12)).mul(0.62));
    });
    const foamCol = mix(vec3(0.84, 0.92, 0.94), uHaze.mul(0.34).add(0.02), uNight.mul(0.92)).mul(mix(0.62, 1.0, thick)).mul(bubbles.mul(0.34).add(0.78)).mul(dot(N, L).mul(0.35).add(0.72).min(1.0)).mul(sunny.mul(0.5).add(0.5)).mul(open.mul(0.92).add(0.08)).add(lamplight.mul(0.8 / Math.PI));
    waterCol.assign(mix(waterCol, foamCol, clamp(foam.mul(thick.mul(0.34).add(0.58)).mul(open.mul(0.5).add(0.5)), 0.0, 0.93)));

    // the pier's piles standing in it: each mirrored in broken pieces toward the eye, dark where it goes on below, a lap of
    // foam about it that the swell lifts and lets go
    if (uPosts) If(wp.x.sub(-3.8).abs().lessThan(4.5).and(wp.z.greaterThan(18.5)).and(wp.z.lessThan(27.5)), () => {
      const toEye = V.xz.div(length(V.xz).max(1e-3)), stand = float(0).toVar(), lap = float(0).toVar();
      Loop(posts.length, ({ i }) => {
        const post = uPosts.element(i), d = xz.sub(post.xy.add(vec2(post.w.mul(wp.y.add(4.15)), 0))), near = dot(d, toEye), aside = d.x.mul(toEye.y).sub(d.y.mul(toEye.x)).add(chop.x.sub(chop.y).mul(near.mul(0.55).add(0.12)));
        stand.assign(max(stand, float(1).sub(smoothstep(post.z.mul(0.85), post.z.mul(1.25).add(near.max(0).mul(0.03)), abs(aside))).mul(smoothstep(-0.02, 0.02, near)).mul(float(1).sub(smoothstep(0.3, 2.6, near)))));
        const ring = length(d).sub(post.z), beat = sin(uTime.mul(1.5).add(post.x.mul(3)).add(post.y)).mul(0.5).add(0.5), ragged = vnoise2(xz.mul(13).add(uTime.mul(0.5))).mul(0.10);
        lap.assign(max(lap, float(1).sub(smoothstep(0.0, 0.035, ring.sub(ragged).abs())).mul(0.75).add(float(1).sub(smoothstep(0.0, 0.05, ring.sub(ragged).sub(beat.mul(0.16)).sub(0.10).abs())).mul(beat.oneMinus()).mul(0.5))));
      });
      waterCol.mulAssign(float(1).sub(stand.mul(0.80)));
      waterCol.assign(mix(waterCol, foamCol, lap.mul(0.62).mul(smoothstep(0.25, 0.6, lasting))));
    });

    const camDist = length(xz.sub(vec2(cameraPosition.x, cameraPosition.z)));
    const fogF = smoothstep(mix(90.0, 42.0, uOvercast), mix(380.0, 195.0, uOvercast), camDist).mul(mix(0.74, 1.0, uOvercast));
    waterCol.assign(mix(waterCol, hazeToward(uniforms, V.negate()), fogF));

    return waterCol;
  })();

  return { material: mat, uniforms, waves, land };
}
