// The words by the things in the pool house (house-view.js): in every window each stands clear of the others, of the
// window's edges and of the timer's face. Read from what is drawn on the page's sheet, as the eye has it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/pool/world.js';
import { TAN } from '../src/pool/house-plan.js';
import { inHouse } from '../src/pool/house.js';

const WINDOWS = [[1440, 860], [1920, 1080], [1024, 700], [800, 600], [1280, 520], [844, 390], [390, 844], [360, 640]], CLEAR = 6, EDGE = 18;
const nothing = () => {};

class El extends EventTarget {
  style = {}; dataset = {}; hidden = false; value = ''; parts = new Map(); classList = { add: nothing, remove: nothing, toggle: nothing, contains: () => false };
  constructor(sheet = null) { super(); this.sheet = sheet; }
  querySelector(q) { if (!this.parts.has(q)) this.parts.set(q, new El(q === '.house-ink' ? this.sheet : null)); return this.parts.get(q); }
  getContext() { return this.g ??= new Proxy({ canvas: { width: 0, height: 0 } }, { get: (o, k) => (k in o ? o[k] : k === 'getTransform' ? () => ({ a: 1 }) : (...a) => this.sheet?.(k, a)), set: (o, k, v) => { o[k] = v; return true; } }); }
  append() {} remove() {} setAttribute() {} setPointerCapture() {} matches() { return false; } contains() { return false; } focus() {} show() {} close() {}
}

/** The house at a station in a window W by H: its words as drawn; or what do_(tap, world, run) gives, tap(id, how) being a press on a word. */
async function drawn(W, H, station, do_) {
  const words = [], pad = Math.ceil(Math.min(40, Math.max(25, W * 0.0205)) * 0.4);
  const sheet = (what, a) => { if (what === 'clearRect') words.length = 0; else if (what === 'drawImage' && a[5] > -5000) words.push([a[5] + pad, a[6] + pad, a[5] + a[7] - pad, a[6] + a[8] - pad]); };
  const made = [], old = {}, put = { innerWidth: W, innerHeight: H, devicePixelRatio: 1, window: new EventTarget(), matchMedia: () => ({ matches: false }), document: { activeElement: null, createElement: () => { made.push(new El(made.length ? null : sheet)); return made.at(-1); } } };
  for (const k in put) { old[k] = globalThis[k]; globalThis[k] = put[k]; }
  try {
    const { createHouseView } = await import('../src/pool/house-view.js');
    const world = createWorld({ seed: 5, visit: 1, arrivals: false, ducks: 6 }), cam = { az: 0, el: 0, dist: 1, target: [0, 0, 0], shift: [0, 0], fov: 0.6 };
    const toPx = (p) => {
      const { az, el, dist, target } = cam, back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], q = world.block.toWorld(p).map((v, i) => v - target[i] - back[i] * dist);
      const z = -(q[0] * back[0] + q[1] * back[1] + q[2] * back[2]), k = H / 2 / Math.tan(cam.fov / 2) / z, right = [Math.cos(az), 0, -Math.sin(az)], up = [-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)];
      return z > 0 ? [W / 2 + k * (q[0] * right[0] + q[2] * right[2]), H / 2 - k * (q[0] * up[0] + q[1] * up[1] + q[2] * up[2])] : null;
    };
    const view = createHouseView({ root: new El(), world, cam, view: { toPx, lookFrom: nothing }, fallback: new El(), before: nothing, after: nothing, calm: () => true, signal: new AbortController().signal });
    const run = (s) => { for (let t = 0; t < s; t += 0.05) { world.step(6); view.steer(0.05); view.frame(0.05, []); } };
    view.enter(); run(3); assert.equal(view.phase, 'in'); view.visit(station); run(6);
    if (do_) {
      const dialog = made[0].querySelector('dialog');
      // as the browser does it: the panel is told first, and what is under the pointer only if the panel lets it pass
      const send = (type, [x, y], on, detail) => { let stopped = false; const e = () => Object.defineProperty(Object.assign(new Event(type), { clientX: x, clientY: y, detail, pointerId: 1, stopPropagation: () => { stopped = true; } }), 'target', { value: on }); dialog.dispatchEvent(e()); if (!stopped && on !== dialog) on.dispatchEvent(e()); };
      const tap = (id, how = ['pointerdown', 'pointerup', 'click'], detail = 1) => {
        const at = view.words()[id], under = ({ hidden, className, style: { transform, width, height } }) => { const [l, t] = /^on /.test(className) && !hidden && transform ? transform.match(/-?\d+/g).map(Number) : [Infinity, 0]; return at[0] >= l && at[0] <= l + parseInt(width) && at[1] >= t && at[1] <= t + parseInt(height); };
        const on = made.findLast(under) ?? dialog; for (const type of how) send(type, at, on, detail); run(0.1);
      };
      return do_(tap, world, run);
    }
    const at = inHouse('tan', TAN.dial.at), dial = toPx(at), rim = toPx([at[0] + TAN.dial.r, at[1], at[2]]);
    return { words: words.slice(), ids: view.words(), dial, r: rim && Math.hypot(rim[0] - dial[0], rim[1] - dial[1]) };
  } finally { for (const k in old) globalThis[k] = old[k]; }
}

for (const [W, H] of WINDOWS) test(`the pool house's words keep clear of one another and of the edges at ${W}x${H}`, async () => {
  for (const station of ['room', 'tan', 'valves', 'pump', 'blend']) {
    const { words, ids, dial, r } = await drawn(W, H, station);
    assert.ok(words.length >= 2 && ids.back, `${station}: ${Object.keys(ids)}`);
    words.forEach((a, i) => {
      const edge = Math.min(a[0], a[1], W - a[2], H - a[3]); assert.ok(edge >= EDGE, `${station}: ${edge.toFixed(0)} px from the edge`);
      for (const b of words.slice(i + 1)) { const gap = Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]); assert.ok(gap >= CLEAR, `${station}: two words ${gap.toFixed(1)} px apart, ${[a, b].map((q) => q.map(Math.round))}`); }
    });
    if (station === 'tan') {
      const t = words.reduce((m, q) => (Math.hypot((q[0] + q[2]) / 2 - ids.dial[0], (q[1] + q[3]) / 2 - ids.dial[1]) < Math.hypot((m[0] + m[2]) / 2 - ids.dial[0], (m[1] + m[3]) / 2 - ids.dial[1]) ? q : m));
      const off = Math.hypot(Math.max(t[0] - dial[0], 0, dial[0] - t[2]), Math.max(t[1] - dial[1], 0, dial[1] - t[3])); assert.ok(off >= r, `Timer lies ${(r - off).toFixed(0)} px over its own dial`);
    }
  }
});

for (const [W, H] of [[1280, 520], [844, 390], [360, 640]]) test(`a press on a word does what the word says at ${W}x${H}`, async () => {
  const lands = (id) => (tap, world, run) => { tap(id); run(4); return world.house.station; };
  for (const station of ['room', 'tan', 'valves', 'pump', 'blend']) for (const id of Object.keys((await drawn(W, H, station)).ids)) {
    const to = station === 'room' ? id.replace('to-', '') : id === 'back' ? 'room' : station;
    if (station !== 'room' || id !== 'back') assert.equal(await drawn(W, H, station, lands(id)), to, `${id} at ${station}`);
  }
  const turned = (id) => (tap, world) => { const calls = [], own = world.house.turn; world.house.turn = (k, ...a) => { calls.push(k); return own.call(world.house, k, ...a); }; tap(id); return calls; };
  for (const id of ['red', 'mint', 'lever']) assert.deepEqual(await drawn(W, H, 'valves', turned(id)), [id]);
});

test('a press on the pump\'s word works it, and one that is broken off leaves the next press its own', async () => {
  const trod = await drawn(844, 390, 'pump', (tap, world, run) => { run(12); const calls = [], own = world.house.foot; world.house.foot = (on) => { calls.push(on); return own.call(world.house, on); }; tap('pedal', ['pointerdown', 'pointercancel']); tap('back'); run(4); return [calls, world.house.station]; });
  assert.deepEqual(trod, [[true, false], 'room']);
  assert.equal(await drawn(844, 390, 'pump', (tap, world, run) => { run(12); tap('pedal'); tap('back', ['click'], 0); run(4); return world.house.station; }), 'room', 'a key on "Step back" after a press on the word');
});

test('on the sunbed "Wear one" puts one on, "Take it off" takes it off, and "Timer" winds the timer on and starts it', async () => {
  const [wore, off, on] = await drawn(1440, 860, 'tan', (tap, world, run) => { run(12); const T = world.house.tan; tap('plain'); const wore = T.wear; tap('plain'); const off = T.wear; tap('dial'); run(1.5); return [wore, off, T.on]; });
  assert.ok(wore); assert.equal(off, null); assert.equal(on, true);
});
