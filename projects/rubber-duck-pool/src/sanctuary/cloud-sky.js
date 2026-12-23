// The sky's clouds: heaps with flat bases and billowing tops, lit by the sun through their own depth. They are marched into
// a picture of the whole sky, a few strips of it each frame and only when the light or the weather has changed, so they cost
// next to nothing however much of the screen is sky. The dome shows the picture; the sea mirrors it.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, asin, atan, clamp, cos, dot, exp, float, floor, fract, max, min, mix, pow, screenCoordinate, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { plainNoise as noise } from './noise.js';

const WIDE = 4096, HIGH = 1024, STRIPS = 128, STEPS = 230;
const BASE = 0.9, DEEP = 1.7, FAR = 34; // km: how high the bases lie, how tall a heap may grow, where the haze has all of it
const BEND = 1.6; // the picture's rows crowd toward the horizon
const THICK = 15; // light lost per km inside a cloud

/** The haze low in the sky along `dir`: under a low sun it burns on the sun's side only, and turns to a dusty blue-mauve
 * the further one looks away from it. */
export const hazeToward = ({ uSky, uHaze, uSunDir, uNight }, dir) => {
  const low = clamp(float(1).sub(uSunDir.y.mul(2.1)), 0, 1).mul(float(1).sub(uNight));
  const side = dot(dir.xz.div(dir.xz.length().max(1e-4)), uSunDir.xz.div(uSunDir.xz.length().max(1e-4))).mul(0.5).add(0.5).clamp(0, 1);
  return mix(uHaze, mix(uSky, uHaze, 0.27).mul(vec3(0.98, 0.84, 1.10)), low.mul(float(1).sub(pow(side, 2.2))));
};

/** { uniforms, over(behind, dir, level), update(renderer, time, delta) } */
export function createCloudSky() {
  const target = () => {
    const t = new THREE.RenderTarget(WIDE, HIGH, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    t.texture.colorSpace = THREE.NoColorSpace;
    t.scissorTest = true;
    return t;
  };
  const targets = [target(), target()];
  const uniforms = {
    uSky: uniform(new THREE.Color(0x0b1628)), uHaze: uniform(new THREE.Color(0x1f3652)), uSunTint: uniform(new THREE.Color(0xffb570)),
    uSunDir: uniform(new THREE.Vector3(0.5, 0.3, -0.7).normalize()), uNight: uniform(0.4), uOvercast: uniform(0),
  };
  const uLight = uniform(new THREE.Vector3(0, 1, 0)), uCover = uniform(0), uTurn = uniform(0), uShown = uniform(0);

  // how far inside a cloud a point (km) lies, about 5 to the km, below 0 outside; `fine` adds the small billows, the finest where
  // they are near enough to be seen
  const inside = (fine) => Fn(([p, off]) => {
    const h = p.y.sub(BASE).div(DEEP).toVar(), flat = vec3(p.x, 0, p.z);
    const mass = noise(flat.mul(0.19).add(vec3(3.1, 0.5, 7.7))).mul(0.95).add(noise(flat.mul(0.47).add(vec3(1.7, 4.5, 2.9))).mul(0.50));
    const body = mass.sub(mix(float(0.27), float(-0.55), uCover)).mul(1.9).sub(h.mul(1.05)).toVar();
    If(body.greaterThan(-0.55).and(h.greaterThan(0)).and(h.lessThan(1)), () => {
      const billow = (k, seed) => float(0.62).sub(abs(noise(p.mul(k).add(seed))).mul(2));
      const puffs = billow(1.05, 1.3).mul(0.50).add(billow(2.3, 5.9).mul(0.30)).add(billow(5.1, 9.2).mul(0.17)).toVar();
      if (fine) puffs.addAssign(billow(11.3, 2.4).mul(0.090).add(billow(24, 7.1).mul(0.052)).add(billow(53, 3.7).mul(0.030).mul(float(1).sub(smoothstep(3, 9, off)))));
      body.addAssign(puffs.mul(smoothstep(0, 0.22, h).mul(0.75).add(0.25)));
      body.assign(min(body, h.sub(0.004).mul(6)));
    }).Else(() => { body.assign(min(body, -0.3)); });
    return body;
  });
  const deepIn = inside(true), roughly = inside(false), packed = (body) => clamp(body.mul(7), 0, 1), rough = (p) => packed(roughly(p, float(9)));

  const material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => {
    const turn = uv().x.sub(0.5).mul(Math.PI * 2), rise = pow(uv().y, BEND).mul(Math.PI / 2);
    const dir = vec3(cos(turn).mul(cos(rise)), sin(rise), sin(turn).mul(cos(rise))).toVar();
    const from = float(BASE).div(max(dir.y, 0.012)).toVar(), to = float(BASE + DEEP).div(max(dir.y, 0.012)).min(FAR + 8);
    const least = max(to.sub(from).div(STEPS * 0.8), 0.011).toVar();
    // every ray sets out at its own part of a step, or the steps show as level lines through the far heaps
    const at = from.add(least.mul(fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)))).toVar();
    const left = float(1).toVar(), sunlit = float(0).toVar(), skylit = float(0).toVar();
    If(from.lessThan(FAR), () => {
      Loop(STEPS, () => {
        const p = dir.mul(at).toVar(), body = deepIn(p, at).toVar(), here = packed(body).toVar(), step = clamp(body.mul(-0.16), least, 0.22).toVar();
        If(here.greaterThan(0.01), () => {
          const over = float(0).toVar();
          let run = 0;
          for (const s of [0.05, 0.09, 0.16, 0.28, 0.5]) { over.addAssign(rough(p.add(uLight.mul(run + s / 2))).mul(s)); run += s; }
          // light finds its way round: what the straight path loses, scattering brings back in part
          const reach = exp(over.mul(-THICK)).mul(0.72).add(exp(over.mul(-THICK * 0.16)).mul(0.28));
          const took = left.mul(float(1).sub(exp(here.mul(step).mul(-THICK)))).toVar();
          sunlit.addAssign(took.mul(reach));
          skylit.addAssign(took.mul(smoothstep(-0.05, 0.75, p.y.sub(BASE).div(DEEP)).mul(0.68).add(0.32)));
          left.subAssign(took);
        });
        at.addAssign(step);
        If(left.lessThan(0.01).or(at.greaterThan(to)), () => { Break(); });
      });
    });
    return vec4(sunlit, skylit, 0, float(1).sub(left));
  })();
  const quad = new THREE.QuadMesh(material);

  // read smooth across its dots (a cubic B-spline in four taps): close up, a straight reading shows them as rows of dashes
  const smoothly = (picture, at) => {
    const size = vec2(WIDE, HIGH), p = at.mul(size).sub(0.5), i = floor(p), f = fract(p), g = float(1).sub(f);
    const w0 = g.mul(g).mul(g).div(6), w1 = f.mul(f).mul(f.mul(0.5).sub(1)).add(2 / 3), w3 = f.mul(f).mul(f).div(6), w2 = float(1).sub(w0).sub(w1).sub(w3);
    const a = w0.add(w1), b = w2.add(w3), lo = i.sub(0.5).add(w1.div(a)).div(size), hi = i.add(1.5).add(w3.div(b)).div(size), tap = (x, y) => texture(picture, vec2(x, y)).level(0);
    return tap(lo.x, lo.y).mul(a.x).add(tap(hi.x, lo.y).mul(b.x)).mul(a.y).add(tap(lo.x, hi.y).mul(a.x).add(tap(hi.x, hi.y).mul(b.x)).mul(b.y));
  };
  /** The clouds in front of `behind`, looking along `dir`; `level` blurs them (each one halves the detail). */
  const over = (behind, dir, level = 0) => Fn(() => {
    const at = vec2(atan(dir.z, dir.x).add(uTurn).div(Math.PI * 2).add(0.5), pow(asin(clamp(dir.y, 0, 1)).div(Math.PI / 2), 1 / BEND));
    const read = (t) => (level === 0 ? smoothly(t.texture, at) : texture(t.texture, at).level(level)), seen = mix(read(targets[0]), read(targets[1]), uShown).toVar();
    const { uSky, uSunTint, uSunDir, uNight, uOvercast } = uniforms, uHaze = hazeToward(uniforms, dir).toVar();
    const toSun = max(dot(dir, uSunDir), 0), low = clamp(float(1).sub(abs(uSunDir.y).mul(2.1)), 0, 1);
    const sun = mix(vec3(1.16, 1.13, 1.08), max(uSunTint.mul(1.45), vec3(1.62, 0.70, 0.33).mul(float(1).sub(uNight.mul(0.8)))), low.mul(0.85)).mul(float(1).sub(uOvercast.mul(0.55)));
    const shade = mix(uHaze, uSky, mix(0.55, 0.80, low)).mul(mix(0.60, 0.66, low)); // at sundown slate, not the brown of apricot and blue
    // thin edges toward the sun light up
    const lining = pow(toSun, 9).mul(float(1).sub(seen.w)).mul(seen.w).mul(2.2);
    const day = sun.mul(seen.x).add(shade.mul(seen.y)).add(uSunTint.mul(lining));
    const night = uHaze.mul(seen.x.mul(1.05).add(seen.y.mul(0.40))).add(vec3(0.010, 0.015, 0.026).mul(seen.w));
    const clear = exp(float(-BASE / 15).div(max(dir.y, 0.012))); // far heaps sink into the haze
    return behind.mul(float(1).sub(seen.w)).add(mix(uHaze.mul(seen.w), mix(day, night, uNight), clear));
  })();

  const light = new THREE.Vector3(), marched = new THREE.Vector3();
  let strip = -1, shown = 0, rate = 32, cover = -1;
  return {
    uniforms, over,
    update(renderer, t, dt) {
      uTurn.value = t * 0.0006;
      if (uShown.value !== shown) { uShown.value += Math.sign(shown - uShown.value) * Math.min(dt / 0.6, Math.abs(shown - uShown.value)); return; }
      const c = Math.cos(uTurn.value), s = Math.sin(uTurn.value), sun = uniforms.uSunDir.value;
      light.set(sun.x * c - sun.z * s, sun.y, sun.x * s + sun.z * c);
      const jumped = light.angleTo(marched) > 0.06 || Math.abs(uniforms.uOvercast.value - cover) > 0.12;
      if (strip < 0 || jumped) {
        if (!jumped && light.angleTo(marched) < 0.012 && Math.abs(uniforms.uOvercast.value - cover) < 0.02) return;
        if (cover >= 0) rate = jumped ? 6 : 1;
        strip = 0; marched.copy(light); uLight.value.copy(light); uCover.value = cover = uniforms.uOvercast.value;
      }
      const to = targets[1 - shown], w = WIDE / STRIPS, n = Math.min(rate, STRIPS - strip), auto = renderer.autoClear, was = renderer.getRenderTarget();
      to.scissor.set(strip * w, 0, n * w, HIGH);
      to.texture.mipmapsAutoUpdate = strip + n === STRIPS;
      renderer.autoClear = false;
      renderer.setRenderTarget(to); quad.render(renderer); renderer.setRenderTarget(was);
      renderer.autoClear = auto;
      strip += n;
      if (strip === STRIPS) { strip = -1; shown = 1 - shown; if (rate === 32) uShown.value = shown; } // the first picture is not faded in
    },
    dispose() { for (const t of targets) t.dispose(); material.dispose(); },
  };
}
