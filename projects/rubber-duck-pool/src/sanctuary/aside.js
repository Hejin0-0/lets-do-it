// Has backroom.js work in another thread, while this one builds the shaders.
import { BufferAttribute } from 'three/webgpu';

const LONG = 30000; // ms: without an answer for so long, it has stopped
let hand = null, shut = false, opened = false, n = 0, clock = 0, known = new WeakMap(); // the points the backroom has already
const waiting = new Map(), due = new WeakMap(); // geometries whose triangles it is thinning out: by which job

/** Opens the backroom. Its script only loads while this thread is idle, so do it before the long work starts. */
export function openBackroom() {
  if (hand || shut) return;
  try { hand = new Worker(new URL('./backroom.js', import.meta.url), { type: 'module' }); } catch (e) { giveUp(e); return; }
  hand.onmessage = ({ data: { n: k, made, why } }) => { if (why) console.error('The backroom failed at one job:', why); const one = waiting.get(k); waiting.delete(k); one?.ok(made); heard(); };
  hand.onerror = hand.onmessageerror = giveUp;
}
const close = () => { clearTimeout(clock); hand?.terminate(); hand = null; known = new WeakMap(); };
/** Something was asked or answered: the next answer is waited for, and once the page is open the last one closes the backroom. */
function heard() { clearTimeout(clock); if (waiting.size) clock = setTimeout(giveUp, LONG, new Error('no answer')); else if (opened) close(); }
/** Without it the page is as good, only slower: the shapes stay whole and the sky open. */
function giveUp(e) { console.error('The backroom stopped:', e.message); shut = true; close(); const left = [...waiting.values()]; waiting.clear(); left.forEach(({ ok }) => ok(null)); }

function ask(job, give) {
  openBackroom(); if (!hand) return Promise.resolve(null);
  const one = { n: ++n }; one.answer = new Promise((ok) => { one.ok = ok; }); waiting.set(n, one);
  try { hand.postMessage({ n, ...job }, give); heard(); } catch (e) { giveUp(e); }
  return one.answer;
}

/** What each place sees of the sky (skyBytes); null when the backroom is shut. */
export const skyAside = (solid) => ask({ solid }, [solid.buffer]);

/** Leaves `geometry` only the triangles of `from` that `fewer` leaves; `from` may itself still be waiting for its own. */
export function thinOut(geometry, from, error, rules) {
  const { attributes: { position: at }, index } = from, give = [], job = { error, rules, shape: known.get(at), of: due.get(from) };
  if (!job.of && index) job.index = index.array.slice(0, index.count);
  if (!job.shape) {
    known.set(at, job.shape = n + 1);
    job.points = at.array instanceof Float32Array && !at.isInterleavedBufferAttribute ? at.array.slice(0, at.count * 3) : Float32Array.from({ length: at.count * 3 }, (_, i) => at.getComponent(Math.floor(i / 3), i % 3));
    give.push(job.points.buffer);
  }
  if (job.index) give.push(job.index.buffer);
  due.set(geometry, n + 1);
  ask(job, give).then((left) => { due.delete(geometry); if (left) geometry.setIndex(new BufferAttribute(left, 1)); });
}

/** Resolves when all that was asked is done; from then on the backroom opens only for what is still asked. */
export async function allDone() {
  opened = true;
  while (waiting.size) await Promise.all([...waiting.values()].map((w) => w.answer));
  close();
}
