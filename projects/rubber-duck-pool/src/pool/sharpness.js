// How many pixels the picture is drawn in: fewer where the GPU cannot give sixty pictures a second, more where it has time to
// spare. Only the pictures' own times are asked (a GPU's clock falls when it has little to do, so how long its work took says
// nothing about how much more it could do): slow, and it is a step less; smooth for a while, and one more is tried, a failed
// try waiting three times as long for the next.

export const STEPS = [0.4, 0.55, 0.75, 1, 1.25, 1.5];   // of the pixels there would be (view.js)
const SLOW = 1 / 48, LOOK = 40, FEW = 8, MANY = 0.13, SOME = 0.05, WAIT = 5, LONGEST = 400;   // a slow picture (s), how many are looked at (after a second, fewer will do), how many of them slow is too many (and for a step just tried), and the wait before one more is tried

export function createSharpness(steps = STEPS) {
  let at = steps.indexOf(1), top = steps.length - 1, seen = 0, slow = 0, since = 0, smooth = 0, wait = WAIT, tried = false, pinned = 0;
  const go = (d) => { at += d; tried = d > 0; seen = slow = since = smooth = 0; return true; };
  return {
    get k() { return pinned || steps[at]; },
    /** One picture took dt seconds: whether k has changed. */
    frame(dt) {
      if (pinned || !(dt > 0)) return false;
      seen++; if (dt > SLOW) slow++; smooth += dt; since += dt;
      if (seen < LOOK && !(since > 1 && seen >= FEW)) return false;
      const some = slow > SOME * seen, many = slow > (tried ? SOME : MANY) * seen; seen = slow = since = 0;
      if (many) { if (tried) wait = Math.min(LONGEST, wait * 3); return at > 0 && go(-1); }
      if (some) smooth = 0;
      if (smooth < wait) return false;
      tried = false;   // the step it is on has held
      return at < top && go(1);
    },
    /** The last step more gave no more pixels: the screen has no more. */
    full() { if (at > 0) { at--; top = at; tried = false; } },
    /** Always k, whatever it takes (a still picture, a measurement); 0: by the pictures' times again. */
    pin(k) { pinned = k; },
  };
}
