import * as T from 'three';
import { clamp, floorAt, footprints, hall, inPool, main, playPool, wetStart } from './plan.js';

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

export function drift(toys, dt) {
  const decay = Math.exp(-dt * 1.21);
  for (const { root, velocity } of toys) {
    root.position.addScaledVector(velocity, (1 - decay) / 1.21);
    velocity.multiplyScalar(decay);
  }
  for (let i = 0; i < toys.length; i++) {
    for (let j = i + 1; j < toys.length; j++) collide(toys[i], toys[j]);
    contain(toys[i], playPool, 0.69);
  }
}

function land(ball, deck, dt) {
  const { root: { position: p }, velocity: v, radius } = ball;
  const water = inPool(p) && deck < main.level;
  const floating = water && v.y <= 0 && p.y < main.level + radius * 0.54;
  const splash = !ball.floating && floating;
  ball.floating = floating;
  if (floating) {
    p.y = main.level + radius * 0.42;
    v.y = 0;
    v.multiplyScalar(Math.exp(-dt * 2.12));
  } else if (p.y < deck + radius) {
    p.y = deck + radius;
    v.y = v.y < -0.64 ? -v.y * 0.58 : 0;
    v.multiplyScalar(Math.exp(-dt * 1.84));
  }
  return splash;
}

export function roll(ball, dt, obstacles = []) {
  const { root, velocity: v, radius } = ball;
  const p = root.position;
  if (v.lengthSq() < 0.00001 && !ball.floating) return false;
  const wasIn = inPool(p);
  for (const axis of ['x', 'z']) {
    const other = axis === 'x' ? 'z' : 'x';
    const next = p[axis] + v[axis] * dt;
    if (obstacles.some(b => Math.abs(next - b[axis]) < (axis === 'x' ? b.w : b.d)
        && Math.abs(p[other] - b[other]) < (axis === 'x' ? b.d : b.w))) v[axis] *= -0.66;
    else p[axis] = next;
  }
  p.y += (v.y - 4.905 * dt) * dt;
  v.y -= 9.81 * dt;
  if (wasIn && p.y < radius) contain(ball, main, 0.72);
  else contain(ball, hall, 0.77);
  const deck = floorAt(p);
  const splash = land(ball, deck, dt);
  const speed = Math.hypot(v.x, v.z);
  if (speed > 0.003) root.rotateOnWorldAxis(spin.set(v.z, 0, -v.x).normalize(), speed * dt / radius);
  return splash;
}

export function toysInMotion(items, audio, ring) {
  const obstacles = items.filter(item => item.solid || item.leaf);
  const toys = items.filter((item) => item.kind === 'float');
  const duck = items.find((item) => item.kind === 'duck');
  const ball = items.find((item) => item.kind === 'ball');
  function ripple(item, time, sound) {
    const { x, z } = item.root.position;
    ring.set(x, z, time);
    audio.play(sound, x, z);
  }
  function push(item, player, time) {
    knock(item, player);
    if (item.kind !== 'ball' || item.floating) ripple(item, time, item.id.includes('duck') ? 'duck' : 'splash');
  }
  function update(dt, time, player) {
    if (player.z < playPool.start + 6 && player.z > playPool.end - 6) {
      drift(toys, dt);
      for (const [i, item] of toys.entries()) {
        const { root, velocity } = item;
        const p = root.position;
        const t = time * 1.68 + i * 1.61 + p.x * 1.2;
        p.y = playPool.level + Math.sin(t) * 0.024;
        root.rotation.z = Math.sin(t * 0.97) * 0.041 - velocity.x * 0.056;
        root.rotation.x = Math.cos(t * 0.84) * 0.046 + velocity.z * 0.056;
        root.rotation.y += dt * (velocity.x * 0.26 + velocity.z * 0.32);
        if (Math.hypot(player.x - p.x, player.z - p.z) < item.radius + 0.245 && inPool(player) && player.y < 0) {
          if (velocity.lengthSq() < 0.4) knock(item, player);
        }
      }
    }
    duck.root.position.addScaledVector(duck.velocity, dt);
    duck.velocity.multiplyScalar(Math.exp(-dt * 1.71));
    contain(duck, deep, 0.54);
    duck.root.position.y = main.level + 0.01 * Math.sin(time * 2);
    duck.root.rotation.y += duck.velocity.length() * dt * 1.14;
    duck.root.rotation.x = 0.06 * Math.cos(time) + 0.075 * duck.velocity.length();
    if (ball.velocity.lengthSq() > 0 && roll(ball, dt, footprints(obstacles))) ripple(ball, time, 'splash');
  }
  return { push, update };
}
