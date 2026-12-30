export const HOUR_STEP = 0.25;
export const HOUR_MAX = 24 - HOUR_STEP;

export function clockText(hour) {
  const remainder = hour % 24, wrapped = remainder < 0 ? remainder + 24 : remainder;
  const minutes = Math.min(1439, Math.floor(wrapped * 60));
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function duckOptions(ducks) {
  const names = new Set(ducks.map(d => d.name)), used = new Set();
  return ducks.map(d => {
    let label = d.name, n = 2;
    if (used.has(label)) {
      do { label = `${d.name} (${n++})`; } while (used.has(label) || names.has(label));
    }
    used.add(label);
    return { id: d.id, label };
  });
}

export function createDuckChoice() {
  let watched = null, notice = null;
  return {
    view(ducks, selected) {
      const live = ducks.includes(selected) ? selected : null;
      if (live) notice = null;
      else if (watched && !ducks.includes(watched)) notice = 'The duck you were watching has left.';
      watched = live;
      return { options: duckOptions(ducks), value: live ? live.id : null, notice };
    },
    forget() { watched = null; notice = null; },
  };
}

export function chooseDuck(world, id) {
  if (id === null) { world.selected = null; return true; }
  const duck = world.ducks.find(d => d.id === id);
  if (!duck) return false;
  world.selected = duck;
  return true;
}

export function chooseHour(world, hour) {
  if (!Number.isFinite(hour)) return null;
  world.setHour(((hour % 24) + 24) % 24);
  return world.day.hour;
}

const GAZE_MIN_DIST = 0.01, GAZE_POLE_MARGIN = 1e-6;
const HEAD = { az: 1.1, el: 0.45, near: 2.6 };   // how far a sitter's head turns to either side, up and down (radians), and how much closer they can look
const eases = (x, most) => most * Math.tanh(x / most);   // gives less and less toward the end of the neck

/** The sitter's own look round, on top of the seat's gaze: turn(az, el) and zoom(k) as the player asks; frame(dt, at, still)
 * moves toward it (at: what the seat's gaze has gone to; something new there is looked at straight), and { az, el, near } is where the head is. */
export function createHead() {
  let want = { az: 0, el: 0, near: 1 }, fresh = 0, seen = null;
  const head = {
    az: 0, el: 0, near: 1,
    turn(az, el) { want.az = Math.max(-2 * HEAD.az, Math.min(2 * HEAD.az, want.az + az)); want.el = Math.max(-2 * HEAD.el, Math.min(2 * HEAD.el, want.el + el)); fresh = 0.4; },
    zoom(k) { want.near = Math.max(1, Math.min(HEAD.near, want.near / k)); fresh = 0.4; },
    straight() { want = { az: 0, el: 0, near: 1 }; },
    frame(dt, at = null, still = false) {
      if (at !== seen) { if (at) head.straight(); seen = at; }
      const k = still ? 1 : 1 - Math.exp(-dt * (fresh > 0 ? 16 : 3.5)); fresh -= dt;   // under the hand at once; by itself at its leisure
      head.az += (eases(want.az, HEAD.az) - head.az) * k; head.el += (eases(want.el, HEAD.el) - head.el) * k; head.near += (want.near - head.near) * k;
    },
  };
  return head;
}
/** cam with its eye where it is, turned by az and el. */
export function turned(cam, az, el) {
  const dir = (a, e) => [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)], was = dir(cam.az, cam.el), to = { az: cam.az + az, el: Math.max(-1.2, Math.min(1.35, cam.el + el)) }, now = dir(to.az, to.el);
  return { ...cam, ...to, target: cam.target.map((v, i) => v + cam.dist * (was[i] - now[i])) };
}

/** Turn around a fixed world-space eye; cam's angles describe the direction from target to eye. */
export function gaze(cam, eye, at, k) {
  const d = eye.map((v, i) => v - at[i]), length = Math.hypot(...d), horizontal = Math.hypot(d[0], d[2]);
  const wantAz = horizontal ? Math.atan2(d[0], d[2]) : cam.az;
  const wantEl = length ? Math.atan2(d[1], horizontal) : cam.el;
  const limit = Math.PI / 2 - GAZE_POLE_MARGIN, elGoal = Math.max(-limit, Math.min(limit, wantEl));
  const turn = ((wantAz - cam.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const az = cam.az + k * turn, el = cam.el + k * (elGoal - cam.el);
  const dist = k === 0 ? cam.dist : Math.max(GAZE_MIN_DIST, cam.dist + k * (Math.max(GAZE_MIN_DIST, length) - cam.dist));
  const ce = Math.cos(el), dir = [ce * Math.sin(az), Math.sin(el), ce * Math.cos(az)];
  return { az, el, dist, target: eye.map((v, i) => v - dist * dir[i]) };
}
