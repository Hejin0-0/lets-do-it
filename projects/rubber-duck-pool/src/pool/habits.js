// Rubber Duck Pool — three designs' habits, small, the same every time and never explained. The starlight duck, a moon on
// its head, faces the light that casts the shadows (the sun, the moon once the sun is well down), whatever its body does,
// and when that light goes from the one to the other it turns round to the new one at a duck's pace; the bottle with a ship
// in it is upside down after every other turn of the hourglass, and turns over with it; the yuzu duck, afloat, sinks to its
// chin and comes up again, slowly, out of time with the water, its breath fading in as it settles in the water and out as
// it leaves it (taken up, set on land or a prop, off on a ride). They are drawn only (scene.js poses the duck from its body,
// then this): the world's bodies float as they always do, and each habit is a function of the world's own clock, hour and
// hourglass and of how the duck was drawn the frame before, so a replay draws them the same and a pool without these three
// is drawn exactly as before.
import { DESIGNS } from './ducks.js';

const design = (id) => DESIGNS.findIndex((d) => d.id === id);
export const STARLIGHT = design('14-starlight_aurora'), BOTTLE = design('03-bottle_ship'), YUZU = design('07-yuzu_onsen');
export const BREATH = 9, DEEP = 0.07;   // the yuzu: seconds a breath, and how far under it goes at the bottom of one
const EASE = 0.8;   // the yuzu: seconds its breath takes to fade in, or out, as it goes afloat or leaves the water
const TURN = 1;     // the starlight: its fastest turn, radians a second; it slows into the light's way over its last SETTLE s
const SETTLE = 0.5, MID = 0.0875;   // MID: half the duck's height (duck-shape.js bounds): the bottle turns over about its middle
// the starlights' and the yuzus' frame before: { c: its design, t: the world's time then, face: a starlight's heading, w: a
// yuzu's breath, 0..1 }
const was = new WeakMap();

/** Afloat: free in the water, neither held nor on a ride nor resting on the ground (a shore, a step) with water round it. */
const afloat = (d) => d.state === 'float' && d.body.state !== 'held' && d.body.submerged > 0 && d.body.ground > 0.1;

/** The habit's share of how duck d is drawn in world W under this frame's daylight L (daylight.js): m, its body's
 * transform (A.q), turned or moved in place. Returns m. */
export function habit(d, m, W, L) {
  if (d.colour === BOTTLE) {   // half a roll about its own length for each turn of the hourglass, the one turning now as it turns
    const g = W.glass, k = (g.turns || 0) + g.turn * g.turn * (3 - 2 * g.turn);
    if (k % 2 === 0) return m;
    const c = Math.cos(Math.PI * k), s = Math.sin(Math.PI * k);
    for (let r = 0; r < 12; r += 4) {   // m · (up to its middle) · A.rx(πk) · (back down)
      const y = m[r + 1], z = m[r + 2];
      m[r + 3] += MID * ((1 - c) * y - s * z); m[r + 1] = c * y + s * z; m[r + 2] = c * z - s * y;
    }
    return m;
  }
  if (d.colour !== STARLIGHT && d.colour !== YUZU) return m;
  const to = d.colour === STARLIGHT ? Math.atan2(-L.dir[2], L.dir[0]) : 0, wet = d.colour === YUZU && afloat(d) ? 1 : 0;
  let s = was.get(d);
  // first drawn, the clock gone back, or the duck given this design since: as it is now
  if (!s || W.time < s.t || s.c !== d.colour) was.set(d, (s = { c: d.colour, t: W.time, face: to, w: wet }));
  const dt = W.time - s.t;
  s.t = W.time;
  if (d.colour === STARLIGHT) {   // turned about the upright through its origin till its beak points the way it faces, which turns toward the light
    const off = Math.atan2(Math.sin(to - s.face), Math.cos(to - s.face));   // the short way round
    s.face += Math.sign(off) * Math.min(TURN * dt, Math.abs(off) * (1 - Math.exp(-dt / SETTLE)));
    const a = s.face - Math.atan2(-m[8], m[0]), c = Math.cos(a), n = Math.sin(a);
    for (let j = 0; j < 3; j++) { const x = m[j], z = m[8 + j]; m[j] = c * x + n * z; m[8 + j] = c * z - n * x; }   // A.ry(a) · m
    return m;
  }
  s.w += Math.max(-dt / EASE, Math.min(dt / EASE, wet - s.w));   // a slow breath, its own, only afloat
  const e = s.w * s.w * (3 - 2 * s.w);
  m[7] -= e * DEEP * (0.5 - 0.5 * Math.cos((2 * Math.PI * W.time) / BREATH));
  return m;
}

const SPRING = 28.3, DAMP = 0.22, GIVE = 2.2, JOLT = 0.1, MOST = 0.2, AT = 0.04;   // its bounce (radians a second, how soon it dies away), how much a jolt squeezes, the jolt a tick it does not feel, the most it is squeezed, how high up that is about
/** A rubber duck gives: a tap, a landing or a knock (its speed changing at once) squeezes it and it springs back, long and
 * thin on its way up; in a hand it stays a little squeezed. One tick of it. */
export function give(d, dt, held) {
  const v = d.body.v, q = (d.give ??= { x: 0, v: 0, was: v.slice() });
  const jolt = Math.min(2.2, Math.hypot(v[0] - q.was[0], v[1] - q.was[1], v[2] - q.was[2])) - JOLT; q.was[0] = v[0]; q.was[1] = v[1]; q.was[2] = v[2];
  if (jolt > 0 && !held) q.v -= GIVE * jolt;
  q.v += (-SPRING * SPRING * (q.x + (held ? 0.06 : 0)) - 2 * DAMP * SPRING * q.v) * dt; q.x = Math.max(-MOST, Math.min(MOST, q.x + q.v * dt));
  if (Math.abs(q.x) + Math.abs(q.v) < 1e-4) q.x = q.v = 0;
}
/** m, the duck's transform, with that in it: as much wider as it is shorter. */
export function given(d, m) {
  const x = (d.give?.x ?? 0) * (DESIGNS[d.colour].soft ?? 1); if (!x) return m;
  const y = 1 + x, w = 1 / Math.sqrt(y);
  for (let r = 0; r < 12; r += 4) { m[r + 3] += m[r + 1] * AT * (1 - y); m[r] *= w; m[r + 1] *= y; m[r + 2] *= w; }
  return m;
}
