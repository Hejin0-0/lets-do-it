// What a thing landing in the water throws up: a crown that opens and tears, drops off its rim, a column that rises from
// the hole a moment later and falls back in with a plop of its own, and a ring of foam that spreads and breaks up.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, float, Fn, mix, mx_noise_float, mx_worley_noise_float, normalWorld, positionGeometry, positionWorld, smoothstep, uniform, vec2, vec3 } from 'three/tsl';

const CROWNS = 6, RINGS = 8, DROPS = 260, G = 9.8;

/** How big a splash a thing landing at `speed` (m/s) makes: 0 a dip, 1 a duck off the slide, 1.6 at the most. */
export const splashSize = (speed) => Math.min(1.6, Math.max(0.15, speed / 2.6));

/** rand: 0 to 1. onPlop(x, y, z): the column's water is back in the pool. */
export function createWaterSplash(scene, { rand, onPlop = null }) {
  const day = uniform(1), at = new THREE.Object3D(), gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const many = (geometry, material, n) => {
    const state = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);   // (its seed, how far through its life)
    geometry.setAttribute('splashState', state);
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.visible = false; mesh.renderOrder = 6;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, gone);
    scene.add(mesh);
    return { mesh, state, list: [] };
  };
  const water = (transparent) => new THREE.MeshBasicNodeMaterial({ transparent, depthWrite: !transparent, side: transparent ? THREE.DoubleSide : THREE.FrontSide });
  const seed = attribute('splashState', 'vec2').x, age = attribute('splashState', 'vec2').y;
  // water in the air: the sky in its edge and on its shoulder, the pool's green through its middle
  const clear = Fn(() => {
    const toEye = cameraPosition.sub(positionWorld).normalize(), facing = normalWorld.dot(toEye).abs(), up = normalWorld.y.mul(0.5).add(0.5);
    const body = mix(vec3(0.20, 0.52, 0.52), vec3(0.62, 0.84, 0.88), up);
    return mix(body, vec3(1.0), float(1).sub(facing).pow(2).mul(0.75).add(smoothstep(0.86, 0.97, up).mul(0.5)).min(1)).mul(day);
  });

  const wall = new THREE.CylinderGeometry(1.32, 0.86, 1, 44, 5, true).translate(0, 0.5, 0);
  const crownLook = water(true);
  crownLook.colorNode = clear();
  crownLook.opacityNode = Fn(() => {
    const a = positionGeometry.x.atan(positionGeometry.z), h = positionGeometry.y;
    const teeth = mx_noise_float(vec3(a.sin().mul(3.4), a.cos().mul(3.4), seed.mul(40))).mul(0.5).add(0.5);
    const top = teeth.mul(0.75).add(0.42).sub(age.mul(0.55)), holes = mx_noise_float(vec3(a.sin().mul(6), h.mul(3).sub(age.mul(2)), a.cos().mul(6).add(seed.mul(9))));
    return smoothstep(top, top.sub(0.10), h).mul(smoothstep(age.mul(1.5).sub(0.9), age.mul(1.5).sub(0.7), holes)).mul(float(0.72).sub(h.mul(0.25))).mul(float(1).sub(age.mul(age)));
  })();
  const crowns = many(wall, crownLook, CROWNS);

  const ringLook = water(true);
  ringLook.colorNode = vec3(1.12, 1.20, 1.19).mul(day);
  ringLook.opacityNode = Fn(() => {
    // a lace of bubbles: thickest along the ring's front, its holes opening as it goes
    const p = positionGeometry.xz, r = p.length(), at2 = vec2(p.x.add(seed.mul(17)), p.y.sub(seed.mul(5))), torn = mx_noise_float(vec3(p.mul(2.1), seed.mul(30))).mul(0.17).add(mx_noise_float(vec3(p.mul(6.5), seed.mul(11))).mul(0.07));
    const some = smoothstep(-0.28, 0.42, mx_noise_float(vec3(p.div(r.max(0.05)).mul(1.35), seed.mul(53)))); // never all the way round
    const front = age.mul(0.50).add(0.36).add(torn), band = smoothstep(front.sub(0.36), front.sub(0.02), r).pow(1.6).mul(smoothstep(front.add(0.05), front, r));
    const lace = smoothstep(0.12, 0.74, mx_worley_noise_float(at2.mul(9.5)).add(mx_noise_float(vec3(at2.mul(4.2), 3)).mul(0.42)).sub(age.mul(0.26)));
    const beads = smoothstep(0.34, 0.60, mx_worley_noise_float(at2.mul(23)).sub(age.mul(0.12)));
    return band.mul(lace).mul(beads.mul(0.6).add(0.4)).mul(some.mul(0.88).add(0.12)).mul(smoothstep(1.0, 0.35, age)).mul(0.82);
  })();
  const rings = many(new THREE.PlaneGeometry(2, 2, 1, 1).rotateX(-Math.PI / 2), ringLook, RINGS);

  const dropLook = water(false);
  dropLook.colorNode = clear();
  const drops = many(new THREE.IcosahedronGeometry(1, 1), dropLook, DROPS);

  const put = (set, max, one) => { if (set.list.length >= max) set.list.shift(); set.list.push(one); };
  const drop = (x, y, z, vx, vy, vz, size, floor, late, plop = false, jet = false) => put(drops, DROPS, { p: [x, y, z], v: [vx, vy, vz], size, floor, late, plop, jet, seed: rand() });

  const due = [];
  /** Something lands at x, z on the water at y, at `speed` metres a second, `after` so many seconds. */
  function splash(x, y, z, speed = 2.6, after = 0) {
    if (after > 0) { due.push([after, x, y, z, speed]); return; }
    const k = splashSize(speed), R = 0.15 + 0.15 * k;
    put(rings, RINGS, { x, y, z, t: 0, T: 1.0 + 0.7 * k, R: 0.45 + 0.85 * k, seed: rand() });
    if (k > 0.45) put(crowns, CROWNS, { x, y, z, t: 0, T: 0.32 + 0.12 * k, R, H: 0.10 + 0.24 * k, seed: rand() });
    const n = Math.round(12 + 44 * k);
    for (let i = 0; i < n; i++) {
      const a = (i + rand()) / n * Math.PI * 2, late = 0.10 * rand(), out = (0.55 + 0.95 * rand()) * (0.5 + 0.6 * k), r = R * (0.95 + 0.3 * rand());
      drop(x + Math.cos(a) * r, y + 0.02 + late, z + Math.sin(a) * r, Math.cos(a) * out, (0.9 + 1.5 * rand()) * (0.55 + 0.5 * k), Math.sin(a) * out, 0.005 + 0.012 * rand() ** 2.4, y, late);
    }
    if (k > 0.7) for (let i = 0; i < 9; i++) drop(x, y - 0.02, z, (rand() - 0.5) * 0.14, (2.7 - 0.26 * i) * Math.sqrt(k), (rand() - 0.5) * 0.14, (0.012 + 0.0016 * i + 0.004 * rand()) * Math.min(1.25, k), y, 0.16 + 0.014 * i, i === 0, true);
  }

  const lay = (set, one) => {
    for (let i = set.list.length - 1; i >= 0; i--) if (!one.step(set.list[i])) set.list.splice(i, 1);
    set.mesh.visible = set.list.length > 0; set.mesh.count = set.list.length;
    set.list.forEach((q, i) => { one.pose(q); at.updateMatrix(); set.mesh.setMatrixAt(i, at.matrix); set.state.setXY(i, q.seed, one.age(q)); });
    set.mesh.instanceMatrix.needsUpdate = set.state.needsUpdate = true;
  };
  const up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
  /** night: 0 day to 1 night. */
  function update(dt, night = 0) {
    for (let i = due.length - 1; i >= 0; i--) if ((due[i][0] -= dt) <= 0) splash(...due.splice(i, 1)[0].slice(1));
    if (!crowns.list.length && !rings.list.length && !drops.list.length) { crowns.mesh.visible = rings.mesh.visible = drops.mesh.visible = false; return; }
    day.value = 1 - 0.72 * night;
    const aged = { step: (q) => (q.t += dt) < q.T, age: (q) => q.t / q.T };
    lay(crowns, { ...aged, pose: (q) => { const s = q.t / q.T, open = 1 - (1 - s) ** 2; at.position.set(q.x, q.y - 0.02, q.z); at.quaternion.identity(); at.scale.set(q.R * (0.75 + 0.75 * open), q.H * Math.sin(Math.PI * (0.18 + 0.74 * s)), q.R * (0.75 + 0.75 * open)); } });
    lay(rings, { ...aged, pose: (q) => { at.position.set(q.x, q.y + 0.035, q.z); at.quaternion.identity(); at.scale.setScalar(q.R); } });
    lay(drops, {
      age: () => 0,
      step: (q) => {
        if ((q.late -= dt) > 0) return true;
        q.v[1] -= G * dt; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt;
        if (q.p[1] > q.floor || q.v[1] > 0) return true;
        if (q.plop) { put(rings, RINGS, { x: q.p[0], y: q.floor, z: q.p[2], t: 0, T: 0.8, R: 0.34, seed: rand() }); onPlop?.(q.p[0], q.floor, q.p[2]); }
        return false;
      },
      pose: (q) => {
        const v = Math.hypot(...q.v), long = Math.min(q.jet ? 4.6 : 2.4, 1 + v * (q.jet ? 1.5 : 0.3)); at.position.set(...q.p); at.quaternion.setFromUnitVectors(up, way.set(...q.v).normalize());
        if (q.late > 0) at.scale.setScalar(0); else at.scale.set(q.size / Math.sqrt(long), q.size * long, q.size / Math.sqrt(long));
      },
    });
  }
  return { splash, update, get live() { return { crowns: crowns.list.length, rings: rings.list.length, drops: drops.list.length }; } };
}
