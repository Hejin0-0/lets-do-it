// Rubber Duck Pool — three designs' habits, small, the same every time and never explained. The cow faces the light
// that casts the shadows (the sun, the moon once the sun is well down), whatever its body does, and when that light goes
// from the one to the other it turns round to the new one at a duck's pace; the snow globe is upside down after every
// other turn of the hourglass, and turns over with it; the citrus, afloat, sinks to its chin and comes up again, slowly,
// out of time with the water, its breath fading in as it settles in the water and out as it leaves it (taken up, set on
// land or a prop, off on a ride). They are drawn only (scene.js poses the duck from its body, then this): the world's
// bodies float as they always do, and each habit is a function of the world's own clock, hour and hourglass and of how
// the duck was drawn the frame before, so a replay draws them the same and a pool without these three is drawn exactly
// as before.
import { DESIGNS } from './ducks.js';

const design = (id) => DESIGNS.findIndex((d) => d.id === id);
export const COW = design('06-cow'), GLOBE = design('22-snow-globe'), CITRUS = design('15-citrus');
export const BREATH = 9, DEEP = 0.07;   // the citrus: seconds a breath, and how far under it goes at the bottom of one
const EASE = 0.8;   // the citrus: seconds its breath takes to fade in, or out, as it goes afloat or leaves the water
const TURN = 1;     // the cow: its fastest turn, radians a second; it slows into the light's way over its last SETTLE s
const SETTLE = 0.5, MID = 0.0875;   // MID: half the duck's height (duck-shape.js bounds): the globe turns over about its middle
// the cows' and the citruses' frame before: { c: its design, t: the world's time then, face: a cow's heading, w: a
// citrus's breath, 0..1 }
const was = new WeakMap();

/** Afloat: free in the water, neither held nor on a ride nor resting on the ground (a shore, a step) with water round it. */
const afloat = (d) => d.state === 'float' && d.body.state !== 'held' && d.body.submerged > 0 && d.body.ground > 0.1;

/** The habit's share of how duck d is drawn in world W under this frame's daylight L (daylight.js): m, its body's
 * transform (A.q), turned or moved in place. Returns m. */
export function habit(d, m, W, L) {
  if (d.colour === GLOBE) {   // half a roll about its own length for each turn of the hourglass, the one turning now as it turns
    const g = W.glass, k = (g.turns || 0) + g.turn * g.turn * (3 - 2 * g.turn);
    if (k % 2 === 0) return m;
    const c = Math.cos(Math.PI * k), s = Math.sin(Math.PI * k);
    for (let r = 0; r < 12; r += 4) {   // m · (up to its middle) · A.rx(πk) · (back down)
      const y = m[r + 1], z = m[r + 2];
      m[r + 3] += MID * ((1 - c) * y - s * z); m[r + 1] = c * y + s * z; m[r + 2] = c * z - s * y;
    }
    return m;
  }
  if (d.colour !== COW && d.colour !== CITRUS) return m;
  const to = d.colour === COW ? Math.atan2(-L.dir[2], L.dir[0]) : 0, wet = d.colour === CITRUS && afloat(d) ? 1 : 0;
  let s = was.get(d);
  // first drawn, the clock gone back, or the duck given this design since: as it is now
  if (!s || W.time < s.t || s.c !== d.colour) was.set(d, (s = { c: d.colour, t: W.time, face: to, w: wet }));
  const dt = W.time - s.t;
  s.t = W.time;
  if (d.colour === COW) {   // turned about the upright through its origin till its beak points the way it faces, which turns toward the light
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
