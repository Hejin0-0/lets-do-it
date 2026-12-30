import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { A } from '@lid/diorama/parts.js';
import { PLACEMENTS, decodeProps } from '../src/pool/props.js';
import { RESORT_SHAPES } from '../src/pool/resort-shapes.js';
import { P } from '../src/pool/layout.js';
import { createSettings } from '../src/pool/settings.js';
import { createCoolerState } from '../src/pool/cooler-state.js';
import { lidState, stepLid, strike, lidLook, mixCam, seatEye, seatLook, lidModels } from '../src/pool/lid.js';
import { gaze } from '../src/pool/seat-choices.js';

const eyeOf = (c) => { const ce = Math.cos(c.el); return [c.target[0] + c.dist * ce * Math.sin(c.az), c.target[1] + c.dist * Math.sin(c.el), c.target[2] + c.dist * ce * Math.cos(c.az)]; };
const near = (a, b, e = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} is not ${b}`));

test('leaning in: the eye goes straight from the seat to the lid, and turns the short way', () => {
  for (const [i, s] of P.SEATS.entries()) {
    const up = gaze({ az: 0, el: 0, dist: 1, target: [0, 0, 0] }, s.eye, s.look, 1), l = lidLook(i, 16 / 9), down = gaze(up, l.eye, l.at, 1);
    near(eyeOf(mixCam(up, down, 0)), s.eye); near(eyeOf(mixCam(up, down, 1)), l.eye);
    for (const k of [0.25, 0.5, 0.75]) near(eyeOf(mixCam(up, down, k)), s.eye.map((v, j) => v + (l.eye[j] - v) * k));
    let last = up.az; for (let k = 0; k <= 1; k += 0.1) { const { az } = mixCam(up, down, k); assert.ok(Math.abs(az - last) < 0.5); last = az; }
  }
});

test('a narrow window looks at the lid from farther back', () => {
  const away = (a) => { const l = lidLook(0, a); return Math.hypot(...l.eye.map((v, i) => v - l.at[i])); };
  assert.equal(away(16 / 9), away(1.3)); assert.ok(away(0.46) > away(1.3) * 1.4);
});

test('seated, the things on the lid are in view in every window, and a wide one keeps the seat\'s own look', () => {
  const tan = Math.tan(17 * Math.PI / 180);
  for (const [i, s] of P.SEATS.entries()) for (const aspect of [21 / 9, 16 / 9, 4 / 3, 1, 0.75, 0.46]) {
    const eye = seatEye(i, aspect), look = seatLook(i, aspect), f = look.map((v, k) => v - eye[k]), n = Math.hypot(...f), d = f.map((v) => v / n), h = Math.hypot(d[0], d[2]);
    const right = [-d[2] / h, 0, d[0] / h], up = [-d[1] * d[0] / h, h, -d[1] * d[2] / h], c = [s.side[0], s.y + 0.2, s.side[1]].map((v, k) => v - eye[k]), dot = (a) => a.reduce((t, v, k) => t + v * c[k], 0);
    const x = dot(right) / dot(d) / (tan * aspect), y = dot(up) / dot(d) / tan;
    assert.ok(Math.abs(x) < 0.8 && Math.abs(y) < 0.92, `${s.id} at ${aspect.toFixed(2)}: ${x.toFixed(2)}, ${y.toFixed(2)}`);
    if (aspect > 2) near(look, s.look, 1e-6);
  }
});

test('nothing stands between the leaning eye and the lid, on a desktop or a phone', () => {
  const raw = readFileSync(new URL('../public/props/resort.bin', import.meta.url)), { V, I } = decodeProps(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), RESORT_SHAPES);
  const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** Whether the line from e along d (to its end) goes through the triangle a, b, c. */
  const through = (e, d, a, b, c) => {
    const u = sub(b, a), v = sub(c, a), p = cross(d, v), det = dot(u, p); if (Math.abs(det) < 1e-12) return false;
    const s = sub(e, a), x = dot(s, p) / det, q = cross(s, u), y = dot(d, q) / det, t = dot(v, q) / det;
    return x >= 0 && y >= 0 && x + y <= 1 && t > 0 && t < 1;
  };
  for (const [i, seat] of P.SEATS.entries()) for (const aspect of [16 / 9, 0.46]) {
    const { eye } = lidLook(i, aspect), rays = [[0, 0], [-0.1, 0], [0.1, 0], [0, -0.1], [0, 0.1]].map(([x, z]) => sub([seat.side[0] + x, seat.y + 0.3, seat.side[1] + z], eye));
    for (const p of PLACEMENTS.filter((q) => q.at && !/^(cooler|lid_)/.test(q.model) && Math.hypot(q.at[0] - eye[0], q.at[2] - eye[2]) < 2.5)) {
      const m = RESORT_SHAPES.models[p.model], M = A.mul(A.t(...p.at), A.ry(p.yaw), A.s(p.scale)); if (!m) continue;
      const W = Array.from({ length: m.vertices }, (_, k) => A.apply(M, [0, 1, 2].map((n) => V[(m.vertex + k) * 10 + n])));
      for (let k = m.index; k < m.index + m.indices; k += 3) for (const d of rays) assert.ok(!through(eye, d, W[I[k]], W[I[k + 1]], W[I[k + 2]]), `${p.model} at ${p.at.map((x) => x.toFixed(2))} is before the lid of ${seat.id} at ${aspect.toFixed(2)}`);
    }
  }
});

test('the cooler with the things on it is shut and stays shut until they move', () => {
  const c = createCoolerState(3);
  assert.equal(c.toggle(1), true);
  c.lock(1); assert.equal(c.isOpen(1), false); assert.equal(c.toggle(1), false); assert.equal(c.isOpen(1), false);
  c.lock(0); assert.equal(c.toggle(1), true); assert.equal(c.toggle(0), false);
});

test('the bell goes down when struck and comes back, and stays down while the boat is out', () => {
  const L = lidState(), still = { volume: 0.7, out: false, fresh: false, lift: false, here: true };
  strike(L); stepLid(L, 0.05, still); assert.ok(L.press > 0.8);
  for (let i = 0; i < 90; i++) stepLid(L, 1 / 60, still);
  assert.equal(L.press, 0); assert.ok(Math.abs(L.sway) < 1e-6);
  for (let i = 0; i < 90; i++) stepLid(L, 1 / 60, { ...still, out: true });
  assert.equal(L.press, 1);
});

test('settings are kept, and a value that is not one is left at its default', () => {
  const kept = new Map(), store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const a = createSettings(store);
  assert.equal(a.get('sound'), 7); assert.equal(a.set('sound', 3), true); assert.equal(a.set('words', 'Large'), true); assert.equal(a.set('sound', 11), false); assert.equal(a.set('words', 'Huge'), false);
  const b = createSettings(store); assert.equal(b.get('sound'), 3); assert.equal(b.get('words'), 'Large');
  for (const bad of ['{', 'null', '[]', '{"sound":"loud","words":4,"__proto__":{"move":"x"}}']) { store.setItem([...kept.keys()][0], bad); const c = createSettings(store); assert.equal(c.get('sound'), 7); assert.equal(c.get('words'), 'Small'); assert.equal(c.get('move'), 'Full'); }
  assert.equal(createSettings(null).set('sound', 0), true);
  assert.equal(createSettings({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }).get('sound'), 7);
});

test("every flat face of the things faces outward: a cover lit from above is not black", () => {
  const { V, vertices } = lidModels().lid_book;
  for (let q = 0; q < vertices; q++) {
    const [x, y, z] = V.subarray(q * 10, q * 10 + 3), n = V.subarray(q * 10 + 3, q * 10 + 6);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-3, `no normal at ${[x, y, z]}`);
    if (y > .02099 && Math.abs(x) < .05 && Math.abs(z) < .06) assert.ok(n[1] > -.01, `faces down at ${[x, y, z]}`);
  }
});
