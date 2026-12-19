import * as T from 'three';
import { clamp, ladderRide, stairRide } from './plan.js';

const reach = { read: 8, stairs: 3.35, ladder: 3.55, slide: 3.55, float: 4.2, fountain: 4.5 };
const tall = { clock: 8, dolphins: 11, 'rose-window': 15 };
const handholds = new Set(['ladder', 'stairs']);

export function selection(camera, groups, items) {
  const ray = new T.Raycaster();
  const registry = new Map(items.map((item) => [item.root, item]));
  const point = new T.Vector3();
  const targets = items.filter((item) => item.kind !== 'body').map((item) => {
    const bounds = new T.Box3().setFromObject(item.root);
    const padding = handholds.has(item.kind) ? 0.088 : 0.025;
    return { item, bounds: bounds.expandByScalar(padding), range: tall[item.id] ?? reach[item.kind] ?? 2.92 };
  });
  function owner(mesh) {
    for (let m = mesh; m; m = m.parent) {
      if (registry.has(m)) return registry.get(m);
    }
  }
  return (x, y) => {
    ray.setFromCamera({ x, y }, camera);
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
    if (!max) return;
    ray.far = max;
    for (const hit of ray.intersectObjects(groups, true)) {
      if (!hit.object.visible) continue;
      const item = owner(hit.object);
      if (item?.kind === 'body') continue;
      if (!item) return near < hit.distance + 0.06 ? rail : undefined;
      if (hit.distance <= (tall[item.id] ?? reach[item.kind] ?? 2.92)) return item;
      return;
    }
    return rail;
  };
}

export function trip(item, from) {
  if (item.kind === 'ladder') return { duration: 1.38, at: (t) => ladderRide(from, item.side, item.z, t) };
  if (item.kind === 'stairs') return { duration: 1.75, at: stairRide(from, item.side) };
  if (item.climb && from.y > -0.3) {
    const tower = item.kind === 'tower';
    const climb = item.climb(from);
    const delta = Math.atan2(Math.sin(Math.PI - from.yaw), Math.cos(Math.PI - from.yaw));
    const at = (t) => ({
      ...climb(t), pitch: from.pitch + (-0.21 - from.pitch) * t, yaw: from.yaw + delta * (tower ? Math.min(1, t * 2.8) : t),
    });
    return { at, duration: tower ? 5.4 : 0.64, perch: item.id };
  }
}

export function frame(camera, item, card) {
  const bounds = new T.Box3().setFromObject(item.root);
  const at = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  if (item.kind === 'read') {
    const distance = item.id === 'guide' ? 2.26 : 1.38;
    const narrow = card !== undefined && camera.aspect < 1;
    const offset = narrow ? 1.236 * (card - 1) : 0;
    camera.position.copy(item.root.localToWorld(new T.Vector3(offset, 0, distance)));
    if (narrow) {
      at.copy(item.root.localToWorld(new T.Vector3(offset, 0, 0.08)));
      size.x = 1.24;
    }
  }
  const half = 0.56 * Math.max(size.y, size.x / camera.aspect, size.z / camera.aspect);
  camera.lookAt(at);
  camera.fov = clamp(Math.atan2(half, camera.position.distanceTo(at)) * 360 / Math.PI, 8, 145);
  camera.updateProjectionMatrix();
}
