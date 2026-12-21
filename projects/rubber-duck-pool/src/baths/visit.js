import * as T from 'three';
import { drained } from './building.js';
import { carvedSwans } from './sculpture.js';
import { adjoining } from './wing.js';
import { acoustics } from './acoustics.js';
import { advanceStride, toysInMotion } from './motion.js';
import { body } from './body.js';
import { controls } from './controls.js';
import { advanceTrip, frame, selection, trip } from './interaction.js';
import { clamp, clinic, doorCrossed, floorAt, footprints, move, poolAt } from './plan.js';
import { cards } from './signs.js';
import { renderer } from './renderer.js';

const canvas = document.querySelector('canvas');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const entrance = { x: 6.82, z: -2.67, yaw: 0.647, pitch: -0.024 };
const ease = (t) => t * t * (3 - 2 * t);

async function visit() {
  const sculpture = fetch(import.meta.env.BASE_URL + 'baths/fountain.glb')
    .then(response => {
      if (!response.ok) throw Error('Fountain load failed with HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(carvedSwans);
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
  groups.push(...adjoining(use, await sculpture));
  const stride = body(groups[0], use);
  let solids = footprints(items);
  const pennants = items.filter((item) => item.flutter);
  const curtains = items.filter((item) => item.kind === 'curtain');
  const camera = new T.PerspectiveCamera(64, 1, 0.035, 130);
  const view = await renderer(canvas, groups, items);
  const select = selection(camera, groups, items);
  const toys = toysInMotion(items, audio, view.disturb);
  view.resize(camera);
  window.addEventListener('resize', () => view.resize(camera));

  let player, eyeY, phase, ride, perch, focus, pace, manualTorch, muted = false;
  let card, driftX, driftY;
  function torchOn() {
    return manualTorch ?? (player.z < clinic.start + 0.92 && player.z > clinic.end - 0.92);
  }
  function reset() {
    if (focus) focus.open = false;
    card = undefined;
    player = { ...entrance, y: 0 };
    eyeY = 1.61;
    phase = pace = 0;
    ride = perch = focus = null;
    camera.fov = 64;
    camera.updateProjectionMatrix();
  }
  reset();

  function leave() {
    if (ride?.direction && ride.elapsed === 0) ride = null;
    card = undefined;
    if (focus) focus.open = false;
    if (perch) {
      const { at, duration, direction } = perch;
      ride = direction ? perch : { elapsed: 0, duration, at: (t) => at(1 - t) };
      perch = null;
    }
    focus = null;
    camera.fov = 64;
    camera.updateProjectionMatrix();
  }
  function look(dx, dy) {
    if ((ride && (!ride.direction || ride.perch)) || !(dx || dy)) return;
    if (focus && focus.kind !== 'rest') {
      driftX += dx;
      driftY += dy;
      if (Math.hypot(driftX, driftY) < 0.016) return;
      leave();
    }
    player.yaw -= dx;
    player.pitch = clamp(player.pitch - dy, -1.566, 1.54);
  }
  function engage(item) {
    if (!item) return false;
    if (item.grip) return toys.take(item);
    if (item.velocity) {
      toys.push(item, player);
      return true;
    }
    const path = trip(item, { ...player });
    if (path) {
      ride = { elapsed: 0, ...path };
    } else if (['read', 'inspect', 'rest', 'slide'].includes(item.kind) || item.climb) {
      inspect(item);
    } else {
      item.open = !item.open;
      if (item.kind === 'fountain') audio.play('splash', item.root.position.x, item.root.position.z);
    }
    return true;
  }
  function inspect(item) {
    driftX = driftY = 0;
    focus = item;
    if (item.id === 'guide' && camera.aspect < 1) card = 2;
    item.open = true;
  }
  function alternate() {
    if (toys.held?.grip === 'lantern') toys.held.open = !toys.held.open;
    else if (!ride && !perch && !focus) toys.release(player, true, solids);
  }
  function act(key, x = 0, y = 0) {
    if (key === 'reset') return reset();
    if (key === 'leave') return leave();
    if (key === 'alternate' || (key === 'hold' && toys.held)) return alternate();
    if (key === 'torch' || key === 'hold') return manualTorch = !torchOn();
    if (key === 'mute') return muted = audio.mute();
    return useTarget(x, y);
  }
  function pageOrLeave() {
    if (card !== undefined && card !== 1 && camera.aspect < 1) card = (card + 1) % cards.length;
    else leave();
    return true;
  }
  function useTarget(x, y) {
    if (ride || focus || perch) return pageOrLeave();
    const item = select(x, y, toys.held);
    if (toys.held && (!item || item.grip || item.velocity)) return toys.release(player, false, solids);
    return engage(item);
  }
  const read = controls(canvas, act, look, audio.wake);
  function animate(dt) {
    const changed = { depth: false, bounce: false };
    let obstacleMoved = false;
    for (const item of items) {
      if (!item.animate) continue;
      const end = Number(item.open);
      const diff = end - item.fraction;
      if (diff === 0) continue;
      item.fraction += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.83);
      item.animate(ease(item.fraction));
      changed.depth = true;
      if (item.kind === 'shutter' && item.fraction === end) changed.bounce = true;
      if (item.leaf || item.kind === 'push') obstacleMoved = true;
    }
    if (obstacleMoved) solids = footprints(items);
    return changed;
  }
  function followPath(z, dt) {
    const next = advanceTrip(ride, ride.elapsed, z, dt);
    ride.elapsed = next.elapsed;
    Object.assign(player, next.pose);
    if (!next.done) return;
    if (ride.perch && next.elapsed > 0) perch = ride;
    ride = null;
  }
  function walk(dt) {
    const input = read(dt);
    if (ride) {
      followPath(input.z, dt);
      return 0;
    }
    if (!input.x && !input.z) return 0;
    if (perch) {
      if (perch.direction && input.z <= 0) return 0;
      leave();
      return 0;
    }
    if (focus) leave();
    const s = Math.sin(player.yaw), c = Math.cos(player.yaw);
    const step = dt * 2.65 / Math.max(1, Math.hypot(input.x, input.z));
    const q = move(player, (c * input.x + s * input.z) * step, (c * input.z - s * input.x) * step, solids);
    checkExit(q);
    const distance = Math.hypot(q.x - player.x, q.z - player.z);
    Object.assign(player, q, { y: floorAt(q) });
    return distance;
  }
  function checkExit(q) {
    const destination = doorCrossed(player, q);
    if (destination) {
      document.exitPointerLock?.();
      location.assign(destination);
    }
  }
  let lastRing = -1, wasWet = false, travelled = 0;
  function observe(dt, time) {
    const distance = walk(dt);
    const speed = Math.min(1, distance / Math.max(0.001, dt) / 2.65);
    pace += (speed - pace) * (1 - Math.exp(-dt * 15));
    phase += distance * 4.35;
    const sway = reduced.matches ? 0 : pace;
    const wet = player.y < (poolAt(player.z)?.level ?? -3) && (!ride?.sliding || ride.elapsed / ride.duration > 0.936);
    const height = focus?.kind === 'rest' ? 0.81 : 1.61;
    eyeY += (player.y + height - eyeY) * (1 - Math.exp(-dt * 19));
    camera.position.set(player.x, eyeY + sway * 0.023 * Math.sin(phase * 2), player.z);
    camera.rotation.set(player.pitch, player.yaw, sway * 0.009 * Math.cos(phase), 'YXZ');
    if (focus && focus.kind !== 'rest') frame(camera, focus, card);
    camera.updateMatrixWorld();
    footsteps(distance, wet, dt, time, wet ? speed : 0);
  }
  function footsteps(distance, wet, dt, time, wading) {
    const footfall = advanceStride(travelled, wasWet, wet, distance, dt, time - lastRing >= 0.24);
    travelled = footfall.acc;
    audio.frame({ x: player.x, z: player.z, yaw: player.yaw, wading });
    if (wet && (!wasWet || footfall.step)) {
      view.disturb(player.x, player.z, wasWet ? footfall.step : 1.9);
      lastRing = time;
      if (!wasWet) audio.play('splash', player.x, player.z);
    }
    wasWet = wet;
  }
  function updateHands(dt, time) {
    const reading = focus?.kind === 'read';
    if (reading && toys.held) toys.held.root.position.set(player.x, player.y + 0.71, player.z);
    toys.update(dt, time, player, reading ? null : camera, solids);
    stride(player, player.yaw, phase, pace, reading ? null : toys.held, camera);
  }
  let last = performance.now(), target;
  function tick(now) {
    const dt = clamp((now - last) * 0.001, 0, 0.055);
    last = now;
    const time = now * 0.001;
    const changed = animate(dt);
    observe(dt, time);
    for (const curtain of curtains) curtain.draw(player);
    updateHands(dt, time);
    if (!reduced.matches) for (const line of pennants) line.flutter(time);
    for (const root of groups) root.updateMatrixWorld();
    target = select(0, 0, toys.held);
    canvas.style.cursor = target ? 'pointer' : 'grab';
    view.draw(camera, time, dt, items.indexOf(target) + 1, torchOn(), changed, focus);
    requestAnimationFrame(tick);
  }
  window.__pool = {
    position: (id) => items.find((item) => item.id === id)?.root.getWorldPosition(new T.Vector3()),
    state: () => ({ ...player, eye: eyeY, torch: torchOn(), muted, target: target?.id, view: focus?.id, card: cards[card]?.[0],
      holding: toys.held?.id, climbing: !!ride, standing: perch?.perch, active: items.filter((i) => i.open).map((i) => i.id) }),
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
