import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { SphereGeometry } from 'three/webgpu';
import { backroom, fewer, simplifierReady } from '../src/sanctuary/backroom.js';

/** The backroom without a thread: what is sent is copied or handed over as between threads, and it is ready late. */
class Room {
  take = backroom((answer) => setTimeout(() => this.over || this.onmessage({ data: answer })), new Promise((ok) => { setTimeout(ok, 20); }).then(() => simplifierReady));
  constructor() { Room.last = this; }
  postMessage(job, give) { this.take(structuredClone(job, { transfer: give })); }
  terminate() { this.over = true; }
}
let copy = 0;
/** Fresh modules for each test (a backroom that gave up stays shut), with `Room` as the browser's Worker. */
async function withWorker(t, Worker) {
  globalThis.Worker = Worker; t.after(() => { delete globalThis.Worker; });
  t.mock.method(console, 'error', () => {});
  const aside = await import(`../src/sanctuary/aside.js?${++copy}`), ball = new SphereGeometry(1, 48, 32);
  const coarser = (from, error) => { const g = from.clone(); g.setAttribute('position', from.attributes.position); g.setIndex(from.index); aside.thinOut(g, from, error); return g; };
  return { ...aside, ball, coarser };
}

test('a coarser shape made from one still being thinned out is as if made after it, however late the backroom is ready', async (t) => {
  const { allDone, ball, coarser } = await withWorker(t, Room), all = ball.index.count, some = coarser(ball, 0.01), few = coarser(some, 0.05);
  assert.equal(some.index.count, all, 'whole until the answer comes');
  await allDone();
  const points = ball.attributes.position.array, first = fewer({ points, index: ball.index.array, error: 0.01 });
  assert.deepEqual([...some.index.array], [...first]);
  assert.deepEqual([...few.index.array], [...fewer({ points, index: first, error: 0.05 })]);
  assert.ok(few.index.count < some.index.count && some.index.count < all && Room.last.over);
});

for (const [how, Worker] of Object.entries({
  'its script does not load, before anything is asked': class { constructor() { queueMicrotask(() => this.onerror({ message: '404' })); } postMessage() {} terminate() {} },
  'its script stops at the first job': class { postMessage() { setTimeout(() => this.onerror({ message: 'stopped' })); } terminate() {} },
  'the browser gives no thread': class { constructor() { throw new Error('not allowed'); } },
  'there is no such thing': undefined,
  'it takes a job and never answers': class { postMessage() {} terminate() {} },
  'a job cannot be sent': class { postMessage() { throw new Error('cannot be cloned'); } terminate() {} },
  'the simplifier does not start': class { take = backroom((answer) => setTimeout(() => this.onmessage({ data: answer })), Promise.reject(new Error('no wasm'))); postMessage(job) { this.take(job); } terminate() {} },
})) test(`the page opens with the shapes whole when ${how}`, { timeout: 5000 }, async (t) => {
  if (how.includes('never')) { mock.timers.enable({ apis: ['setTimeout'] }); t.after(() => mock.timers.reset()); }
  const { openBackroom, allDone, skyAside, ball, coarser } = await withWorker(t, Worker), other = new SphereGeometry(2, 40, 30), whole = other.index.count;
  openBackroom(); await null;
  const some = coarser(ball, 0.01), few = coarser(some, 0.05), apart = coarser(other, 0.05), sky = how.includes('simplifier') ? null : skyAside(new Float32Array(4));
  if (how.includes('never')) setImmediate(() => mock.timers.tick(30001));
  await allDone();
  assert.equal(await sky, null);
  assert.ok(some.index === ball.index && few.index.count === ball.index.count && apart.index.count === whole);
  assert.equal(coarser(ball, 0.02).index, ball.index); await allDone();
});

test('what is asked after the page has opened is done too, and the backroom closes by itself when that was all', async (t) => {
  const { allDone, ball, coarser } = await withWorker(t, Room); coarser(ball, 0.01); await allDone();
  const first = Room.last, late = coarser(ball, 0.05); assert.ok(first.over && Room.last !== first && !Room.last.over);
  await t.waitFor(() => assert.ok(late.index.count < ball.index.count && Room.last.over));
});
