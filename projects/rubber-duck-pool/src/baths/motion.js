import * as T from 'three';
import { clamp, floorAt, footprints, freeSpace, inPool, main, playPool, poolAt, wetStart } from './plan.js';

const spin = new T.Vector3();
const STRIDE = 0.72;
const deep = { ...main, start: wetStart - 0.45 };

export function advanceStride(acc, wasWet, wet, dist, dt, gapOk) {
  if (!wet) return { acc: 0, wasWet: false, step: null };
  const next = (!wasWet && dist > 0.02 ? Math.max(acc, STRIDE * 0.65) : acc) + Math.max(dist, 0);
  if (dist <= 0 || next < STRIDE || !gapOk) return { acc: next, wasWet: true, step: null };
  const speed = dt > 0 ? dist / dt : 1.5;
  return { acc: Math.min(next - STRIDE, STRIDE * 0.5), wasWet: true, step: 0.72 + 0.1 * clamp(speed, 0.5, 3.5) };
}

export function knock(item, from) {
  const { root, velocity, kind, radius } = item;
  const direction = Math.atan2(root.position.x - from.x, root.position.z - from.z);
  const force = kind === 'ball' ? 4.68 : 3.21 / (0.62 + radius);
  velocity.set(Math.sin(direction) * force, kind === 'ball' ? 2.16 : 0, Math.cos(direction) * force);
}

function collide(a, b) {
  const p = a.root.position, q = b.root.position;
  const dx = q.x - p.x, dz = q.z - p.z, reach = a.radius + b.radius;
  if (dx * dx + dz * dz > reach * reach) return;
  const distance = Math.hypot(dx, dz);
  const x = distance ? dx / distance : 1, z = distance ? dz / distance : 0;
  const overlap = reach - distance;
  const weight = b.radius ** 2 / (b.radius ** 2 + a.radius ** 2);
  p.x -= x * weight * overlap;
  p.z -= z * weight * overlap;
  q.x += x * (1 - weight) * overlap;
  q.z += z * (1 - weight) * overlap;
  const dv = (a.velocity.x - b.velocity.x) * x + (a.velocity.z - b.velocity.z) * z;
  if (dv <= 0) return;
  const impulse = dv * 1.71;
  a.velocity.x -= x * impulse * weight;
  a.velocity.z -= z * impulse * weight;
  b.velocity.x += x * impulse * (1 - weight);
  b.velocity.z += z * impulse * (1 - weight);
}

function contain({ root, radius, velocity }, bounds, restitution) {
  const p = root.position;
  const x = clamp(p.x, radius - bounds.half, bounds.half - radius);
  const z = clamp(p.z, bounds.end + radius, bounds.start - radius);
  if (x !== p.x) velocity.x *= -restitution;
  if (z !== p.z) velocity.z *= -restitution;
  p.x = x;
  p.z = z;
}

export function drift(toys, dt, bounds = playPool) {
  const decay = Math.exp(-dt * 1.21);
  for (const { root, velocity } of toys) {
    root.position.addScaledVector(velocity, (1 - decay) / 1.21);
    velocity.multiplyScalar(decay);
  }
  for (let i = 0; i < toys.length; i++) {
    for (let j = i + 1; j < toys.length; j++) collide(toys[i], toys[j]);
    contain(toys[i], bounds, 0.69);
  }
}

function baseHeight(item) {
  if (item.grip === 'duck') return 0.035;
  return item.radius - item.rise;
}

function floatLevel(item, pool) {
  return pool.level + (item.kind === 'ball' ? item.radius * 0.42 : 0);
}

function land(item, dt) {
  const { root: { position: p }, velocity: v } = item;
  const floor = floorAt(p);
  const pool = poolAt(p.z);
  const waterline = pool && floor < pool.level ? floatLevel(item, pool) : -Infinity;
  const wasFloating = item.floating;
  item.floating = v.y <= 0 && p.y <= waterline;
  if (item.floating) {
    p.y = waterline;
    v.y = 0;
    v.multiplyScalar(Math.exp(-dt * 2.12));
  } else if (p.y < floor + baseHeight(item)) {
    p.y = floor + baseHeight(item);
    const bounce = item.grip === 'duck' ? 0.21 : 0.58;
    v.y = v.y < -0.64 ? -v.y * bounce : 0;
    v.multiplyScalar(Math.exp(-dt * 1.84));
    if (v.lengthSq() < 0.00001) v.setScalar(0);
  }
  return item.floating && !wasFloating;
}

function spinToy({ root, velocity, radius, kind }, dt) {
  const { x, z } = velocity;
  const speed = Math.hypot(x, z);
  if (kind === 'ball' && speed > 0.003) root.rotateOnWorldAxis(spin.set(z, 0, -x).normalize(), speed * dt / radius);
  else root.rotation.y += speed * dt;
}

export function roll(ball, dt, obstacles = []) {
  const { root, velocity: v, radius } = ball;
  const p = root.position;
  if (!v.lengthSq() && !ball.floating) return false;
  const inside = inPool(p) && poolAt(p.z);
  if (freeSpace(p.x + v.x * dt, p.z, radius, obstacles)) p.x += v.x * dt;
  else v.x *= -0.66;
  if (freeSpace(p.x, p.z + v.z * dt, radius, obstacles)) p.z += v.z * dt;
  else v.z *= -0.66;
  p.y += (v.y - 4.905 * dt) * dt;
  v.y -= 9.81 * dt;
  if (inside && p.y < baseHeight(ball)) contain(ball, inside, 0.72);
  const splash = land(ball, dt);
  spinToy(ball, dt);
  return splash;
}

function carry(item, camera, time) {
  const lantern = item.grip === 'lantern';
  const ball = item.grip === 'ball';
  const reach = ball ? item.radius * 2.42 + 0.21 : lantern ? 0.68 : 0.79;
  const hand = ball ? 0.42 : lantern ? 0.59 : 0.51;
  const bob = 0.006 * Math.sin(time * 2.2);
  const pos = item.root.position;
  pos.set(hand * reach * Math.min(camera.aspect / 1.22, 1), -reach * (lantern ? 0.574 : 0.416) + bob, -reach);
  pos.applyMatrix4(camera.matrixWorld);
  if (lantern) pos.y -= 0.059;
  if (ball) pos.y -= item.rise;
  item.root.rotation.set(0, camera.rotation.y - (lantern ? 0 : 0.84), 0.036 * Math.sin(time * 2.8), 'YXZ');
}

function releaseAt(item, player, { x, z, deck, angle }, throwing) {
  const { root, velocity } = item;
  root.rotation.set(0, angle - 0.7, 0);
  if (item.grip === 'lantern') {
    root.position.set(x, deck, z);
    if (deck < poolAt(z)?.level) item.open = false;
    return;
  }
  root.position.set(x, player.y + 1.13 - item.rise, z);
  item.floating = false;
  const power = throwing ? 5.08 : 0;
  const pitch = clamp(player.pitch, -1.1, 1.1);
  const speed = power * Math.cos(pitch);
  velocity.set(-Math.sin(angle) * speed, throwing ? 1.19 + power * Math.sin(pitch) : -0.16, -Math.cos(angle) * speed);
}

function putDown(item, player, toys, solids, throwing) {
  const { radius } = item;
  const lamp = item.grip === 'lantern';
  for (const offset of [0, 0.49, -0.49, 0.96, -0.96, 1.58, -1.58, Math.PI]) {
    const angle = player.yaw + offset;
    const x = player.x - 0.78 * Math.sin(angle);
    const z = player.z - 0.78 * Math.cos(angle);
    const deck = floorAt({ x, z });
    if (!freeSpace(x, z, radius, solids) || !freeSpace((x + player.x) / 2, (z + player.z) / 2, 0.1, solids)) continue;
    if (lamp && Math.abs(player.y - deck) > 0.2) continue;
    if (toys.some(o => o !== item && Math.hypot(o.root.position.x - x, o.root.position.z - z) < radius + o.radius)) continue;
    releaseAt(item, player, { x, z, deck, angle }, throwing);
    return true;
  }
  return false;
}

function floatGroup(group, pool, player, dt, time) {
  drift(group, dt, pool === main ? deep : pool);
  for (const [i, item] of group.entries()) {
    const { root, velocity } = item;
    const p = root.position;
    const t = time * 1.68 + i * 1.61 + p.x * 1.2;
    p.y = floatLevel(item, pool) + Math.sin(t) * 0.018;
    root.rotation.z = Math.sin(t * 0.97) * 0.041 - velocity.x * 0.056;
    root.rotation.x = Math.cos(t * 0.84) * 0.046 + velocity.z * 0.056;
    root.rotation.y += dt * (velocity.x * 0.26 + velocity.z * 0.32);
    if (Math.hypot(player.x - p.x, player.z - p.z) < item.radius + 0.245 && inPool(player) && player.y < 0 && velocity.lengthSq() < 0.4) {
      knock(item, player);
      velocity.y = 0;
    }
  }
}

export function toysInMotion(items, audio, disturb) {
  const toys = items.filter(item => item.velocity);
  const portable = items.filter(item => item.grip || item.velocity);
  let held;
  function take(item) {
    if (held || !item.grip) return false;
    held = item;
    item.velocity?.setScalar(0);
    if (item.grip === 'lantern') item.open = true;
    const { x, z } = item.root.position;
    if (item.grip === 'duck') audio.play('duck', x, z);
    if (item.floating) {
      disturb(x, z, 0.61);
      item.floating = false;
    }
    return true;
  }
  function release(player, throwing, solids = footprints(items)) {
    if (!held || !putDown(held, player, portable, solids, throwing)) return false;
    held = undefined;
    return true;
  }
  function ripple(item, sound) {
    const { x, z } = item.root.position;
    disturb(x, z, 1);
    audio.play(sound, x, z);
  }
  function push(item, player) {
    knock(item, player);
    if (item.floating) ripple(item, item.grip === 'duck' ? 'duck' : 'splash');
  }
  function rollLoose(item, loose, dt, solids) {
    if (roll(item, dt, solids)) ripple(item, 'splash');
    for (const other of loose) {
      if (Math.abs(other.root.position.y - item.root.position.y) < item.radius + other.radius) collide(item, other);
    }
    loose.push(item);
  }
  function update(dt, time, player, camera, solids = footprints(items)) {
    if (held && camera) carry(held, camera, time);
    const groups = new Map();
    const loose = [];
    for (const item of toys) {
      if (item === held) continue;
      if (item.floating) {
        const pool = poolAt(item.root.position.z);
        if (!groups.has(pool)) groups.set(pool, []);
        groups.get(pool).push(item);
      } else rollLoose(item, loose, dt, solids);
    }
    for (const [pool, group] of groups) floatGroup(group, pool, player, dt, time);
  }
  return { push, take, release, update, get held() { return held; } };
}
