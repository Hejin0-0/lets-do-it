// Rain, petals and sea mist. Every drop and petal is placed on the GPU from its number and the time; nothing falls
// through the glass vault or the bath house roof.

import { AISLE, ROOF } from './bathhouse.js';
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, cos, cross, float, floor, fog, fract,
  hash, instanceIndex, length, max, min, mix, mod, normalize, positionGeometry, positionView, positionWorld, reference, screenSize,
  select, sin, smoothstep, step, uniform, varying, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { HOUSE, EAVE, RISE } from './conservatory.js';

const BATHS = { x: ROOF.x, half: ROOF.half, z0: ROOF.z0, z1: ROOF.z1, top: ROOF.eave + ROOF.high, pitch: ROOF.high / ROOF.half };
const GROTTO = { x: 0.2, z: 13.2, r: 3.75, y: -2.18 };
const RAIN_FALL = vec3(-1.7, -9.2, -1.1), PETAL_FALL = vec3(0.55, -0.72, -0.85);

const uTime = uniform(0);
const uRain = uniform(0);
const uMist = uniform(0);
const uPetals = uniform(0);
const uLight = uniform(new THREE.Color(1, 1, 1));

const within = (v, a, b) => step(a, v).mul(step(v, b));

/** Metres from the glasshouse's outline to a spot of the ground, less than 0 inside it. */
export const inPlan = (xz, grow = 0) => {
  const { x, z, hx, hz, r } = HOUSE, q = abs(xz.sub(vec2(x, z))).sub(vec2(hx - r, hz - r));
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(r + grow);
};
/** Where what falls to p along `fall` came through the height of the glasshouse's eaves. */
const atEaves = (p, fall) => p.xz.add(fall.xz.div(fall.y).mul(max(float(EAVE).sub(p.y), 0)));

/** 1 where something that has come down along `fall` to this spot met no roof on the way. */
const underOpenSky = Fn(([p, fall]) => {
  const xz = atEaves(p, fall).toVar(), along = max(abs(xz.x.sub(HOUSE.x)).sub(HOUSE.hx - HOUSE.r), 0).div(HOUSE.r), k = length(vec2(along, xz.y.sub(HOUSE.z).div(HOUSE.hz)));
  const inVault = step(k, 1).mul(step(p.y, max(float(1).sub(k.mul(k)), 0).sqrt().mul(RISE).add(EAVE)));
  const houseTop = float(BATHS.top).sub(abs(p.x.sub(BATHS.x)).mul(BATHS.pitch));
  const inHouse = within(p.x, BATHS.x - BATHS.half, BATHS.x + BATHS.half).mul(within(p.z, BATHS.z0, BATHS.z1)).mul(step(p.y, houseTop));
  return float(1).sub(max(inVault, inHouse));
});

/** How much rain reaches this piece of ground, 0 to 1, with a ragged edge where it blows in under the roofs. */
export const rainOn = Fn(([p]) => {
  const ragged = sin(p.x.mul(3.1).add(sin(p.z.mul(2.3)).mul(1.4))).mul(0.16).add(sin(p.x.mul(7.7).sub(p.z.mul(5.1))).mul(0.07));
  const vault = inPlan(atEaves(p, RAIN_FALL)).negate();
  const house = min(float(BATHS.half).sub(abs(p.x.sub(BATHS.x))), min(p.z.sub(BATHS.z0), float(BATHS.z1).sub(p.z)));
  const aisle = min(float(AISLE.half).sub(abs(p.z.sub(AISLE.z))), min(p.x.sub(AISLE.x0), float(AISLE.x1 + 0.4).sub(p.x)));
  const under = smoothstep(-0.35, 0.35, max(vault, max(house, aisle)).add(ragged)).mul(step(p.y, 5.5));
  return uRain.mul(float(1).sub(under));
});

/** The height of the ground, or of the grotto's water, below this spot. */
const groundAt = Fn(([xz]) => {
  const upper = within(xz.x, -18.5, 17.5).mul(within(xz.y, -13, 7.4)), lower = within(xz.x, -14.8, 14.8).mul(within(xz.y, 7.4, 19.5));
  const pool = step(length(xz.sub(vec2(GROTTO.x, GROTTO.z))), GROTTO.r);
  return mix(mix(mix(float(-4.15), float(-2.1), lower), float(0), upper), float(GROTTO.y), pool);
});

/** Wraps a point into the box of this size in front of the camera: weather is everywhere, but only needs drawing near by. */
const aroundCamera = (p, box, ahead) => {
  const corner = cameraPosition.add(cameraWorldMatrix.mul(vec4(0, 0, -1, 0)).xyz.mul(ahead)).sub(box.mul(0.5));
  return mod(p.sub(corner), box).add(corner);
};

const rnd = (k) => hash(instanceIndex.add(k * 7919));

function instanced(name, count, geometry, setup) {
  const geo = new THREE.InstancedBufferGeometry().copy(geometry);
  geo.instanceCount = count;
  const mat = new THREE.MeshBasicNodeMaterial({ name: `M_${name}`, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  setup(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6; // over the water
  mesh.raycast = () => {};
  mesh.visible = false;
  return mesh;
}

/** Each drop is the streak it leaves in a fiftieth of a second, never thinner than a pixel: it fades instead. */
const rainStreaks = () => instanced('Rain_Streaks', 9500, new THREE.PlaneGeometry(1, 1), (mat) => {
  const strength = varyingProperty('float', 'vStreak');
  mat.positionNode = Fn(() => {
    const speed = rnd(3).mul(0.3).add(0.85), box = vec3(26, 16, 26);
    const at = aroundCamera(vec3(rnd(0), rnd(1), rnd(2)).mul(box).add(RAIN_FALL.mul(speed).mul(uTime)), box, 9).toVar();
    const eye = cameraPosition.sub(at), away = length(eye);
    const pixel = away.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
    const width = max(float(0.0055), pixel.mul(1.25));
    const shown = underOpenSky(at, RAIN_FALL).mul(step(groundAt(at.xz), at.y)).mul(step(rnd(4), uRain));
    strength.assign(shown.mul(float(0.0055).div(width)).mul(smoothstep(0.5, 1.6, away)).mul(float(1).sub(smoothstep(11, 17, away))));
    const along = normalize(RAIN_FALL), side = normalize(cross(along, eye));
    return at.add(along.mul(positionGeometry.y.mul(rnd(8).mul(0.18).add(0.14)).mul(speed))).add(side.mul(positionGeometry.x.mul(width))).mul(shown);
  })();
  const q = varying(positionGeometry.xy);
  mat.colorNode = uLight.mul(0.95).add(0.05);
  mat.opacityNode = strength.mul(float(1).sub(abs(q.x).mul(2))).mul(float(1).sub(smoothstep(0.1, 0.5, abs(q.y)))).mul(0.85);
});

/** What the roofs let go: one drop after another from under the bath house's tiles and the glasshouse's gutter. */
const eaveDrips = () => instanced('Eave_Drips', 620, new THREE.PlaneGeometry(1, 1), (mat) => {
  const strength = varyingProperty('float', 'vDrip');
  mat.positionNode = Fn(() => {
    const beat = uTime.mul(rnd(3).mul(0.35).add(0.55)).add(rnd(4).mul(40)), s = fract(rnd(5).add(floor(beat).mul(0.618))), side = select(rnd(1).lessThan(0.5), -1, 1), kind = rnd(0);
    const spot = vec3(0).toVar();
    If(kind.lessThan(0.45), () => { spot.assign(vec3(side.mul(BATHS.half + 0.03).add(BATHS.x), BATHS.top - BATHS.half * BATHS.pitch - 0.05, mix(float(BATHS.z0), float(BATHS.z1), s))); })
      .ElseIf(kind.lessThan(0.75), () => { spot.assign(vec3(s.sub(0.5).mul(2 * (HOUSE.hx - HOUSE.r)).add(HOUSE.x), EAVE - 0.12, side.mul(HOUSE.hz + 0.22).add(HOUSE.z))); })
      .Else(() => { spot.assign(vec3(side.mul(HOUSE.hx + 0.22).add(HOUSE.x), EAVE - 0.12, s.sub(0.5).mul(2 * (HOUSE.hz - HOUSE.r)).add(HOUSE.z))); });
    const fell = fract(beat).mul(1.7), drop = max(fell.sub(0.55), 0), swell = min(fell.div(0.55), 1); // it gathers, then lets go
    const at = vec3(spot.x, spot.y.sub(drop.mul(drop).mul(4.9)), spot.z).toVar(), eye = cameraPosition.sub(at), away = length(eye), width = max(float(0.009), away.mul(2.4).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)));
    const shown = step(groundAt(at.xz), at.y).mul(step(rnd(6), uRain));
    strength.assign(shown.mul(float(0.009).div(width)).mul(swell).mul(float(1).sub(smoothstep(14, 26, away))));
    return at.add(vec3(0, positionGeometry.y.mul(drop.mul(0.30).add(0.018)), 0)).add(normalize(vec3(eye.z, 0, eye.x.negate())).mul(positionGeometry.x.mul(width))).mul(shown);
  })();
  const q = varying(positionGeometry.xy);
  mat.colorNode = uLight.mul(1.1).add(0.05);
  mat.opacityNode = strength.mul(float(1).sub(abs(q.x).mul(2))).mul(float(1).sub(smoothstep(0.2, 0.5, abs(q.y)))).mul(0.95);
});

/** Where a drop lands: five beads thrown up and out, over in a quarter of a second, then another somewhere else. */
const rainSplashes = () => instanced('Rain_Splashes', 1500, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), (mat) => {
  const age = varyingProperty('float', 'vSplashAge'), strength = varyingProperty('float', 'vSplash'), kind = varyingProperty('float', 'vSplashKind');
  const W = 0.17, H = 0.085;
  mat.positionNode = Fn(() => {
    const beat = uTime.div(0.26).add(rnd(5).mul(40)), turn = floor(beat);
    age.assign(fract(beat));
    kind.assign(fract(rnd(7).add(turn.mul(0.618))));
    const seed = instanceIndex.toFloat().mul(0.731).add(turn.mul(1.618)), box = vec3(22, 1, 22);
    const spot = aroundCamera(vec3(fract(sin(seed.mul(12.9898)).mul(43758.5453)), 0, fract(sin(seed.mul(78.233)).mul(12543.123))).mul(box), box, 9);
    const at = vec3(spot.x, groundAt(spot.xz), spot.z).toVar();
    const shown = underOpenSky(at, RAIN_FALL).mul(step(rnd(4), uRain)).mul(step(-3, at.y));
    const eye = cameraPosition.sub(at), size = rnd(6).mul(0.7).add(0.6);
    strength.assign(shown.mul(float(1).sub(smoothstep(9, 16, length(eye)))));
    const side = normalize(vec3(eye.z, 0, eye.x.negate()));
    return at.add(side.mul(positionGeometry.x.mul(W).mul(size))).add(vec3(0, positionGeometry.y.mul(H).mul(size).add(0.004), 0)).mul(shown);
  })();
  const q = varying(positionGeometry.xy).mul(vec2(W, H));
  mat.colorNode = uLight.mul(0.95).add(0.05);
  mat.opacityNode = Fn(() => {
    const seen = float(0).toVar();
    // the skirt of water that jumps up first, then the beads it breaks into
    const skirt = length(q.div(vec2(age.mul(0.05).add(0.008), 0.02))), rise = float(1).sub(smoothstep(0.1, 0.45, age));
    seen.assign(smoothstep(0.45, 0.8, skirt).mul(float(1).sub(smoothstep(0.8, 1.05, skirt))).mul(rise).mul(0.5));
    [[-0.075, 0.45], [-0.030, 1], [0.034, 0.75], [0.066, 0.35]].forEach(([out, up], i) => {
      const luck = fract(kind.mul(7.3 + 5.1 * i)), size = luck.mul(0.0032).add(0.0012);
      const bead = vec2(age.mul(out).mul(luck.mul(0.9).add(0.4)), age.mul(float(1).sub(age)).mul(4 * 0.07 * up).mul(luck.mul(0.6).add(0.5)));
      seen.assign(max(seen, float(1).sub(smoothstep(size.mul(0.5), size.add(0.0012), length(q.sub(bead)))).mul(step(0.25, luck))));
    });
    return seen.mul(strength).mul(float(1).sub(age.mul(0.7))).mul(0.6);
  })();
});

/** Cherry petals and a few red maple scraps: tumbling down on the wind, some already lying about or afloat. */
const driftingPetals = () => {
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.5);
  outline.bezierCurveTo(0.34, -0.3, 0.42, 0.18, 0.13, 0.5);
  outline.lineTo(0, 0.40); // the notch of a cherry petal
  outline.lineTo(-0.13, 0.5);
  outline.bezierCurveTo(-0.42, 0.18, -0.34, -0.3, 0, -0.5);
  const geometry = new THREE.ShapeGeometry(outline, 6), points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) points.setZ(i, (points.getX(i) ** 2 + points.getY(i) ** 2) * 0.7); // cupped
  const LYING = 520;
  return instanced('Drifting_Petals', 1500, geometry, (mat) => {
    const shade = varyingProperty('float', 'vPetal');
    mat.positionNode = Fn(() => {
      const n = instanceIndex.toFloat(), lying = step(n, LYING), near = step(0.5, fract(n.mul(0.5))), g = positionGeometry;
      const wind = PETAL_FALL.mul(rnd(3).mul(0.5).add(0.75)).mul(uTime);
      const sway = vec3(sin(uTime.mul(1.3).add(rnd(5).mul(40))), sin(uTime.mul(2.1).add(rnd(6).mul(40))).mul(0.25), cos(uTime.mul(1.1).add(rnd(7).mul(40)))).mul(0.28);
      const loose = vec3(rnd(0), rnd(1), rnd(2)), wide = vec3(50, 18, 46), close = vec3(15, 9, 15);
      const air = mix(mod(loose.mul(wide).add(wind), wide).add(vec3(-26, -4.2, -16)), aroundCamera(loose.mul(close).add(wind), close, 6), near).add(sway);
      const bed = vec2(rnd(0).mul(33).sub(16), rnd(2).mul(21).sub(2));
      const afloat = step(length(bed.sub(vec2(GROTTO.x, GROTTO.z))), GROTTO.r - 0.1);
      const ground = vec3(bed.x, groundAt(bed).add(0.012).add(sin(uTime.mul(1.7).add(rnd(5).mul(30))).mul(0.012).add(0.02).mul(afloat)), bed.y);
      const at = mix(air, ground, lying).toVar();
      const spin = rnd(8).mul(6.283).add(uTime.mul(rnd(9).add(0.5)).mul(float(1).sub(lying)).mul(1.8));
      const tip = mix(rnd(5).mul(6.283).add(uTime.mul(rnd(6).mul(2).add(1.6))), float(1.5708), lying);
      const across = vec3(cos(spin), 0, sin(spin)), length_ = vec3(sin(spin).mul(sin(tip)), cos(tip), cos(spin).negate().mul(sin(tip)));
      const face = cross(across, length_);
      shade.assign(abs(face.y).mul(0.35).add(0.68));
      const shown = underOpenSky(at, PETAL_FALL).mul(step(groundAt(at.xz).sub(0.01), at.y)).mul(smoothstep(0, 0.2, uPetals.sub(rnd(4).mul(0.8))));
      const size = rnd(10).mul(0.035).add(0.055).mul(shown).mul(smoothstep(0.7, 1.4, length(at.sub(cameraPosition)))); // none against the lens
      return at.add(across.mul(g.x).add(length_.mul(g.y)).add(vec3(face.x, abs(face.y), face.z).mul(g.z)).mul(size));
    })();
    const kind = varying(rnd(11)), v = varying(positionGeometry.y);
    const cherry = mix(vec3(0.86, 0.36, 0.47), vec3(0.98, 0.76, 0.80), smoothstep(-0.5, 0.1, v));
    mat.colorNode = select(kind.lessThan(0.14), vec3(0.62, 0.06, 0.05), cherry).mul(shade).mul(uLight.mul(0.95).add(0.05));
    mat.transparent = false;
    mat.depthWrite = true;
    mat.fog = true;
  });
};

/** The scene's own fog (its colour and density), drifting in banks and lying thicker over the sea when it is misty. */
export function mistFog(sceneFog) {
  const density = reference('density', 'float', sceneFog), colour = reference('color', 'color', sceneFog);
  const amount = Fn(() => {
    const a = float(0).toVar();
    If(density.greaterThan(0), () => {
      const p = positionWorld, t = uTime.mul(0.16);
      const bank = sin(p.x.mul(0.071).add(t).add(sin(p.z.mul(0.053).sub(t.mul(0.7))).mul(1.7)))
        .add(sin(p.z.mul(0.113).add(t.mul(1.3)).add(sin(p.x.mul(0.091)).mul(1.3))).mul(0.6));
      const low = float(1).sub(smoothstep(-4, 5, p.y));
      const d = density.mul(max(bank.mul(0.30).add(low.mul(0.75)).mul(uMist).add(1), 0.3)).mul(length(positionView));
      a.assign(float(1).sub(d.mul(d).negate().exp()));
    });
    return a;
  });
  return fog(colour, amount());
}

export function createWeatherFx(scene) {
  const rain = [rainStreaks(), rainSplashes(), eaveDrips()], petals = driftingPetals();
  scene.add(...rain, petals);
  return {
    /** `light`: the colour and strength of the daylight on something white. */
    update(t, weather, light, shown = true) {
      uTime.value = t;
      uRain.value = weather.rain;
      uMist.value = weather.mist;
      uPetals.value = weather.petals;
      uLight.value.copy(light);
      for (const m of rain) m.visible = shown && weather.rain > 0.01;
      petals.visible = shown && weather.petals > 0.12;
    },
  };
}
