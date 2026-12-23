// The open sea's surface: one repeating patch of many small waves, drawn each frame as slopes. The sea reads it twice, turned
// and scaled apart, so the repeat is not seen. The patch keeps the mean of the slopes and of their squares down its mip
// chain, so waves finer than a pixel do not flicker or vanish: they turn into roughness.
import * as THREE from 'three/webgpu';
import { Fn, clamp, cos, dot, float, floor, fract, max, min, mix, mod, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec4 } from 'three/tsl';

const TILE = 36, SIZE = 512, COUNT = 56, WIND = 0.75;

/** { kx, kz, s, ph, w }: wave vector (rad/m, whole waves across the patch), slope, phase, speed (rad/s), long to short. */
export const SEA_WAVES = Array.from({ length: COUNT }, (_, i) => {
  const share = (i + 0.5) / COUNT, n = TILE / (17 * (0.42 / 17) ** share); // seventeen metres down to forty centimetres
  // the swell comes with the wind, the chop from all about it
  const angle = WIND + (0.5 + 0.9 * share) * Math.asin(2 * ((i * 0.6180339887) % 1) - 1);
  const kx = (Math.round(Math.cos(angle) * n) * 2 * Math.PI) / TILE, kz = (Math.round(Math.sin(angle) * n) * 2 * Math.PI) / TILE;
  return { kx, kz, s: 0.027 * (0.6 + 0.8 * ((i * 0.7548776662) % 1)), ph: (i * 2.399963) % (2 * Math.PI), w: Math.sqrt(9.8 * Math.hypot(kx, kz)) };
});

const FOAM = 5.5; // metres of foam in one patch
/** Foam, drawn once: how long it lasts at each spot as it thins out (r: the walls between its holes go last, the holes
 * open first) and the domes of its bubbles (g). One repeating patch. */
function foamPatch() {
  const target = new THREE.RenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  target.texture.anisotropy = 8;
  const pick = (c, k) => fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))).add(k)).mul(4358.5453));
  // the walls between the cells of a net `n` cells wide, then the distance to the nearest cell's middle
  const net = (p, n, k) => {
    const q = p.mul(n), i = floor(q), f = fract(q), a = float(9).toVar(), b = float(9).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const at = vec2(x, y), d = at.add(pick(mod(i.add(at), n), k).mul(0.9).add(0.05)).sub(f), r = d.dot(d).toVar(); b.assign(min(b, max(a, r))); a.assign(min(a, r)); }
    return vec2(sqrt(b).sub(sqrt(a)), sqrt(a));
  };
  const cloud = (p, n, k) => { const q = p.mul(n), i = floor(q), f = fract(q), u = f.mul(f).mul(f.mul(-2).add(3)), at = (x, y) => pick(mod(i.add(vec2(x, y)), n), k).x; return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y); };
  const material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => {
    const p = uv().toVar();
    p.addAssign(vec2(cloud(p, 5, 1), cloud(p, 5, 7)).sub(0.5).mul(0.11)); p.addAssign(vec2(cloud(p, 14, 3), cloud(p, 14, 9)).sub(0.5).mul(0.035)); p.addAssign(vec2(cloud(p, 41, 4), cloud(p, 41, 5)).sub(0.5).mul(0.010));
    const wall = (n, k, w) => float(1).sub(clamp(net(p, n, k).x.div(w), 0, 1));
    const lace = wall(9, 2, 0.42).mul(0.46).add(wall(23, 5, 0.50).mul(0.32)).add(wall(58, 8, 0.6).mul(0.22));
    const patches = cloud(p, 4, 11).mul(0.6).add(cloud(p, 11, 12).mul(0.4)), fine = net(uv(), 120, 6).y, finer = net(uv(), 230, 13).y;
    return vec4(clamp(lace.mul(0.78).add(patches.mul(0.44)).sub(0.06), 0, 1), float(1).sub(smoothstep(0.1, 0.75, fine)).mul(0.6).add(float(1).sub(smoothstep(0.1, 0.75, finer)).mul(0.4)), 0, 1);
  })();
  return { target, quad: new THREE.QuadMesh(material) };
}

/** { slopes(xz), foam(xz), update(renderer, time) }: slopes() gives vec4(slope x, slope z, crest height -1..1, how rough it is below a pixel); foam() the patch of foam at xz. */
export function createSeaWaves() {
  const target = new THREE.RenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  target.texture.anisotropy = 16;
  const time = uniform(0);
  const material = new THREE.NodeMaterial();
  material.fragmentNode = Fn(() => {
    const p = uv().mul(TILE), g = vec2(0).toVar(), h = float(0).toVar();
    for (const w of SEA_WAVES) {
      const a = p.x.mul(w.kx).add(p.y.mul(w.kz)).sub(time.mul(w.w)).add(w.ph).toVar();
      const crest = cos(a.sub(sin(a).mul(0.3))); // the crests are narrower than the troughs
      g.addAssign(vec2(w.kx, w.kz).mul(crest.mul(w.s / Math.hypot(w.kx, w.kz))));
      h.addAssign(sin(a).mul(w.s / Math.hypot(w.kx, w.kz)));
    }
    return vec4(g, h.mul(3.2), g.dot(g));
  })();
  const quad = new THREE.QuadMesh(material);
  const froth = foamPatch();
  let drawn = false;

  const [c, s] = [Math.cos(0.7), Math.sin(0.7)], WIDE = 1 / (TILE * 1.618);
  return {
    texture: target.texture,
    foam: (xz) => texture(froth.target.texture, xz.div(FOAM)),
    slopes: Fn(([xz]) => {
      const a = texture(target.texture, xz.div(TILE));
      const b = texture(target.texture, vec2(xz.x.mul(c).sub(xz.y.mul(s)), xz.x.mul(s).add(xz.y.mul(c))).mul(WIDE).add(0.37));
      const back = vec2(b.x.mul(c).add(b.y.mul(s)), b.y.mul(c).sub(b.x.mul(s)));
      // and once more, small: the ripples riding on the waves, seen only close by
      const d = texture(target.texture, vec2(xz.x.mul(c).add(xz.y.mul(s)), xz.y.mul(c).sub(xz.x.mul(s))).div(TILE * 0.27).add(0.61));
      const small = vec2(d.x.mul(c).sub(d.y.mul(s)), d.x.mul(s).add(d.y.mul(c)));
      // the last wrinkles the wind draws, a few centimetres long: they break the sun's image into sparks
      const e = texture(target.texture, xz.div(TILE * 0.071).add(0.23));
      const left = (q, share) => q.w.sub(q.xy.dot(q.xy)).mul(share); // what the mips have averaged away
      return vec4(a.xy.mul(0.70).add(back.mul(0.62)).add(small.mul(0.36)).add(e.xy.mul(0.32)), a.z.mul(0.6).add(b.z.mul(0.5)), left(a, 0.49).add(left(b, 0.38)).add(left(d, 0.13)).add(left(e, 0.102)).max(0));
    }),
    update(renderer, t) {
      time.value = t;
      const before = renderer.getRenderTarget();
      if (!drawn) { drawn = true; renderer.setRenderTarget(froth.target); froth.quad.render(renderer); }
      renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(before);
    },
    dispose() { target.dispose(); froth.target.dispose(); },
  };
}
