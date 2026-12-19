import * as T from 'three';
import { drained } from './building.js';
import { adjoining } from './wing.js';
import { acoustics } from './acoustics.js';
import { body } from './body.js';
import { controls } from './controls.js';
import { clamp, doorCrossed, floorAt, footprints, ladderRide, main, move, poolAt } from './plan.js';
import { renderer } from './renderer.js';

const canvas = document.querySelector('canvas');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const entrance = { x: 6.82, z: -2.67, yaw: 0.647, pitch: -0.024 };
const ease = (t) => t * t * (3 - 2 * t);

function selection(camera, groups, items) {
  const ray = new T.Raycaster();
  const registry = new Map(items.map((item) => [item.root, item]));
  function owner(mesh) {
    for (let m = mesh; m; m = m.parent) {
      if (!m.visible) return;
      if (registry.has(m)) return registry.get(m);
    }
  }
  return (x, y) => {
    ray.setFromCamera({ x, y }, camera);
    ray.far = 8;
    for (const hit of ray.intersectObjects(groups, true)) {
      if (!hit.object.visible) continue;
      const item = owner(hit.object);
      if (item?.kind === 'body') continue;
      if (!item) return;
      const range = item.kind === 'ladder' ? 3.3 : ['clock','dolphins','guide'].includes(item.id) ? 8 : 2.85;
      if (hit.distance <= range) return item;
      return;
    }
  };
}

async function visit() {
  const audio = acoustics();
  document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));
  const items = [];
  const use = (item) => {
    item.open ??= false;
    item.fraction = Number(item.open);
    item.animate?.(item.fraction);
    items.push(item);
  };
  const groups = [new T.Group()];
  drained(groups[0], use);
  groups.push(...adjoining(use));
  const stride = body(groups[0], use);
  const solids = footprints(items);
  const camera = new T.PerspectiveCamera(64, 1, 0.035, 130);
  const view = await renderer(canvas, groups, items);
  const select = selection(camera, groups, items);
  view.resize(camera);
  window.addEventListener('resize', () => view.resize(camera));

  let player, eyeY, phase, ride, focus, pace, torch = false, muted = false;
  function reset() {
    player = { ...entrance, y: 0 };
    eyeY = 1.61;
    phase = pace = 0;
    ride = focus = null;
    camera.fov = 64;
    camera.updateProjectionMatrix();
  }
  reset();

  function leave() {
    focus = null;
    camera.fov = 64;
    camera.updateProjectionMatrix();
  }
  function look(dx, dy) {
    if (ride || !(dx || dy)) return;
    if (focus) leave();
    player.yaw -= dx;
    player.pitch = clamp(player.pitch - dy, -1.566, 1.54);
  }
  function engage(item) {
    if (!item) return false;
    if (item.kind === 'ladder') {
      const from = { ...player };
      ride = { elapsed: 0, duration: 1.27, at: (t) => ladderRide(from, item.side, item.z, t) };
    } else if (item.kind === 'read' || item.kind === 'inspect') {
      focus = item;
      item.open = !item.open;
    } else item.open = !item.open;
    return true;
  }
  function act(key, x = 0, y = 0) {
    if (key === 'reset') return reset();
    if (key === 'leave') return leave();
    if (key === 'torch') return torch = !torch;
    if (key === 'mute') return muted = audio.mute();
    if (ride) return;
    if (focus) { leave(); return true; }
    return engage(select(x, y));
  }
  const read = controls(canvas, act, look, audio.wake);
  function animate(dt) {
    let changed = false;
    for (const item of items) {
      if (!item.animate) continue;
      const end = Number(item.open);
      const diff = end - item.fraction;
      if (diff === 0) continue;
      item.fraction += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.83);
      item.animate(ease(item.fraction));
      changed = true;
    }
    return changed;
  }
  function walk(dt) {
    const input = read(dt);
    if (ride) {
      ride.elapsed += dt;
      const t = Math.min(ride.elapsed / ride.duration, 1);
      Object.assign(player, ride.at(ease(t)));
      if (t === 1) ride = null;
      return 0;
    }
    if (!input.x && !input.z) return 0;
    if (focus) leave();
    const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
    const step = dt * 2.65 / Math.max(1, Math.hypot(input.x, input.z));
    const q = move(player, (c * input.x + s * input.z) * step, (c * input.z - s * input.x) * step, solids);
    const destination = doorCrossed(player, q);
    if (destination) {
      document.exitPointerLock?.();
      location.assign(destination);
    }
    const distance = Math.hypot(q.x - player.x, q.z - player.z);
    Object.assign(player, q, { y: floorAt(q) });
    return distance;
  }
  let lastRing = -1, wasWet = false;
  function observe(dt, time) {
    const distance = walk(dt);
    const speed = Math.min(1, distance / Math.max(0.001, dt) / 2.65);
    pace += (speed - pace) * (1 - Math.exp(-dt * 15));
    phase += distance * 4.35;
    const sway = reduced.matches ? 0 : pace;
    const wet = player.y < (poolAt(player.z)?.level ?? -3);
    eyeY += (player.y + 1.61 - eyeY) * (1 - Math.exp(-dt * 19));
    camera.position.set(player.x, eyeY + sway * 0.023 * Math.sin(phase * 2), player.z);
    camera.rotation.set(player.pitch, player.yaw, sway * 0.009 * Math.cos(phase), 'YXZ');
    if (focus) {
      const bounds = new T.Box3().setFromObject(focus.root);
      const at = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      const half = 0.57 * Math.max(size.y, size.x / camera.aspect, size.z / camera.aspect);
      camera.lookAt(at);
      camera.fov = clamp(Math.atan2(half, camera.position.distanceTo(at)) * 360 / Math.PI, 15, 94);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    stride(player, player.yaw, phase, pace);
    audio.frame({ x: player.x, z: player.z, yaw: player.yaw, wet, distance }, dt);
    if (wet && (!wasWet || distance > 0 && time - lastRing > 0.44)) {
      view.ring.set(player.x, player.z, time);
      lastRing = time;
      if (!wasWet) audio.play('splash', player.x, player.z);
    }
    wasWet = wet;
  }
  let last = performance.now(), target;
  function tick(now) {
    const dt = clamp((now - last) * 0.001, 0, 0.055);
    last = now;
    const changed = animate(dt);
    observe(dt, now * 0.001);
    for (const root of groups) root.updateMatrixWorld();
    target = select(0, 0);
    canvas.style.cursor = target ? 'pointer' : 'grab';
    view.draw(camera, now * 0.001, items.indexOf(target) + 1, torch, changed);
    requestAnimationFrame(tick);
  }
  window.__pool = {
    state: () => ({ ...player, eye: eyeY, torch, muted, target: target?.id, view: focus?.id,
      climbing: !!ride, active: items.filter((i) => i.open).map((i) => i.id) }),
  };
  requestAnimationFrame(tick);
}

function unavailable(reason) {
  const message = document.createElement('p');
  message.textContent = reason;
  canvas.replaceWith(message);
}

if (canvas.getContext('webgl2', { powerPreference: 'high-performance' })) {
  visit().catch((error) => {
    unavailable('The baths could not load. Refresh the page to try again.');
    console.error(error);
  });
} else unavailable('After Hours needs WebGL 2. Enable hardware acceleration and reload the page.');
