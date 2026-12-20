import * as T from 'three';
import { clamp, inPool, ladderRide, stairRide } from './plan.js';

const reach = { tube: 11, fanlight: 9.5, casement: 5.5, pennants: 9.5, read: 8, stairs: 3.35, ladder: 3.55, slide: 3.55, float: 4.2, fountain: 4.5 };
const rangeFor = ({ range, kind }) => range ?? reach[kind] ?? 2.92;
const handholds = new Set(['ladder', 'stairs']);

export function selection(camera, groups, items) {
  const ray = new T.Raycaster();
  const interactive = items.filter(item => item.kind !== 'curtain' && item.kind !== 'scenery');
  const registry = new Map(interactive.map((item) => [item.root, item]));
  const point = new T.Vector3();
  const targets = interactive.filter((item) => item.kind !== 'body').map((item) => {
    const bounds = new T.Box3().setFromObject(item.root);
    const padding = handholds.has(item.kind) ? 0.088 : 0.025;
    return { item, bounds: bounds.expandByScalar(padding), range: rangeFor(item) };
  });
  function owner(mesh) {
    for (let m = mesh; m; m = m.parent) {
      if (registry.has(m)) return registry.get(m);
    }
  }
  function candidates() {
    let max = 0;
    let rail, near = Infinity;
    for (const { item, bounds, range } of targets) {
      if (item.mobile || item.animate) bounds.setFromObject(item.root);
      if (!ray.ray.intersectBox(bounds, point)) continue;
      const distance = point.distanceTo(camera.position);
      if (distance > range && !bounds.containsPoint(camera.position)) continue;
      max = Math.max(max, range);
      if (handholds.has(item.kind) && distance < near) {
        rail = item;
        near = distance;
      }
    }
    return { max, rail, near };
  }
  return (x, y, held) => {
    ray.setFromCamera({ x, y }, camera);
    const { max, rail, near } = candidates();
    if (!max) return;
    ray.far = max;
    for (const hit of ray.intersectObjects(groups, true)) {
      if (!hit.object.visible) continue;
      const item = owner(hit.object);
      if (item?.kind === 'body' || (held && held === item)) continue;
      if (!item) return near < hit.distance + 0.06 ? rail : undefined;
      if (hit.distance <= rangeFor(item)) return item;
      return;
    }
    return rail;
  };
}

function waterSlide(item, from) {
  const start = item.ride(0);
  const approach = Math.hypot(start.x - from.x, start.z - from.z);
  if (inPool(from) || approach > 4.3) return;
  function at(t) {
    const entry = Math.min(1, t / 0.09);
    const k = Math.max(0, (t - 0.09) / 0.91);
    const p = item.ride(k);
    const next = item.ride(Math.min(k + 0.041, 1));
    const look = Math.atan2(p.x - next.x, p.z - next.z);
    const blend = clamp((k - 0.373) / 0.08, 0, 1);
    const forward = Math.atan2(Math.sin(from.yaw), Math.cos(from.yaw)) * (1 - entry);
    const towards = k < 0.446 || k > 0.91 ? Math.PI / 2 : look;
    return {
      x: from.x + entry * (p.x - from.x), z: from.z + entry * (p.z - from.z), y: p.y - 1.61,
      yaw: forward + towards * blend,
      pitch: (1 - entry) * from.pitch + entry * (0.26 - 0.518 * blend + 0.25 * clamp((k - 0.86) * 7, 0, 1)),
    };
  }
  return { at, duration: 8.4, sliding: true };
}

export function advanceTrip(ride, elapsed, inputZ, dt) {
  const speed = ride.direction ? ride.direction * clamp(inputZ, -1, 1) : 1;
  const next = clamp(elapsed + dt * speed, 0, ride.duration);
  const t = next / ride.duration;
  const done = t === 1 || (t === 0 && speed < 0);
  const pose = ride.at(ride.sliding ? t : t * t * (3 - 2 * t));
  return { pose, elapsed: next, done };
}

export function trip(item, from) {
  if (item.kind === 'slide') return waterSlide(item, from);
  if (item.kind === 'ladder') return {
    duration: 2.1, direction: inPool(from) ? -1 : 1,
    at: (t) => ladderRide(from, item.side, item.z, t),
  };
  if (item.kind === 'stairs') return { duration: 1.75, at: stairRide(from, item.side) };
  if (item.climb && from.y > -0.3) {
    const tower = item.kind === 'tower';
    const climb = item.climb(from);
    const delta = Math.atan2(Math.sin(Math.PI - from.yaw), Math.cos(Math.PI - from.yaw));
    const at = (t) => ({
      ...climb(t), pitch: from.pitch + (-0.21 - from.pitch) * t, yaw: from.yaw + delta * (tower ? Math.min(1, t * 2.8) : t),
    });
    return { at, duration: tower ? 5.4 : 0.64, direction: tower ? -1 : 0, perch: item.id };
  }
}

function facePage(camera, item, card, at, size) {
  const { root } = item;
  const distance = root.isMesh ? Math.max(0.55, root.geometry.parameters.width * 0.96) : item.id === 'guide' ? 2.26 : 1.38;
  const narrow = card !== undefined && camera.aspect < 1;
  const offset = narrow ? 1.236 * (card - 1) : 0;
  camera.position.copy(root.localToWorld(new T.Vector3(offset, 0, distance)));
  root.getWorldQuaternion(camera.quaternion);
  if (root.isMesh) {
    const { width, height } = root.geometry.parameters;
    size.set(width, height, 0);
  }
  if (narrow) {
    at.copy(root.localToWorld(new T.Vector3(offset, 0, 0.08)));
    size.x = 1.24;
  }
}

export function frame(camera, item, card) {
  const bounds = new T.Box3().setFromObject(item.root);
  const at = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  if (item.kind === 'read') facePage(camera, item, card, at, size);
  const half = 0.56 * Math.max(size.y, size.x / camera.aspect, size.z / camera.aspect);
  const fit = Math.atan2(half, camera.position.distanceTo(at)) * 360 / Math.PI;
  if (item.kind === 'read') camera.fov = clamp(fit, 8, 145);
  else {
    if (fit < 54) camera.lookAt(at);
    camera.fov = clamp(fit, 8, 54);
  }
  camera.updateProjectionMatrix();
}
