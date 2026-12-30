// What goes on in the pool house: a duck that comes in with the player, and four stations. The capsule tans it (glasses or
// a sticker leave their mark; too long and it is over-baked, and makes for the pool in a cloud of smoke), the valves send
// pressure out to the pools (soap bubbles, a race down the slide, a whirlpool), the foot pump blows it up (just right and
// it bounces on the water; too far and it is off round the room like a balloon) and the blender makes a glowing potion, or
// a bottle for the shelf, which can be set adrift for a reply. Nothing here is lost for good: every mishap wears off.
// The world steps it (world.js) and props.js draws its things where housePose says; the camera and the controls are
// house-view.js's. Deterministic: chance is the world's.
import { A } from '@lid/diorama/parts.js';
import { HOUSE, TAN, VALVES, PUMP_BENCH as BENCH, BLEND, DIAL_MAX, TANNED, PUMPED, dialTurn, gaugeTurn } from './house-plan.js';
import { P } from './layout.js';
import { JETTY } from './island.js';
import { oceanAt } from './ocean.js';
import { DESIGNS, HATS, PROPELLER } from './ducks.js';

const PI = Math.PI, SHADES = HATS.findIndex((h) => h.id === 'shades'), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const ROOT = A.t(...HOUSE.at);
const FRAME = { room: ROOT, ...Object.fromEntries(Object.entries(HOUSE.stations).map(([k, s]) => [k, A.mul(ROOT, A.t(...s.at), A.ry(s.yaw))])) };
/** A point in a station's lengths ('room': the house's) as a point of the block. */
export const inHouse = (station, p) => A.apply(FRAME[station], p);
const local = (station, p) => inHouse(station, p).map((v, i) => v - HOUSE.at[i]);   // in the house's lengths

export const KINDS = ['shell', 'star', 'gem', 'fruit'], ROOM_FOR = 3, SHELF = HOUSE.shelf.z.length;
export const MODEL_OF = { shell: ['shell', 0.34], star: ['starfish', 0.36], gem: ['hs_gem', 1], fruit: ['hs_fruit', 1] };
export const COLOUR = { shell: [0.90, 0.42, 0.40], star: [0.95, 0.30, 0.08], gem: [0.10, 0.62, 0.72], fruit: [1.0, 0.50, 0.04] };   // linear
/** The rare ducks (DESIGNS) that answer a bottle of each kind, once every page is found: the ship, the two from the sky, the
 * crystal, and the music box, its brass the colour of the fruit. */
export const ANSWERS = Object.fromEntries(Object.entries({ shell: ['03-bottle_ship'], star: ['12-mini_astronaut', '14-starlight_aurora'], gem: ['13-koi_pond_crystal'], fruit: ['15-clockwork_musicbox'] })
  .map(([kind, ids]) => [kind, ids.map((id) => DESIGNS.findIndex((d) => d.id === id))]));
/** Where the duck sits at each station: its place, the way it faces and its size there. */
const SIZE = 0.62;
const SPOT = {
  room: { p: [HOUSE.rug[0] - 0.02, HOUSE.rug[1] + 0.012, HOUSE.rug[2]], ry: -PI / 2 + 0.4, s: SIZE },
  tan: { p: local('tan', [0.02, TAN.bed, 0.012]), ry: 0, s: 0.56 },
  valves: { p: [-0.40, HOUSE.floor + 0.002, 0.10], ry: PI - 0.5, s: SIZE },
  pump: { p: local('pump', BENCH.duck), ry: PI, s: 0.56 },
  bench: { p: local('pump', [BENCH.duck[0] - 0.02, BENCH.duck[1], BENCH.duck[2] + 0.075]), ry: PI - 0.5, s: 0.56 },   // off the nozzle, mended
  blend: { p: local('blend', [0.03, BLEND.top, 0.035]), ry: -PI / 2 - 0.2, s: 0.46 },
  jug: { p: local('blend', [BLEND.jug[0], BLEND.floor + 0.004, BLEND.jug[1]]), ry: -PI / 2, s: 0.40 },
  door: { p: [0, 0.40, 0.72], ry: -PI / 2, s: SIZE },
};
const HOP = 0.55, JET = 2.6, SPIN = 2.4, BAKED = 75, BRONZED = 240, MINI = 45, GLOWS = 120, REPLY = 40, SPRINGY = 150;   // seconds; SPRINGY: how long a well-pumped duck bounces on the water
const LEAK = 0.05, SQUIRT = 0.115, HELD = 1.1;   // the valves' pressure lost a second; the air in one step on the pump; how long the needle must stand in the green

/** W: the world; o: { rand, fly(d, from, to, T, H) -> sends duck d through the air to land in the big pool, grab(d), arrive(design | null, spread) -> a new duck of a rare design, dropped in over the pool (spread: how far from its middle, 0 to 1),
 * waits() -> whether an answer waits to be fetched from the sea, every page being found }. */
export function createHouse(W, { rand, fly, grab, arrive, waits }) {
  const H = {
    shown: false, inside: false, door: 0, doorTo: 0, station: 'room',
    guest: null, soap: 0, boost: 0, whirl: 0, shelf: [], sea: null, reply: 0, sent: null, promised: false,   // sent: the kind of the bottle that waits for its reply; promised: this visit's gift is that reply
    tan: null, valves: null, pump: null, blend: null,
  };
  const say = (what, more = {}) => W.events.push({ type: 'house', what, ...more });
  const puff = (kind, p, n = 1, big = 1) => W.events.push({ type: 'puff', kind, at: p, n, big });
  const guestAt = () => { const p = H.guest.pose.p; return [p[0] + HOUSE.at[0], p[1] + HOUSE.at[1], p[2] + HOUSE.at[2]]; };
  const fresh = () => {
    H.tan = { lid: 1, left: 0, heat: 0, on: false, glow: 0, wear: null, done: null };
    H.valves = { red: 0, mint: 0, lever: 0, go: { red: 0, mint: 0 }, psi: 0, needle: 0, last: null, vent: 0, stiff: 1 };
    H.pump = { air: 0, foot: 0, down: false, held: 0, needle: 0, on: false };
    H.blend = { items: [], level: 0, on: 0, lid: 0, lidV: 0, knob: 0, potion: null, col: [1, 1, 1], pour: 0 };
  };
  fresh();

  // ----- the duck -----
  const still = (name) => { const s = SPOT[name]; return { p: s.p.slice(), ry: s.ry, rz: 0, rx: 0, s: [s.s, s.s, s.s] }; };
  /** Over to a spot in an arc. */
  function hop(name, { T = HOP, h = 0.16, spin = 0, then = null } = {}) {
    const g = H.guest; if (!g) return;
    g.spot = null; g.move = { a: g.pose, to: name, b: still(name), t: 0, T, h, spin, then };
    W.events.push({ type: 'squeak', id: g.d.id, colour: g.d.colour, x: HOUSE.at[0], z: HOUSE.at[2] });
  }
  const guests = () => W.ducks.filter((d) => d.state === 'float' && d.hat !== PROPELLER && d.body.state !== 'held');
  /** A duck comes in at the door: the one being watched if it can, or any that floats. False when none is free. */
  function invite(d = null) {
    if (H.guest) return true;
    const free = guests(); d = d && free.includes(d) ? d : free.includes(W.selected) ? W.selected : free[Math.floor(rand() * free.length)];
    if (!d) return false;
    grab(d); d.state = 'house'; d.size = SIZE;
    H.guest = { d, hat: d.hat, spot: 'door', move: null, pose: still('door'), jet: 0, dizzy: 0 };
    hop('room', { T: 0.8, h: 0.10 });
    return true;
  }
  /** It goes out by the door and through the air into the big pool. */
  function out(why = 'out') {
    const g = H.guest; if (!g) return false;
    const { d } = g; H.guest = null; d.pose = null; d.house = why;
    if (H.tan.wear === 'shades') d.hat = SHADES;
    if (d.look?.kind) d.look.t = d.look.T; else d.look = null;
    H.tan.wear = null; H.pump.on = false; H.pump.air = 0;
    const a = inHouse('room', [0, 0.42, 0.80]), to = [P.DROP[0] + (rand() - 0.5) * 1.4 + 0.8, P.LU + 0.02, P.DROP[2] + (rand() - 0.5) * 0.9 + 0.7];
    fly(d, a, to, why === 'baked' ? 1.25 : 1.7, why === 'baked' ? 1.0 : 1.35);
    say('out', { why, id: d.id });
    return true;
  }

  // ----- the capsule -----
  function wear(k) {
    const T = H.tan, g = H.guest; if (!g || T.on || !['shades', 'sun', 'star'].includes(k)) return false;
    T.wear = T.wear === k ? null : k;
    g.d.hat = T.wear === 'shades' ? SHADES : g.hat === SHADES ? 0 : g.hat;
    g.d.look = T.wear && T.wear !== 'shades' ? { kind: 0, wear: T.wear, t: 9, T: 9 } : null; T.heat = 0;   // from the beginning again
    say('wear', { k: T.wear });
    return true;
  }
  /** Set the timer: the lid comes down and the lamps are lit; 0 stops them. */
  function dial(s) {
    const T = H.tan; if (!H.guest || H.guest.spot !== 'tan') return false;
    T.left = clamp(s, 0, DIAL_MAX);
    if (T.left > 0) { if (!T.on) { T.on = true; T.done = null; say('tanning'); } } else if (T.on) stop();
    return true;
  }
  /** The timer's hand set down somewhere, before it is let go. */
  function set(s) { const T = H.tan; if (T.on) return; s = clamp(s, 0, DIAL_MAX); if (Math.round(s) !== Math.round(T.left)) say('notch'); T.left = s; }
  /** A press on the duck: it hops where it stands. */
  function poke() { const g = H.guest; if (g?.spot) hop(g.spot, { h: 0.10, T: 0.36 }); }
  function stop() { const T = H.tan; if (!T.on) return false; T.on = false; T.left = 0; T.done = T.heat < TANNED[0] ? 'pale' : T.heat <= TANNED[1] ? 'bronze' : 'baked'; say('ding'); return true; }
  function stepTan(dt) {
    const T = H.tan, g = H.guest;
    T.lid = clamp(T.lid + (T.on ? -dt : dt) / 0.45); T.glow = clamp(T.glow + (T.on && T.lid < 0.05 ? dt / 0.35 : -dt / 0.5));
    if (T.on && T.lid <= 0) {
      T.heat += dt; T.left = Math.max(0, T.left - dt);
      if (T.heat > TANNED[1] && rand() < dt * 26) puff('smoke', inHouse('tan', [(rand() - 0.5) * 0.32, 0.27, 0.03]));   // the sign that it has been long enough
      if (T.left <= 0) stop();
    }
    if (!T.done || T.lid < 0.85 || !g || g.spot !== 'tan') return;
    const done = T.done, d = g.d; T.done = null;
    if (done === 'pale') { say('pale'); return; }
    const mark = T.wear;
    g.made = done; d.look = { kind: done === 'baked' ? 2 : 1, wear: mark, t: 1e9, T: done === 'baked' ? BAKED : BRONZED }; T.heat = 0;
    if (mark === 'shades') { d.hat = 0; T.took = 1.6; } else T.wear = null;   // the glasses come off for a moment: what they covered stayed pale
    say(done);
    if (done === 'baked') { puff('smoke', guestAt(), 14); hop('room', { T: 0.75, h: 0.30, spin: 1, then: () => { g.pant = 1.3; } }); } else hop('tan', { T: 0.5, h: 0.06 });
  }

  // ----- the valves -----
  /** Turn one of them by so many radians; the last one turned says where the pressure goes. */
  function turn(id, by, byHand = false) {   // byHand: it goes with the hand; else it is spun, and runs on
    const V = H.valves; if (!['red', 'mint', 'lever'].includes(id)) return false;
    if (id === 'lever') { V.pull = 1; say('lever'); } else { if (byHand) V[id] += by; else V.go[id] += by; if ((V.stiff += Math.abs(by)) > 1.1) { V.stiff = 0; say('valve'); } }
    if (V.vent > 0) return false;
    V.last = id; V.psi = clamp(V.psi + Math.abs(by) * 0.24, 0, 1);
    if (!byHand) W.events.push({ type: 'gurgle', x: HOUSE.at[0] + HOUSE.stations.valves.at[0], z: HOUSE.at[2] });
    if (V.psi >= 1) { V.vent = 3.2; const what = { red: 'soap', mint: 'boost', lever: 'whirl' }[id]; H[what] = { soap: 12, boost: 9, whirl: 11 }[what]; say(what); }
    return true;
  }
  function stepValves(dt) {
    const V = H.valves; for (const k of ['red', 'mint']) { const d = V.go[k] * Math.min(1, dt * 7); V[k] += d; V.go[k] -= d; }
    V.needle += (V.psi - V.needle) * Math.min(1, dt * 6); V.pull = Math.max(0, (V.pull ?? 0) - dt / 0.5); V.lever += (ease(V.pull) - V.lever) * Math.min(1, dt * 14);
    V.vent = Math.max(0, V.vent - dt); V.psi = Math.max(0, V.psi - dt * (V.vent > 0 ? 0.32 : LEAK));
    for (const k of ['soap', 'boost', 'whirl']) H[k] = Math.max(0, H[k] - dt);
  }

  // ----- the foot pump -----
  function foot(down) {
    const U = H.pump; if (U.down === !!down) return false;
    U.down = !!down; if (down) say('foot');
    if (down && H.guest?.spot === 'pump' && U.on) { U.air += SQUIRT; U.held = 0; W.events.push({ type: 'plop', x: HOUSE.at[0], z: HOUSE.at[2] }); }
    return true;
  }
  function stepPump(dt) {
    const U = H.pump, g = H.guest, on = g?.spot === 'pump';
    U.foot += ((U.down ? 1 : 0) - U.foot) * Math.min(1, dt * 22); U.needle += (clamp(U.air) + 0.012 * Math.sin(W.time * 31) * U.air - U.needle) * Math.min(1, dt * 12);
    if (!on) { if (!g || g.spot) U.air = Math.max(0, U.air - dt); return; }
    if (!U.on) { if (!U.flat) say('flat'); U.flat = (U.flat ?? 0) + dt; if (U.flat > 0.9) { U.on = true; U.flat = 0; U.air = 0.06; } else return; }   // it lets its air out first
    U.air = Math.max(0.04, U.air - dt * 0.028 * (1 + U.air));
    if (U.air > PUMPED[0] && U.air < PUMPED[1]) { if ((U.held += dt) > HELD) { U.on = false; U.air = 0; g.d.bounce = SPRINGY; g.made = 'bouncy'; say('bouncy'); hop('bench', { T: 0.7, h: 0.20 }); } } else U.held = 0;
    if (U.air >= 1.06) {   // too much: off the nozzle and round the room
      U.on = false; g.spot = null; g.jet = 1e-6; g.from = g.pose; say('burst'); puff('air', guestAt(), 6);
      W.events.push({ type: 'squeak', id: g.d.id, colour: g.d.colour, x: HOUSE.at[0], z: HOUSE.at[2] });
    }
  }

  // ----- the blender -----
  function add(kind) {
    const B = H.blend; if (!KINDS.includes(kind) || B.on || B.potion || B.items.length >= ROOM_FOR || H.guest?.spot === 'jug') return false;
    B.items.push({ kind, t: 0, r: rand() }); say('add', { kind }); return true;
  }
  /** The mixture's colour: what went in last leads, and it comes out brighter than paint would (it is a potion). */
  function mixed(items) {
    const last = COLOUR[items[items.length - 1].kind], c = [0, 1, 2].map((k) => 0.5 * last[k] + 0.5 * items.reduce((s, q) => s + COLOUR[q.kind][k], 0) / items.length), m = (c[0] + c[1] + c[2]) / 3;
    return c.map((v) => clamp(m + (v - m) * 1.7, 0.03, 1));
  }
  function run() {
    const B = H.blend; if (B.on || B.potion) return false;
    if (H.guest?.spot === 'jug') {   // it will not be blended: the lid flies, and out it comes, dizzy
      B.on = 0.5; B.lidV = 1.5; say('dizzy'); hop('blend', { T: 0.7, h: 0.34, spin: 3, then: () => { H.guest.dizzy = SPIN; } }); return true;
    }
    if (!B.items.length || B.items.some((q) => q.t < 1)) return false;
    B.on = 2.4; B.col = mixed(B.items); say('blend'); W.events.push({ type: 'gurgle', x: HOUSE.at[0], z: HOUSE.at[2] });
    return true;
  }
  /** What is in the jug goes into a bottle for the shelf, unblended. */
  function bottle() {
    const B = H.blend; if (B.on || B.potion || !B.items.length || B.items.some((q) => q.t < 1)) return false;
    if (H.shelf.length >= SHELF) { say('full'); return false; }
    H.shelf.push(B.items.map((q) => q.kind)); B.items = []; H.placed = { i: H.shelf.length - 1, t: 0 }; say('bottled', { i: H.shelf.length - 1 }); return true;
  }
  /** The potion, to the duck: it glows by night and blows bubbles for a while. */
  function give() {
    const B = H.blend, g = H.guest; if (!B.potion || !g) return false;
    g.d.glow = GLOWS; g.d.look = { kind: 3, wear: null, t: 1e9, T: GLOWS }; B.potion = null; B.pour = 1; g.made = 'glow'; say('glow'); puff('soap', guestAt(), 12, 0.42);
    hop(g.spot === 'blend' ? 'blend' : 'room', { h: 0.2 }); return true;
  }
  function empty() { const B = H.blend; if (B.on || (!B.items.length && !B.potion)) return false; B.items = []; if (B.potion) { B.potion = null; B.pour = 1; } say('emptied'); return true; }
  function stepBlend(dt) {
    const B = H.blend;
    for (const q of B.items) { const was = q.t; q.t = Math.min(1, q.t + dt / 0.5); if (was < 1 && q.t >= 1) W.events.push({ type: 'plop', x: HOUSE.at[0], z: HOUSE.at[2] }); }
    if (B.on) {
      B.on = Math.max(0, B.on - dt); B.knob = Math.min(1, B.knob + dt * 8);
      if (B.items.length) { B.level += (0.34 + 0.16 * B.items.length - B.level) * Math.min(1, dt * 2.2); if (B.on <= 1.7) B.items.forEach((q) => { q.gone = true; }); }
      if (!B.on && B.items.length) { B.potion = { n: B.items.length, fruit: B.items.some((q) => q.kind === 'fruit') }; B.items = []; say('potion'); }
    } else B.knob = Math.max(0, B.knob - dt * 5);
    if (B.pour > 0) { B.pour = Math.max(0, B.pour - dt / 0.6); B.level = Math.max(0, B.level - dt * 1.4); }
    if (B.lid > 0 || B.lidV > 0) { B.lid += B.lidV * dt; B.lidV -= 5.2 * dt; if (B.lid <= 0) { B.lid = 0; B.lidV = 0; } }
    if (H.placed && (H.placed.t += dt) > 1.2) H.placed = null;
  }

  // ----- the shelf, and what is set adrift -----
  /** Bottle i off the shelf and into the sea at the jetty's end; a reply comes some time after. */
  function launch(i) {
    if (H.reply > 0 || !H.shelf[i]) return false;
    H.sea = { items: H.shelf[i], t: 0 }; H.sent = H.sea.items.at(-1); H.shelf.splice(i, 1); H.reply = REPLY; say('adrift'); return true;
  }
  function stepSea(dt) {
    if (H.sea && (H.sea.t += dt) > REPLY) H.sea = null;
    if (!(H.reply > 0) || waits() || (H.reply -= dt) > 0) return;
    const rare = DESIGNS.map((d, i) => i).filter((i) => DESIGNS[i].unexpected && !W.ducks.some((d) => d.colour === i));   // a duck of a rare design none of which is here
    if (rare.length && arrive(rare[Math.floor(rand() * rare.length)])) say('reply'); else H.reply = 5;
  }
  /** The kind that waits for its reply, which this visit's gift now is; null: none, or one from an older save, of any kind. */
  function promise() { H.promised = H.reply > 0; return H.promised ? H.sent : null; }
  /** A gift bottle of a kind brought home: a rare duck of it, or, with none missing or the player gone, the bottle on the shelf;
   * with no room there it is still to come. The new duck. */
  function answer(kind, away) {
    const rare = away ? [] : ANSWERS[kind].filter((i) => !W.ducks.some((d) => d.colour === i)), d = rare.length ? arrive(rare[Math.floor(rand() * rare.length)], 0.2) : null;   // near the middle of the pool: the sea chair sees that past the slide's pillars
    if (d || H.shelf.length < SHELF) { if (!d) H.shelf.push([kind]); if (H.promised) H.reply = 0; }
    else if (!(H.reply > 0)) { H.reply = REPLY; H.sent = kind; }
    H.promised = false; say('answered'); return d;
  }

  // ----- every step -----
  function stepGuest(dt) {
    const g = H.guest; if (!g) return;
    if (!W.ducks.includes(g.d)) { H.guest = null; return; }
    if (g.jet) {
      g.jet += dt; const u = Math.min(1, g.jet / JET), t = g.jet, w = ease(Math.min(1, u * 5)), k = 1 - ease(clamp((u - 0.82) / 0.18));
      const loop = [0.52 * Math.sin(t * 7.1 + 0.6), 0.66 + 0.26 * Math.sin(t * 9.7), -0.12 + 0.30 * Math.cos(t * 5.3)], b = SPOT.room.p, size = mix(0.92, 0.30, ease(u));
      const at = [0, 1, 2].map((i) => mix(g.from.p[i], mix(b[i], loop[i], k), w));
      g.pose = { p: at, ry: g.from.ry + t * 13, rz: 0.7 * Math.sin(t * 17), rx: 0.8 * Math.sin(t * 13), s: [size, size, size] };
      if (rand() < dt * 30) puff('air', guestAt());
      if (u >= 1) { g.jet = 0; g.spot = 'room'; g.d.mini = MINI; g.made = 'mini'; g.pose = still('room'); say('mini'); }
    } else if (g.move) {
      const m = g.move; m.t = Math.min(1, m.t + dt / m.T); const u = m.t, q = ease(u), sq = 1 + 0.16 * Math.sin(PI * u) - 0.22 * Math.max(0, 1 - u / 0.12) - 0.18 * Math.max(0, (u - 0.9) / 0.1);
      const turn = ((m.b.ry - m.a.ry + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      g.pose = { p: [0, 1, 2].map((i) => mix(m.a.p[i], m.b.p[i], q) + (i === 1 ? m.h * 4 * u * (1 - u) : 0)), ry: m.a.ry + turn * q, rz: 0.35 * Math.sin(2 * PI * u) * (1 - u), rx: m.spin * 2 * PI * q, s: m.a.s.map((v, i) => mix(v, m.b.s[i], q) * (i === 1 ? sq : 1 / Math.sqrt(sq))) };
      if (u >= 1) { g.move = null; g.spot = m.to; m.then?.(); if (H.guest !== g) return; }
    } else {
      const s = still(g.spot), t = W.time, k = g.d.mini > 0 ? 0.55 : 1; let y = 1 + 0.012 * Math.sin(t * 3.1), wide = 1;
      if (g.spot === 'pump') {   // as much air as is in it
        const U = H.pump, a = U.on ? U.air : 1 * PUMPED[0] * (1 - ease(clamp((U.flat ?? 0) / 0.9))), full = PUMPED[0];
        y = a < full ? mix(0.24, 1, ease(clamp(a / full))) : 1 + 0.75 * (a - full) / (1 - full) * 0.62; wide = a < full ? mix(1.16, 1, a / full) : y;
        if (a > PUMPED[1]) { const shake = (a - PUMPED[1]) * 0.05; s.p[0] += shake * Math.sin(t * 71); s.p[1] += shake * Math.abs(Math.sin(t * 63)); }
        if (U.down) y *= 1.03;
      } else if (g.dizzy > 0) { g.dizzy -= dt; s.ry += (SPIN - g.dizzy) * 5 + 0.4 * Math.sin(t * 9); s.rz = 0.22 * Math.sin(t * 7.3) * Math.min(1, g.dizzy); s.rx = 0.22 * Math.cos(t * 7.3) * Math.min(1, g.dizzy); }
      else if (g.spot === 'jug') y *= 0.94;
      s.s = [s.s[0] * wide * k, s.s[1] * y * k, s.s[2] * wide * k]; g.pose = s;
      if (g.pant > 0) { g.pant -= dt; if (rand() < dt * 34) puff('smoke', guestAt()); if (g.pant <= 0) { out('baked'); return; } }
    }
    const q = g.pose, at = guestAt(); g.d.body.p = at; g.d.pose = A.mul(A.t(...at), A.ry(q.ry), A.rz(q.rz), A.rx(q.rx), A.s(...q.s));
    if (H.tan.took > 0 && (H.tan.took -= dt) <= 0 && H.tan.wear === 'shades') g.d.hat = SHADES;   // and on again
  }
  /** What the ducks carry away with them wears off out in the pool. */
  function stepDucks(dt) {
    for (const d of W.ducks) {
      if (d.mini > 0) d.mini = Math.max(0, d.mini - dt);
      if (d.bounce > 0) d.bounce = Math.max(0, d.bounce - dt);
      if (d.state === 'house') continue;
      const to = d.mini > 0 ? 0.5 : 1; if ((d.size ?? 1) !== to) d.size = (d.size ?? 1) + clamp(to - (d.size ?? 1), -dt * 0.7, dt * 0.7);
      if (d.look && (d.look.t = Math.min(d.look.t, d.look.T) - dt) <= 0) d.look = null;
      if (d.glow > 0) { d.glow -= dt; if (d.state === 'float' && rand() < dt * 1.6) puff('soap', [d.body.p[0], d.body.p[1] + 0.12, d.body.p[2]]); }
      if (d.look?.kind === 2 && d.state === 'fly' && rand() < dt * 40) puff('smoke', d.body.p.slice());
      if (d.hiss > 0) { d.hiss -= dt; if (rand() < dt * 26) puff('steam', [d.body.p[0] + (rand() - 0.5) * 0.1, d.body.p[1] + 0.05, d.body.p[2] + (rand() - 0.5) * 0.1]); }
    }
  }
  let puffed = 0;
  Object.assign(H, {
    invite, out, wear, set, dial, stop, poke, turn, foot, add, run, bottle, give, empty, launch, promise, answer,
    /** Whether the duck may hop into the jug, and it does. */
    dip() { const B = H.blend; if (!H.guest || H.guest.spot !== 'blend' || B.items.length || B.potion || B.on) return false; B.lidV = 1.1; hop('jug', { T: 0.6, h: 0.24 }); return true; },
    /** The player turns to a station: the duck goes along. */
    visit(name) {
      if (H.station === name) return; H.station = name; if (H.tan.on) stop();
      if (H.tan.wear && H.tan.wear !== 'shades' && !H.tan.done && name !== 'tan') { H.tan.wear = null; if (H.guest?.d.look?.kind === 0) H.guest.d.look = null; }
      const g = H.guest, to = SPOT[name] ? name : 'room'; if (g && !g.jet && !g.pant && g.spot !== to && g.move?.to !== to) hop(to, { h: to === 'room' || to === 'valves' ? 0.14 : 0.30, T: 0.65 });   // (at the shelf it stays on its rug)
    },
    open(v) { if (H.doorTo !== +!!v) say('door'); H.doorTo = v ? 1 : 0; },
    saved: () => ({ shelf: H.shelf.map((s) => s.slice()), owed: H.reply > 0 ? H.sent ?? 1 : 0 }),
    restore(s) { H.shelf = (Array.isArray(s?.shelf) ? s.shelf : []).filter((b) => Array.isArray(b) && b.length && b.length <= ROOM_FOR && b.every((k) => KINDS.includes(k))).slice(0, SHELF); H.reply = s?.owed ? REPLY / 2 : 0; H.sent = KINDS.includes(s?.owed) ? s.owed : null; },
    step(dt) {
      H.door += clamp(H.doorTo - H.door, -dt / 0.7, dt / 0.7);
      stepTan(dt); stepValves(dt); stepPump(dt); stepBlend(dt); stepGuest(dt); stepDucks(dt); stepSea(dt);
      if (H.valves.vent > 1.5 && (puffed += dt) > 0.05) { puffed = 0; puff('steam', inHouse('valves', [VALVES.glass.x - 0.02 + rand() * 0.04, 0.40, 0.10])); }
    },
  });
  return H;
}

/** The things the page draws, one placement each (props.js): what they are, and which of several. */
export const HOUSE_PARTS = [
  ...['hs_room', 'hs_tan', 'hs_valves', 'hs_bench', 'hs_blend', 'poolhouse_front', 'poolhouse_door', 'poolhouse_pane', 'hs_tan_lid', 'hs_tan_dial', 'hs_shades', 'hs_sun', 'hs_star', 'hs_red', 'hs_mint', 'hs_lever', 'hs_fizz', 'hs_pedal', 'hs_puff', 'hs_jug_lid', 'hs_knob', 'hs_mix'].map((model) => ({ model })),
  ...['valves', 'pump'].map((of) => ({ model: 'hs_needle', of })), ...[1, -1].map((side) => ({ model: 'hs_rod', side })),
  ...KINDS.flatMap((kind) => Array.from({ length: ROOM_FOR }, (_, n) => ({ model: MODEL_OF[kind][0], kind, n }))),   // on its way into the jug, or in it
  ...Array.from({ length: SHELF + 1 }, (_, bottle) => ({ model: 'hs_bottle', bottle })),   // the last one is the one at sea
  ...Array.from({ length: SHELF }, (_, bottle) => KINDS.map((kind) => ({ model: MODEL_OF[kind][0], kind, bottle }))).flat(),
];
const HIDDEN = A.s(0), LID_UP = 1.22, PEDAL_UP = -0.30;
const span = (a, b) => { const X = b.map((v, i) => v - a[i]), l = Math.hypot(...X), x = X.map((v) => v / l), Z = [-x[1], x[0], 0], zl = Math.hypot(...Z) || 1, z = Z.map((v) => v / zl), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; return A.basis(X, y, z, a); };
/** Where part p (HOUSE_PARTS) is now, block-local, or of no size when it is not to be seen. */
export function housePose(p, W) {
  const H = W.house; if (!H) return p.model.startsWith('poolhouse') ? A.mul(ROOT, p.model === 'poolhouse_door' ? A.t(HOUSE.door.hinge[0], 0, HOUSE.door.hinge[1]) : A.id()) : HIDDEN;
  const { tan: T, valves: V, pump: U, blend: B } = H, { model } = p;
  if (model === 'poolhouse_front') return H.inside ? HIDDEN : ROOT;
  if (model === 'poolhouse_door') return H.inside ? HIDDEN : A.mul(ROOT, A.t(HOUSE.door.hinge[0], 0, HOUSE.door.hinge[1]), A.ry(-1.95 * ease(H.door)));
  if (model === 'poolhouse_pane') return H.shown ? HIDDEN : ROOT;
  if (p.bottle === SHELF) {   // adrift off the jetty, going out with the tide
    if (!H.sea) return HIDDEN;
    const t = H.sea.t, x = JETTY.x1 + 0.35 + t * 0.10, z = JETTY.z + 0.1 + t * 0.16, [h, gx, gz] = oceanAt(x, z, W.time);
    return A.mul(A.t(x, P.SEA + h - 0.03, z), A.ry(t * 0.3), A.rz(Math.atan(gx) * 0.8 + 0.3 + 0.1 * Math.sin(t * 1.3)), A.rx(-Math.atan(gz) * 0.8), A.s(2.4 * clamp((REPLY - t) / 4)));
  }
  if (!H.shown) return HIDDEN;
  if (p.bottle !== undefined) {
    const items = H.shelf[p.bottle]; if (!items) return HIDDEN;
    const k = H.placed?.i === p.bottle ? ease(clamp(H.placed.t / 0.8)) : 1, S = HOUSE.shelf, a = local('blend', [BLEND.jug[0], BLEND.top + 0.2, 0.1]), b = [S.x, S.y, S.z[p.bottle]];
    const M = A.mul(ROOT, A.t(...a.map((v, i) => mix(v, b[i], k) + (i === 1 ? 0.12 * Math.sin(PI * k) : 0))), A.ry(-PI / 2 + 0.3 * Math.sin(p.bottle * 2.1)));
    if (!p.kind) return M;
    const j = items.indexOf(p.kind); if (j < 0) return HIDDEN;
    const at = [[0.012, 0.026, 0.012], [-0.012, 0.026, 0.014], [0.000, 0.030, -0.002]][j], s = MODEL_OF[p.kind][1] * 0.85;
    return A.mul(M, A.t(...at), A.ry(1 + j * 2), A.rx(p.kind === 'gem' ? 0 : 0.9), A.s(s));
  }
  switch (model) {
    case 'hs_room': return ROOT;
    case 'hs_tan': return FRAME.tan;
    case 'hs_valves': return FRAME.valves;
    case 'hs_bench': return FRAME.pump;
    case 'hs_blend': return FRAME.blend;
    case 'hs_tan_lid': return A.mul(FRAME.tan, A.t(0, ...TAN.hinge), A.rx(-LID_UP * ease(T.lid)));
    case 'hs_rod': { const a = LID_UP * ease(T.lid), r = [-0.012, 0.150], x = p.side * (TAN.L - 0.012); return A.mul(FRAME.tan, span([x, 0.150, 0.045], [x, TAN.hinge[0] + r[0] * Math.cos(a) + r[1] * Math.sin(a), TAN.hinge[1] - r[0] * Math.sin(a) + r[1] * Math.cos(a)])); }
    case 'hs_tan_dial': return A.mul(FRAME.tan, A.t(...TAN.dial.at), A.rx(TAN.dial.tilt), A.t(0, 0, 0.0042), A.rz(dialTurn(T.left)));
    case 'hs_shades': case 'hs_sun': case 'hs_star': {
      const k = model.slice(3); if (T.wear === k && !(k === 'shades' && T.took > 0)) return HIDDEN;
      const [x, z] = TAN.spots[k]; return A.mul(FRAME.tan, A.t(TAN.stool[0] + x, TAN.stoolTop + (k === 'shades' ? 0.0125 : 0.0006), TAN.stool[1] + z), A.ry(k === 'shades' ? -1.2 : 0.3));
    }
    case 'hs_red': return A.mul(FRAME.valves, A.t(...VALVES.red), A.rz(-V.red));
    case 'hs_mint': return A.mul(FRAME.valves, A.t(...VALVES.mint), A.rz(-V.mint));
    case 'hs_lever': return A.mul(FRAME.valves, A.t(...VALVES.lever), A.rz(0.5 - 1.5 * V.lever));
    case 'hs_needle': return p.of === 'valves' ? A.mul(FRAME.valves, A.t(...VALVES.gauge), A.rz(gaugeTurn(clamp(V.needle + 0.012 * Math.sin(W.time * 37) * V.needle))))
      : A.mul(FRAME.pump, A.t(...BENCH.gauge), A.rx(BENCH.gaugeTilt), A.rz(gaugeTurn(clamp(U.needle))));
    case 'hs_fizz': { const g = VALVES.glass; return A.mul(FRAME.valves, A.t(g.x, g.y[0], g.z), A.s(g.r * 0.93, (g.y[1] - g.y[0]) * (0.42 + 0.52 * V.needle), g.r * 0.93)); }
    case 'hs_pedal': return A.mul(FRAME.pump, A.t(...BENCH.pedal), A.rx(PEDAL_UP * (1 - 0.92 * U.foot)));
    case 'hs_puff': { const h = 0.004 + 0.075 * Math.sin(-PEDAL_UP * (1 - 0.92 * U.foot)); return A.mul(FRAME.pump, A.t(BENCH.pedal[0], 0.012, BENCH.pedal[2] + 0.075), A.s(1, h + 0.010, 1)); }
    case 'hs_jug_lid': return A.mul(FRAME.blend, A.t(BLEND.jug[0] + 0.10 * B.lid, BLEND.lid + B.lid, BLEND.jug[1]), A.rz(-1.4 * B.lid), A.rx(B.on ? 0.02 * Math.sin(W.time * 60) : 0));
    case 'hs_knob': return A.mul(FRAME.blend, A.t(...BLEND.knob), A.rz(0.9 - 1.8 * B.knob));
    case 'hs_mix': return B.level < 0.015 ? HIDDEN : A.mul(FRAME.blend, A.t(BLEND.jug[0], BLEND.floor + 0.002, BLEND.jug[1]), A.s(1, BLEND.height * B.level, 1));
  }
  if (p.kind) {   // from its jar or bowl into the jug
    const mine = B.items.filter((q) => q.kind === p.kind)[p.n]; if (!mine || mine.gone) return HIDDEN;
    const j = B.items.indexOf(mine), J = BLEND.jars[p.kind], a = [J[0], J[1] + (p.kind === 'fruit' ? 0.05 : 0.08), J[2]], b = [BLEND.jug[0] + 0.013 * Math.cos(j * 2.1 + mine.r), BLEND.floor + 0.010 + j * 0.016, BLEND.jug[1] + 0.013 * Math.sin(j * 2.1 + mine.r)], u = ease(mine.t), whirl = B.on ? W.time * 24 : 0;
    return A.mul(FRAME.blend, A.t(...a.map((v, i) => mix(v, b[i], u) + (i === 1 ? 0.10 * Math.sin(PI * mine.t) + (B.on ? 0.02 * Math.sin(W.time * 31 + j) : 0) : 0))), A.ry(j + whirl), A.rx((1 - u) * 5 + 0.5), A.s(MODEL_OF[p.kind][1]));
  }
  return HIDDEN;
}
/** What the shaders need of it, sixteen numbers: (lamps' glow, the glass's fizz, the mixture's whirl, the potion's glow), (its
 * colour, whether the room is there), (the slide's rush, the whirlpool, 0, 0), (the duck's place, how much it glows). */
export function houseLight(W) {
  const H = W.house, B = H.blend, g = H.guest?.pose;   // (the last two: where the duck that came along sits, its height packed in with its depth)
  return [H.tan.glow, 0.12 + H.valves.needle + (H.valves.vent > 0 ? 0.5 : 0), B.on ? 1 : 0.12, B.potion ? 1 : 0, ...B.col, H.shown ? 1 : 0, clamp(H.boost), clamp(H.whirl / 2), g ? g.p[0] : 9, g ? g.p[2] + 4 * Math.round(g.p[1] * 200) : 0];
}
/** Look codes for the duck's shader (renderer.js fsDuck): four times what became of it (1 bronzed, 2 over-baked, 3 glowing) and
 * which mark it wears (1 glasses, 2 the sun, 3 a star), and after the point how strongly. */
export const lookCode = (d) => (d.look ? 4 * d.look.kind + ['shades', 'sun', 'star'].indexOf(d.look.wear) + 1 + 0.98 * clamp(Math.min(d.look.t, d.look.T) / 12) : 0);
