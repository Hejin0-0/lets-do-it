// The pools' waves and the light they throw on the tiles. The water's surface is a sum of small waves; light crossing it
// bends by the wave's slope and lands on the floor shifted, so an even grid of grains of light, each moved to where it lands
// and added up, is the caustic net itself: bright where the surface focuses. The net is one repeating texture,
// redrawn each frame, that every tile under the waterline reads.
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uniform, texture, varying, positionGeometry, positionWorld, instanceIndex, materialEmissive, output,
  sin, cos, dot, max, mix, step, smoothstep,
} from 'three/tsl';

/** The alpha an opaque material of the pool's bed writes, so the water can tell the bed from what stands before it. */
export const UNDER_WATER = 0.5;

/** Metres one caustic texture covers before it repeats; every wave fits it a whole number of times. */
const TILE = 4;
const SIZE = 512, GRID = 360, MARGIN = 0.1, DEPTH = 1;
/** Radius of one grain of light on the floor, metres. */
const GRAIN = 0.03;

/** The surface: { kx, kz, a, ph, w } wave vector (rad/m), height (m), phase, speed (rad/s), short to long. */
export const POOL_WAVES = Array.from({ length: 12 }, (_, i) => {
  const length = 0.45 * (1.5 / 0.45) ** (i / 11), angle = i * 2.399963 + 0.35 * Math.sin(i * 12.9), n = TILE / length;
  const kx = Math.round(Math.cos(angle) * n), kz = Math.round(Math.sin(angle) * n), k = (Math.hypot(kx, kz) * 2 * Math.PI) / TILE;
  const slope = 0.072 * (0.75 + 0.5 * Math.abs(Math.sin(i * 7.7)));
  return { kx: (kx * 2 * Math.PI) / TILE, kz: (kz * 2 * Math.PI) / TILE, a: slope / k, ph: (i * 1.7) % 6.28, w: 0.55 * Math.sqrt(9.8 * k) };
});

/** The surface's slope (dh/dx, dh/dz) at world (x, z) and time t. */
export const poolSlope = Fn(([p, t]) => {
  let g = vec2(0);
  for (const w of POOL_WAVES) g = g.add(vec2(w.kx, w.kz).mul(cos(p.x.mul(w.kx).add(p.y.mul(w.kz)).add(w.ph).add(t.mul(w.w))).mul(w.a)));
  return g;
}).setLayout({ name: 'poolSlope', type: 'vec2', inputs: [{ name: 'p', type: 'vec2' }, { name: 't', type: 'float' }] });

/** { texture, shine(), update(renderer, time, dl), light(root) }: light() gives the pool's tiles in a scene the moving net,
 * shine() is the node that does it, for anything else under water. */
export function createPoolLight() {
  const target = new THREE.RenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  target.texture.anisotropy = 8;
  const time = uniform(0), night = uniform(0), dull = uniform(0), lean = uniform(new THREE.Vector2()), sun = uniform(new THREE.Vector3(0, 1, 0));

  // every grain of the grid carries the same light and lands as a small soft disc: the sun is a disc, not a point
  const across = TILE * (1 + 2 * MARGIN), gap = across / GRID;
  const material = new THREE.MeshBasicNodeMaterial({ blending: THREE.AdditiveBlending, premultipliedAlpha: true, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide });
  const disc = varying(positionGeometry.xy);
  material.vertexNode = Fn(() => {
    const from = vec2(float(instanceIndex.mod(GRID)), float(instanceIndex.div(GRID))).add(0.5).mul(gap).sub(TILE * MARGIN);
    return vec4(from.sub(poolSlope(from, time).mul(DEPTH)).add(positionGeometry.xy.mul(GRAIN)).div(TILE).mul(2).sub(1), 0, 1);
  })();
  material.colorNode = vec4(max(float(1).sub(dot(disc, disc)), 0).pow(2).mul((gap * gap * 3) / (Math.PI * GRAIN * GRAIN)), 0, 0, 1);
  const grain = new THREE.InstancedBufferGeometry();
  grain.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 0, -Math.sqrt(3), -1, 0, Math.sqrt(3), -1, 0], 3));
  grain.instanceCount = GRID * GRID;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.background = new THREE.Color(0);
  const mesh = new THREE.Mesh(grain, material);
  mesh.frustumCulled = false; scene.add(mesh);

  /** How much brighter than even light a point of the pool is: 1 above the water, the net's light below it. */
  const level = mix(float(-0.1), float(-2.18), step(6, positionWorld.z)), sunk = level.sub(positionWorld.y);
  const net = Fn(([base, gain]) => {
    const p = positionWorld, depth = sunk;
    const at = p.xz.add(lean.mul(depth));
    // two readings of the net, one turned and larger, trading places over a few metres: the repeat cannot be seen
    const turned = vec2(at.x.mul(0.62).sub(at.y.mul(0.52)), at.x.mul(0.52).add(at.y.mul(0.62)));
    const patch = smoothstep(-0.35, 0.35, sin(at.x.mul(0.83).add(sin(at.y.mul(0.61)).mul(1.4))).add(sin(at.y.mul(0.97).sub(at.x.mul(0.4)))).mul(0.5));
    const c = mix(texture(target.texture, at.div(TILE)).r, texture(target.texture, turned.div(TILE)).r, patch);
    return mix(float(1), base.add(c.mul(gain)), smoothstep(0.0, 0.10, depth).mul(float(1).sub(dull.mul(0.86)))); // cloud throws no net
  });
  const shine = () => net(mix(float(0.46), float(0.62), night), mix(float(0.60), float(0.40), night));

  return {
    texture: target.texture,
    shine,
    /** `overcast`: how much of the sky is cloud, 0 to 1. */
    update(renderer, t, dl, overcast = 0) {
      dull.value = overcast * (1 - dl.night);
      time.value = t;
      night.value = dl.night;
      sun.value.set(...dl.dir).normalize();
      const y = Math.max(0.35, dl.dir[1]); lean.value.set((dl.dir[0] / y) * 0.75, (dl.dir[2] / y) * 0.75);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(before);
    },
    light(root) {
      const made = new Map();
      root.traverse((o) => {
        if (!o.isMesh || !/Mosaic_Pools/.test(o.name) || !/^M_Emerald_(Tile|Floor)/.test(o.material?.name ?? '')) return;
        if (!made.has(o.material)) {
          const m = new THREE.MeshPhysicalNodeMaterial();
          for (const key of Object.keys(o.material)) if (key !== 'uuid') m[key] = o.material[key];
          // The net is what the sun and the lamps throw: it lies on their light alone and is gone from a float's shadow.
          m.setupLightingModel = function (builder) {
            const model = THREE.MeshPhysicalNodeMaterial.prototype.setupLightingModel.call(this, builder), direct = model.direct.bind(model);
            const thrown = net(mix(float(0.35), float(0.45), night), mix(float(1.35), float(0.58), night)).toVar();
            model.direct = (data, b) => direct({ ...data, lightColor: data.lightColor.mul(thrown) }, b);
            return model;
          };
          // the lamps under the floor: they carry the night, and by day only lift the shade
          m.emissiveNode = (o.material.emissiveNode ?? materialEmissive).mul(mix(float(1), shine(), 0.4)).mul(mix(float(0.3), float(1), night));
          m.aoNode = mix(float(1), mix(float(0.55), float(1), night), smoothstep(0, 0.4, sunk)); // the sky's light is mostly lost at the surface
          // Sunlight bends on its way in: a point of the bed is in shadow when the place its light entered by is. The
          // shadow map holds the far side of what floats, so it is asked a little further down that same ray.
          m.receivedShadowPositionNode = positionWorld.add(vec3(lean.x, 1, lean.y).mul(max(sunk, 0))).sub(sun.mul(sunk.mul(4).clamp(0, 0.7)));
          m.outputNode = vec4(output.rgb, UNDER_WATER);
          // glaze shines against air; against water, which bends light nearly as much, it hardly does
          const dry = smoothstep(-0.16, -0.06, positionWorld.y.sub(mix(float(0), float(-2.08), step(6, positionWorld.z)))).mul(0.92).add(0.08);
          m.specularIntensityNode = dry.mul(o.material.specularIntensity ?? 1);
          m.clearcoatNode = dry.mul(o.material.clearcoat ?? 0);
          made.set(o.material, m);
        }
        o.material = made.get(o.material);
      });
      return made.size;
    },
  };
}
