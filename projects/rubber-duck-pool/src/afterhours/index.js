import * as T from 'three';
import { engine } from './engine.js';
import { hall } from './room.js';
import { floorAt, move, doorCrossed } from './walk.js';

const canvas = document.querySelector('canvas');
const camera = new T.PerspectiveCamera(66, 1, 0.035, 110);
function start() {
  if (!canvas.getContext('webgl2', { powerPreference: 'high-performance' })) {
    document.querySelector('aside').textContent =
      '이 맵에는 WebGL 2가 필요합니다. 브라우저에서 하드웨어 가속을 켜고 새로고침해 주세요.';
    return;
  }
  const renderer = engine(canvas, hall());
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  let p, yaw, pitch, eye, phase;
  function reset() {
    p = { x: 4.55, z: 13.35 };
    yaw = 0.39;
    pitch = -0.16;
    eye = 1.59;
    phase = 0;
  }
  reset();
  const keys = new Set();
  const walking = (on) => document.body.classList.toggle('walking', on);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function look(dx, dy) {
    yaw -= dx;
    pitch = T.MathUtils.clamp(pitch - dy, -1.55, 1.5);
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') walking(false);
    if (e.code === 'KeyR') reset();
    if (!['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;
    e.preventDefault();
    keys.add(e.code);
    walking(true);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  const fingers = new Map();
  let stick = [0, 0];
  window.addEventListener('blur', () => {
    keys.clear();
    fingers.clear();
    stick = [0, 0];
    walking(false);
  });
  document.addEventListener('pointerlockchange', () => walking(!!document.pointerLockElement));
  canvas.addEventListener('pointerdown', (e) => {
    if (document.pointerLockElement === canvas) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      move: e.pointerType === 'touch' && e.clientX < innerWidth / 2,
    });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === canvas) {
      look(e.movementX * 0.003, e.movementY * 0.003);
      return;
    }
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    walking(true);
    if (finger.move) stick = [(e.clientX - finger.x) / 55, (e.clientY - finger.y) / 55];
    else {
      look((e.clientX - finger.lastX) * 0.003, (e.clientY - finger.lastY) * 0.003);
      finger.lastX = e.clientX;
      finger.lastY = e.clientY;
    }
  });
  function release(e) {
    const f = fingers.get(e.pointerId);
    if (f?.move) stick = [0, 0];
    fingers.delete(e.pointerId);
    if (!f || e.type !== 'pointerup' || Math.hypot(e.clientX - f.x, e.clientY - f.y) > 4) return;
    if (e.pointerType === 'mouse' && canvas.requestPointerLock) canvas.requestPointerLock()?.catch(() => walking(false));
    else walking(false);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  function step(dt) {
    look(axis('ArrowRight', 'ArrowLeft') * dt * 1.7, axis('ArrowDown', 'ArrowUp') * dt * 1.5);
    const x = axis('KeyD', 'KeyA') + stick[0],
      z = axis('KeyS', 'KeyW') + stick[1];
    const d = (dt * 2.25) / Math.max(1, Math.hypot(x, z)),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const q = move(p, d * (c * x + s * z), d * (c * z - s * x));
    const destination = doorCrossed(p, q);
    if (destination) {
      document.exitPointerLock?.();
      location.assign(destination);
    }
    const distance = Math.hypot(q.x - p.x, q.z - p.z);
    phase += distance * 4.5;
    p = q;
    eye += (floorAt(p) + 1.59 - eye) * (1 - Math.exp(-16 * dt));
    const speed = dt > 0 ? distance / (dt * 2.25) : 0;
    const bob = reduced.matches ? 0 : speed;
    camera.position.set(p.x, eye - bob * 0.022 * Math.cos(phase * 2), p.z);
    camera.rotation.set(pitch, yaw, bob * 0.01 * Math.sin(phase), 'YXZ');
    renderer.walk(camera, phase, speed, dt);
  }
  window.__pool = { state: () => ({ ...p, yaw, pitch, eye }) };
  let last = performance.now();
  renderer.start((now) => {
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    step(dt);
    renderer.draw(camera, now * 0.001, dt);
  });
}
start();
