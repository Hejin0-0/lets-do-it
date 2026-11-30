// Rubber Duck Pool — three designs' habits, small, the same every time and never explained. The cow faces the light
// that casts the shadows (the sun, the moon once the sun is well down), whatever its body does; the snow globe is
// upside down after every other turn of the hourglass, and turns over with it; the citrus sinks to its chin and comes
// up again, slowly, out of time with the water. They are drawn only (scene.js poses the duck from its body, then this):
// the world's bodies float as they always do, and each habit is a function of the world's own clock, hour and
// hourglass, so a replay draws them the same and a pool without these three is drawn exactly as before.
import { A } from '@lid/diorama/parts.js';
import { DESIGNS } from './ducks.js';
import { daylight } from './daylight.js';

const design = (id) => DESIGNS.findIndex((d) => d.id === id);
export const COW = design('06-cow'), GLOBE = design('22-snow-globe'), CITRUS = design('15-citrus');
export const BREATH = 9, DEEP = 0.07;   // the citrus: seconds a breath, and how far under it goes at the bottom of one
const MID = 0.0875;   // half the duck's height (duck-shape.js bounds): the globe turns over about its middle

/** The habit's share of a duck's drawn transform: m (its body's, A.q) as it is drawn, for duck d in world W. */
export function habit(d, m, W) {
  if (d.colour === COW) {   // turned about the upright through its origin till its beak points at the light
    const L = daylight(W.day.hour).dir, h = Math.atan2(-m[8], m[0]), to = Math.atan2(-L[2], L[0]);
    const o = [m[3], m[7], m[11]];
    return A.mul(A.t(...o), A.ry(to - h), A.t(-o[0], -o[1], -o[2]), m);
  }
  if (d.colour === GLOBE) {   // half a roll about its own length for each turn of the hourglass, the one turning now as it turns
    const g = W.glass, k = (g.turns || 0) + g.turn * g.turn * (3 - 2 * g.turn);
    return k % 2 ? A.mul(m, A.t(0, MID, 0), A.rx(Math.PI * k), A.t(0, -MID, 0)) : m;
  }
  if (d.colour === CITRUS && d.state === 'float' && d.body.state !== 'held') {   // a slow breath, its own, only afloat
    const y = -DEEP * (0.5 - 0.5 * Math.cos((2 * Math.PI * W.time) / BREATH));
    return A.mul(A.t(0, y, 0), m);
  }
  return m;
}
