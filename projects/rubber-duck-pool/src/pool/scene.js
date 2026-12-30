// Pool Jelly — the pool's things as one parts mesh (@lid/diorama: parts.js). Part 0 is everything that never
// moves (scenery.js); the ring over the chosen duck and the hourglass's sand are parts of their own, posed
// every frame. The ducks and the hats they wear are drawn instanced by their own layers (renderer.js).
import { partsBuilder, A, MAT, setPart } from '@lid/diorama/parts.js';
import { buildStill, buildSandTop, buildSandHeap } from './scenery.js';
import { PROPELLER, DESIGNS, MAX_DUCKS } from './ducks.js';
import { HAT_RANGES, BLADES, headTransform, bladeTransform } from './hats.js';
import { DUCK_SHAPE } from './duck-shape.js';
import { habit, given, STARLIGHT } from './habits.js';
import { lookCode } from './house.js';
import { daylight } from './daylight.js';
import { duckBase, hatBase, HAT_FLOATS } from './renderer.js';
import { glassAt, skipperAt } from './props.js';
import { P } from './layout.js';

const SKIPPER = { colour: DESIGNS.findIndex((d) => d.id === '08-snorkel_diver'), hat: 0, look: null };   // it keeps the boat; it is no guest of the pool's

/** Build the whole mesh. Returns { mesh, parts }. */
export function buildScene() {
  const B = partsBuilder();
  const parts = {};
  B.part(0);
  buildStill(B, P.rng(5));
  parts.sandTop = B.newPart(); buildSandTop(B);
  parts.sandHeap = B.newPart(); buildSandHeap(B);
  parts.stream = B.newPart(); B.col('#f0a62a').mat(MAT.MATTE).cyl(1, 1, 5, 1, false);
  const mesh = B.done();
  parts.duckBase = duckBase(mesh);   // the ducks' instance data starts after every part's (renderer.js duckBase)
  parts.hatBase = hatBase(mesh);     // the worn hats' and blades' instance data starts after the ducks' (renderer.js hatBase)
  parts.duckRuns = [];
  parts.hatRuns = [];
  return { mesh, parts };
}

/** Pose everything that moves, write each duck's instance data for the duck layer ordered by design, and write one hat
 * instance per duck that wears something ordered by hat (plus one blade instance per propeller wearer). Populates
 * parts.duckRuns and parts.hatRuns. L: this frame's daylight (daylight.js), the page's own. crew: with the duck that keeps
 * the boat. Returns how many ducks. */
export function poseScene(buf, parts, W, L = daylight(W.day.hour), crew = false) {
  const F = W.floaters, o = [0, 0, 0];
  const leant = (d, m) => (d.lean && d.colour !== STARLIGHT ? A.mul(m, A.t(0, d.lean.about, 0), A.rz(d.lean.up), A.rx(d.lean.roll), A.t(0, -d.lean.about, 0)) : m);   // on a ride, or thrown (world.js)
  const small = (m, k) => (k === undefined || k === 1 ? m : A.mul(m, A.t(0, 0.03 * (1 - k), 0), A.s(k)));   // about where the water comes to on it
  const posed = W.ducks.map((d) => ({ d, m: d.pose ?? small(given(d, habit(d, leant(d, A.q(d.body.q, F.origin(d.body, o), 1)), W, L)), d.size) }));   // three designs have a habit (habits.js); in the pool house it stands as house.js has it
  const active = (crew && posed.length < MAX_DUCKS ? [...posed, { d: SKIPPER, m: skipperAt(W) }] : posed.slice()).sort((a, b) => a.d.colour - b.d.colour);
  const runs = [];
  for (let i = 0; i < active.length; i++) {
    const { d, m } = active[i], at = parts.duckBase + 16 * i, prev = runs[runs.length - 1];
    for (let k = 0; k < 12; k++) buf[at + k] = m[k];
    buf[at + 12] = d.colour; buf[at + 13] = buf[at + 14] = 0;
    buf[at + 15] = lookCode(d);
    if (prev?.colour === d.colour) prev.count++;
    else runs.push({ colour: d.colour, firstInstance: i, count: 1 });
  }
  parts.duckRuns = runs;
  const hatted = posed.filter(({ d }) => d.hat > 0).sort((a, b) => a.d.hat - b.d.hat);
  const hatRuns = [], props = [];
  for (let i = 0; i < hatted.length; i++) {
    const { d, m } = hatted[i], spec = HAT_RANGES[d.hat], h = headTransform(m, d.colour);
    const at = parts.hatBase + HAT_FLOATS * i;
    for (let k = 0; k < 12; k++) buf[at + k] = h[k];
    const prev = hatRuns[hatRuns.length - 1];
    if (prev && prev.hat === d.hat) prev.count++;
    else hatRuns.push({ hat: d.hat, id: spec.id, firstInstance: i, count: 1, firstIndex: spec.firstIndex, indexCount: spec.indexCount });
    if (d.hat === PROPELLER) props.push({ d, h });
  }
  if (props.length > 0) {
    const firstInstance = hatted.length;
    for (let j = 0; j < props.length; j++) {
      const { d, h } = props[j], b = bladeTransform(h, d.spin || 0);
      const at = parts.hatBase + HAT_FLOATS * (firstInstance + j);
      for (let k = 0; k < 12; k++) buf[at + k] = b[k];
    }
    hatRuns.push({ hat: PROPELLER, id: 'blades', blades: true, firstInstance, count: props.length, firstIndex: BLADES.firstIndex, indexCount: BLADES.indexCount });
  }
  parts.hatRuns = hatRuns;
  // the hourglass's sand, running from the top bulb into the heap (its frame and glass are props: props.js glassAt)
  const g = W.glass, M = glassAt(W);
  const top = Math.cbrt(1 - g.s), heap = Math.cbrt(g.s), wide = Math.min(1.2, 1.4 - 0.4 * top);   // lower in its bulb the sand still reaches the glass, which narrows more slowly than the sand sinks
  setPart(buf, parts.sandTop, top > 0.05 ? A.mul(M, A.t(0, 0.255, 0), A.s(top * wide, top, top * wide)) : null);
  setPart(buf, parts.sandHeap, heap > 0.05 ? A.mul(M, A.t(0, 0.048, 0), A.s(Math.min(1, heap * 1.25), heap, Math.min(1, heap * 1.25))) : null);
  setPart(buf, parts.stream, !g.turn && g.s > 0 && g.s < 1 ? A.mul(M, A.seg([0, 0.25, 0], [0, 0.048 + 0.125 * heap, 0], 0.0022)) : null);
  return active.length;
}

/** Issue a duck layer's drawIndexed calls: one for each run of ducks of a design that has any of `part` ('solid' or 'clear'). */
export function drawDucks(pass, f, part = 'solid') {
  for (const r of f.duckRuns ?? []) {
    const [first, count] = DUCK_SHAPE.designs[DESIGNS[r.colour].id][part];
    if (count > 0) pass.drawIndexed(count, r.count, first, 0, r.firstInstance);
  }
}

/** Issue the hat layer's drawIndexed calls: one draw per hat kind worn over its instance run, plus one for the propeller blades. */
export function drawHats(pass, f) {
  if (!f.hatRuns) return;
  for (const r of f.hatRuns) {
    if (r.count > 0 && r.indexCount > 0) pass.drawIndexed(r.indexCount, r.count, r.firstIndex, 0, r.firstInstance);
  }
}
