// Inside the pool house: the way in (up to its door, which opens, and through it), the look round the room with its front
// taken away as a doll's house has it, up to each of the four stations and the shelf, out by the round window to see what
// it did to the pools, and back out. The things there are what one presses: real buttons and a slider, unseen, are laid
// over them where the picture has them (as seat-menu.js does on the cooler's lid), each with its word by it (ink.js).
// What goes on is house.js's; here are only the eye and the hands.
import { HOUSE, TAN, VALVES, PUMP_BENCH as BENCH, BLEND, DIAL_MAX } from './house-plan.js';
import { inHouse, KINDS } from './house.js';
import { P } from './layout.js';
import { gaze } from './seat-choices.js';
import { EDGE, clearSpot, createInk } from './ink.js';

const SR = 'position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap;';
const CSS = `
.pool .house-ui .house-go:not(:focus):not(.there) { ${SR} position: fixed; }
.pool .house-ui .house-go.there { position: fixed; left: 0; top: 0; width: 150px; height: 56px; padding: 0; border: 0; opacity: 0; pointer-events: auto; touch-action: none; }
.pool .house-ui .house-ink { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pool .house-ui .house-ink[hidden] { display: none; }
.pool .house-ui dialog { position: fixed; inset: 0; margin: 0; padding: 0; border: 0; width: 100%; height: 100%; max-width: none; max-height: none; background: none; overflow: hidden; outline: none; pointer-events: auto; touch-action: none; font: 16px system-ui, sans-serif; }
.pool .house-ui .sr { ${SR} }
.pool .house-ui .on { position: fixed; left: 0; top: 0; margin: 0; padding: 0; border: 0; background: none; font-size: 0; color: transparent; opacity: 0; outline: none; touch-action: none; cursor: pointer; }
.pool .house-ui .on[hidden] { display: none; }
.pool .house-ui .turns { cursor: grab; } .pool .house-ui .turns:active { cursor: grabbing; }
`;
const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const block = (p) => p.map((v, i) => v + HOUSE.at[i]);   // the house's lengths to the block's
// the looks: at: what is in the middle, from: which way the eye is from it, w and h: how much is to be seen across and up
const LOOKS = {
  tan: { at: [-0.265, 0.285, -0.36], from: [0.10, 0.44, 0.9], w: 0.80, h: 0.44 },
  valves: { at: [-0.70, 0.445, 0.0], from: [0.92, 0.17, 0.14], w: 0.60, h: 0.62 },
  pump: { at: [0.46, 0.255, 0.0], from: [-0.86, 0.46, 0.20], w: 0.76, h: 0.54 },
  blend: { at: [0.40, 0.385, -0.42], from: [-0.28, 0.30, 0.90], w: 0.46, h: 0.39 },
  shelf: { at: [0.66, 0.70, 0.0], from: [-0.96, 0.10, 0.12], w: 0.78, h: 0.34 },
};
const APPROACH = { eye: [0.05, 0.66, 2.25], at: [0, 0.56, 0], fov: 34 }, DOORWAY = { eye: [0.0, 0.52, 0.98], at: [0, 0.46, -0.6], fov: 38 };
/** Out by the round window, between the palms, to where both pools lie before the eye. */
const WINDOW = { eye: [-0.46, 0.76, 0.02], at: [-3.0, 0.62, 0.9], fov: 40 }, OUTSIDE = [[-0.74, 0.755, 0.03], [-1.34, 0.70, 0.78], [-2.25, 0.72, 0.84], [-2.85, 1.45, 0.55]];
function lookOf(name, aspect) {
  const tall = aspect < 0.9;
  if (name === 'room') return tall ? { eye: [0, 1.0, 3.05], at: [0, 0.52, -0.1], fov: 58 } : { eye: [0, 0.92, Math.max(2.32, 3.9 / aspect)], at: [0, 0.575, -0.12], fov: 34 };
  const L = LOOKS[name], need = Math.max(L.h, L.w / aspect), l = Math.hypot(...L.from), way = L.from.map((v) => v / l), room = way[0] ? (HOUSE.x - 0.05 - L.at[0] * Math.sign(way[0])) / Math.abs(way[0]) : 9;
  const d = Math.min(room, need / 2 / Math.tan((tall ? 54 : 34) * RAD / 2));   // no further off than the wall behind: the lens opens instead
  return { eye: L.at.map((v, i) => v + way[i] * d), at: L.at, fov: 2 * Math.atan(need / 2 / d) / RAD };
}
const WRITE = 0.38, SAID = 4.5, NAMES = { tan: 'Sunbed', valves: 'Valves', pump: 'Air pump', blend: 'Blender', shelf: 'Shelf' }, FOOD = { shell: 'Shell', star: 'Starfish', gem: 'Sea glass', fruit: 'Fruit' };
const LINES = {
  pale: () => 'Still pale. A little longer.', bronze: () => 'A perfect tan.', baked: () => 'Too long! It makes for the pool.',
  soap: () => 'Bubbles for both pools.', boost: () => 'The slide runs wild.', whirl: () => 'The round pool turns.',
  bouncy: () => 'Full of bounce.', burst: () => 'Too much air!', mini: () => 'It came down small.',
  potion: () => 'The potion is ready.', glow: (d) => `${d} glows.`, dizzy: () => 'That one will not be blended.', bottled: () => 'A bottle for the shelf.', full: () => 'The shelf is full.',
  adrift: () => 'Set adrift. Someone may answer.', reply: () => 'An answer came: a new duck.',
};
const WATCH = { soap: { at: [0.4, 1.25, 0.5], T: 7 }, boost: { at: [0.35, 1.12, 1.25], eye: [2.9, 2.35, -0.7], T: 8.5 }, whirl: { at: [P.ROUND[0], P.LL - 0.05, P.ROUND[1]], eye: [1.15, 2.95, 0.35], T: 8 }, out: { T: 5.5 } };

/** root: the pool's layer; view, cam: the page's camera (view.js); toPx: a block-local point on the screen; before(): the
 * player leaves whatever else holds the camera; after(): the way back to the overview. */
export function createHouseView({ root, world, view, cam, fallback, before, after, open = () => true, calm = () => false, large = () => false, free = () => false, signal }) {
  const H = () => world.house, on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal, ...o }), toPx = view.toPx, base = cam.fov;
  const ui = document.createElement('div'); ui.className = 'house-ui';
  ui.innerHTML = `<style>${CSS}</style><canvas class="house-ink" aria-hidden="true" hidden></canvas><button type="button" class="house-go">Go into the pool house</button>
<dialog tabindex="-1" aria-label="The pool house"><p class="house-said sr" role="status" aria-live="polite"></p><p class="house-air sr"></p></dialog>`;
  const panel = ui.querySelector('dialog'), go = ui.querySelector('.house-go'), said = ui.querySelector('.house-said'), ink = createInk(ui.querySelector('.house-ink'), large);
  let phase = 'out', flight = null, wait = 0, watch = null, opener = null, line = { text: '', left: 0, p: 0 }, over = null, asked = 0, held = null, startIn = 0, door = 0, still = null;
  const say = (text) => { said.textContent = text; line = { text, left: SAID, p: 0 }; };

  // ----- the things one can press: where each is (its station and place), how big, its word and what it does -----
  const at = (station, p) => () => inHouse(station, p), guest = () => H().guest, made = () => guest()?.made;
  const settled = () => guest() && guest().spot && !guest().pant && !guest().jet;
  const here = (name) => H().station === name, atStation = (name, more = () => true) => () => here(name) && more();
  const things = [
    ...Object.entries({ tan: ['tan', [0, 0.20, 0.06], 0.20, 0.17, 'above'], valves: ['valves', [0, 0.26, 0.10], 0.09, 0.18, 'below'], pump: ['pump', [0.04, 0.20, 0.06], 0.13, 0.12, 'below'], blend: ['blend', [-0.02, 0.31, 0.02], 0.11, 0.11, 'above'], shelf: ['room', [0.63, 0.70, 0.05], 0.09, 0.07, 'above'] })
      .map(([id, [station, p, w, h, where]]) => ({ [where]: true, id: `to-${id}`, at: at(station, p), w, h, name: NAMES[id], word: () => NAMES[id], show: atStation('room'), act: () => visit(id) })),
    ...['shades', 'sun', 'star'].map((k) => ({ id: k, at: at('tan', [TAN.stool[0] + TAN.spots[k][0], TAN.stoolTop + 0.01, TAN.stool[1] + TAN.spots[k][1]]), w: 0.034, h: 0.026, name: { shades: 'Sunglasses', sun: 'Sun sticker', star: 'Star sticker' }[k], word: () => '', show: atStation('tan', () => !H().tan.on && settled() && !made() && H().tan.wear !== k), act: () => H().wear(k), hint: true })),
    { id: 'plain', at: at('tan', [TAN.stool[0], TAN.stoolTop - 0.06, TAN.stool[1]]), w: 0.05, h: 0.03, name: 'Wear one', named: true, word: () => (H().tan.wear ? 'Take it off' : 'Wear one'), side: 0, below: true, show: atStation('tan', () => !H().tan.on && settled() && !made()), act: () => H().wear(H().tan.wear ?? 'sun') },
    { id: 'dial', slider: true, at: at('tan', TAN.dial.at), w: 0.040, h: 0.036, name: 'Timer', word: () => (H().tan.on ? `${Math.ceil(H().tan.left)}` : 'Timer'), get side() { return aspect() < 0.9 ? 0 : 1; }, get below() { return aspect() < 0.9; }, show: atStation('tan', () => settled() && guest().spot === 'tan' && !made()), act: () => { H().set(H().tan.left + 5); startIn = 0.9; } },   // (a press on its word winds it on)
    { id: 'lid', at: at('tan', [0, TAN.cy + 0.06, 0.12]), w: 0.13, h: 0.06, name: 'Open the lid', word: () => 'Open', show: atStation('tan', () => H().tan.on), act: () => H().stop() },
    ...[['red', 'Bubbles'], ['mint', 'Slide'], ['lever', 'Whirlpool']].map(([k, word]) => ({ id: k, turns: k !== 'lever', at: at('valves', VALVES[k]), w: k === 'lever' ? 0.030 : 0.056, h: k === 'lever' ? 0.045 : 0.056, name: `${word} ${k === 'lever' ? 'lever' : 'valve'}`, word: () => word, below: true, show: atStation('valves'), act: () => H().turn(k, 1.45) })),
    { id: 'pedal', at: at('pump', BENCH.pedal), w: 0.060, h: 0.050, name: 'Pump', word: () => 'Pump', side: 1, below: true, show: atStation('pump', () => settled() && guest().spot === 'pump'), foot: true },
    { id: 'blend', at: at('blend', [BLEND.knob[0], BLEND.knob[1], BLEND.knob[2]]), w: 0.045, h: 0.026, name: 'Blend', word: () => 'Blend', below: true, show: atStation('blend', () => !H().blend.on && !H().blend.potion && (H().blend.items.length || guest()?.spot === 'jug')), act: () => H().run() },
    { id: 'bottle', at: at('blend', [BLEND.jug[0], BLEND.floor + 0.05, BLEND.jug[1]]), w: 0.050, h: 0.060, name: 'Put it in a bottle', word: () => 'Bottle it', side: -1, show: atStation('blend', () => !H().blend.on && !H().blend.potion && H().blend.items.length > 0), act: () => H().bottle() },
    { id: 'give', at: at('blend', [BLEND.jug[0], BLEND.floor + 0.05, BLEND.jug[1]]), w: 0.050, h: 0.060, name: 'Give the potion to the duck', word: () => 'Drink', side: -1, show: atStation('blend', () => H().blend.potion && settled()), act: () => H().give() },
    { id: 'dip', at: at('blend', [BLEND.jug[0], BLEND.floor + 0.05, BLEND.jug[1]]), w: 0.050, h: 0.060, name: 'Put the duck in the jug', word: () => 'Hop in', side: -1, show: atStation('blend', () => !H().blend.on && !H().blend.potion && !H().blend.items.length && settled() && guest().spot === 'blend'), act: () => H().dip() },
    // (after the jug, whose glass stands before the first jar)
    ...KINDS.map((k) => ({ id: k, at: at('blend', [BLEND.jars[k][0], BLEND.jars[k][1] + (k === 'fruit' ? 0.025 : 0.04), BLEND.jars[k][2]]), w: 0.033, h: k === 'fruit' ? 0.03 : 0.045, name: `Put in ${FOOD[k].toLowerCase()}`, word: () => (k !== 'star' || over?.id === k ? FOOD[k] : H().blend.items.length || KINDS.includes(over?.id) ? '' : 'Put some in'), below: true, hint: k !== 'star', show: atStation('blend', () => takes()), act: () => H().add(k) })),
    ...HOUSE.shelf.z.map((z, i) => ({ id: `bottle${i}`, at: at('room', [HOUSE.shelf.x, HOUSE.shelf.y + 0.035, z]), w: 0.052, h: 0.050, name: `Set bottle ${i + 1} adrift`, word: () => 'Set adrift', above: true, hint: true, show: atStation('shelf', () => H().shelf[i] && !(H().reply > 0)), act: () => H().launch(i) })),
    { id: 'duck', at: () => { const q = guest().pose; return block([q.p[0], q.p[1] + 0.09 * q.s[1], q.p[2]]); }, w: 0.055, h: 0.06, name: 'Into the pool', word: () => (made() ? 'Into the pool' : ''), above: true, hint: false, show: () => settled() && guest().spot !== 'jug' && !H().tan.on && guest().spot !== 'pump', act: () => (made() ? H().out() : H().poke()) },
    { id: 'back', edge: true, name: 'Step back', named: true, word: () => (here('room') ? 'Outside' : 'Step back'), show: () => true, act: () => back() },
  ];
  const takes = () => !H().blend.on && !H().blend.potion && H().blend.items.length < 3 && guest()?.spot !== 'jug';
  for (const s of things) {
    s.p = 0; s.key = false;
    const el = s.el = document.createElement(s.slider ? 'input' : 'button'); el.className = `on${s.turns || s.slider ? ' turns' : ''} house-${s.id}`; el.hidden = true;
    if (s.slider) { Object.assign(el, { type: 'range', min: '0', max: String(DIAL_MAX), step: '0.5', value: '0' }); el.setAttribute('aria-label', s.name); } else { el.type = 'button'; el.textContent = s.name; }
    on(el, 'pointerenter', (e) => { if (e.pointerType !== 'touch') over = s; }); on(el, 'pointerleave', () => { if (over === s) over = null; });
    on(el, 'focus', () => { try { s.key = el.matches(':focus-visible'); } catch { s.key = false; } }); on(el, 'blur', () => { s.key = false; if (s.foot) H().foot(false); });
    if (s.foot) {   // as long as it is trodden on, it is down
      on(el, 'pointerdown', (e) => { el.setPointerCapture(e.pointerId); H().foot(true); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(el, ev, () => H().foot(false));
      on(el, 'keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) H().foot(true); } }); on(el, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); H().foot(false); } });
      on(el, 'click', (e) => { if (e.detail === 0 && !e.pointerType) { H().foot(true); setTimeout(() => H().foot(false), 160); } });   // pressed by a screen reader
    } else if (s.slider) {
      on(el, 'input', () => { if (held) return; H().set(Number(el.value)); startIn = 0.9; });   // by the keyboard: it starts when the hand has rested
      on(el, 'pointerdown', (e) => { e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); held = { s }; toHand(e); });
      on(el, 'pointermove', (e) => { if (held?.s === s) toHand(e); });
      for (const ev of ['pointerup', 'pointercancel']) on(el, ev, () => { if (held?.s === s) { held = null; H().dial(H().tan.left); } });
    } else if (s.turns) {   // a wheel is turned by dragging round it, or spun by a press
      on(el, 'pointerdown', (e) => { el.setPointerCapture(e.pointerId); held = { s, a: turnAt(s, e), moved: 0 }; });
      on(el, 'pointermove', (e) => { if (held?.s !== s) return; const a = turnAt(s, e), d = ((a - held.a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; held.a = a; held.moved += Math.abs(d); if (d) H().turn(s.id, -d, true); });
      for (const ev of ['pointerup', 'pointercancel']) on(el, ev, () => { if (held?.s === s) { s.dragged = held.moved > 0.25; held = null; } });
      on(el, 'click', () => { if (!s.dragged) s.act(); s.dragged = false; });
    } else on(el, 'click', (e) => { if (phase === 'in') (e.detail ? nearest(s, e) : s).act(); });
    panel.append(el);
  }
  /** Which of the things under the pointer is meant: on a small screen their boxes, never under a thumb's width, may lap over one another; the nearest. */
  function nearest(s, { clientX: X, clientY: Y }) {
    const off = (q) => { const [a, b, c, d] = q.r; return Math.hypot((X - (a + c) / 2) / (c - a), (Y - (b + d) / 2) / (d - b)); };
    return things.filter((q) => q === s || (!q.el.hidden && q.act && q.r && !q.edge && !q.turns && !q.slider && !s.edge && X >= q.r[0] && X <= q.r[2] && Y >= q.r[1] && Y <= q.r[3])).reduce((m, q) => (off(q) < off(m) ? q : m));
  }
  const thing = Object.fromEntries(things.map((s) => [s.id, s]));
  /** The pointer's angle round a turning thing, in the plane of its face as the screen has it. */
  function turnAt(s, e) {
    const [st, p, tilt] = s.id === 'dial' ? ['tan', TAN.dial.at, TAN.dial.tilt] : ['valves', VALVES[s.id], 0], c = toPx(inHouse(st, p)), x = toPx(inHouse(st, [p[0] + 0.02, p[1], p[2]])), y = toPx(inHouse(st, [p[0], p[1] + 0.02 * Math.cos(tilt), p[2] + 0.02 * Math.sin(tilt)]));
    if (!c || !x || !y) return 0;
    const a = [x[0] - c[0], x[1] - c[1]], b = [y[0] - c[0], y[1] - c[1]], d = a[0] * b[1] - a[1] * b[0], X = e.clientX - c[0], Y = e.clientY - c[1];
    return Math.atan2((a[0] * Y - a[1] * X) / d, (X * b[1] - Y * b[0]) / d);
  }
  /** The timer's hand to where the pointer is (straight up: the middle of the dial). */
  function toHand(e) {
    const r = ((turnAt(thing.dial, e) - Math.PI / 2 + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    H().set(clamp(Math.round((0.75 - r / Math.PI) / 1.5 * DIAL_MAX * 2) / 2, 0, DIAL_MAX));
  }

  // ----- the eye -----
  const aspect = () => innerWidth / innerHeight;
  /** Along these looks in T seconds, each reached in proportion to the way to it; then(): once there. */
  function fly(keys, T, then = null) {
    const from = { eye: still.eye, at: still.at, fov: still.fov }, all = [from, ...keys], way = [0];
    for (let i = 1; i < all.length; i++) way.push(way[i - 1] + Math.max(0.12, Math.hypot(...all[i].eye.map((v, k) => v - all[i - 1].eye[k]))));
    flight = { all, way, t: 0, T: calm() ? 0 : T, then, passed: 0 };
  }
  const bend = (a, b, c, d, t) => b.map((v, i) => 0.5 * (2 * v + (c[i] - a[i]) * t + (2 * a[i] - 5 * v + 4 * c[i] - d[i]) * t * t + (3 * v - a[i] - 3 * c[i] + d[i]) * t * t * t));
  function along(f) {
    const { all, way } = f, u = f.t * f.t * (3 - 2 * f.t), s = u * way[way.length - 1]; let i = 1; while (i < way.length - 1 && s > way[i]) i++;
    while (f.passed < (f.t >= 1 ? all.length - 1 : i - 1)) all[++f.passed].pass?.();
    const k = clamp((s - way[i - 1]) / (way[i] - way[i - 1])), g = (j) => all[clamp(j, 0, all.length - 1)], e = k * k * (3 - 2 * k), q = (all.length > 2 ? k : e);
    return { eye: bend(g(i - 2).eye, g(i - 1).eye, g(i).eye, g(i + 1).eye, q), at: mix(g(i - 1).at, g(i).at, e), fov: g(i - 1).fov + (g(i).fov - g(i - 1).fov) * e };
  }
  function visit(name) {
    if (phase !== 'in') return;
    H().visit(name); fly([lookOf(name, aspect())], name === 'room' ? 0.85 : 1.0); over = null; for (const s of things) s.p = 0;
    if (panel.contains(document.activeElement)) panel.focus();
  }
  function back() { if (!here('room')) visit('room'); else leave(); }
  function enter(by = null) {
    if (phase !== 'out' || !open()) return false;
    before(); opener = by; phase = 'coming'; calls = 0; go.classList.remove('there'); if (api.wrote) ink?.show([]); api.wrote = false; wait = calm() ? 0 : 1.5;
    view.lookFrom(block(APPROACH.eye), block(APPROACH.at), 1.5, true);
    return true;
  }
  function arrive() {   // before the door: the camera is ours from here
    phase = 'door'; still = { ...APPROACH, eye: APPROACH.eye.slice() }; const h = H(); h.shown = true; h.open(true); h.visit('room'); door = 0;
    panel.show(); panel.focus(); asked = 0;
    fly([{ ...APPROACH, eye: [0.02, 0.60, 1.75] }, { ...DOORWAY, pass: () => { h.inside = true; } }], 1.9, () => fly([lookOf('room', aspect())], 1.35, () => { phase = 'in'; say(guest() ? `${guest().d.name} came along.` : 'The pool house.'); }));
  }
  function leave() {
    if (phase !== 'in') return;
    phase = 'going'; const h = H(); h.out('home'); for (const s of things) s.p = 0;
    fly([DOORWAY], 1.1, () => { h.inside = false; fly([{ ...APPROACH, eye: [0.02, 0.60, 1.75] }, APPROACH], 1.4, () => { h.open(false); close(); after(); }); });
  }
  function close() {
    const had = panel.contains(document.activeElement); panel.close(); phase = 'out'; flight = watch = held = over = null; cam.fov = base; line = { text: '', left: 0, p: 0 }; ink?.show([]); door = 1;
    for (const s of things) { s.p = 0; s.el.hidden = true; }
    if (had) (opener ?? fallback).focus();
  }
  /** Out by the window to see what happened, and back. */
  function look(w) {
    if (phase !== 'in') return;
    phase = 'watching'; watch = { ...w, left: w.T, t: 0, from: w.id === undefined ? H().station : 'room' }; for (const s of things) s.p = 0;
    const to = w.at.map((v, i) => v - HOUSE.at[i]), last = OUTSIDE[OUTSIDE.length - 1]; watch.to = to;
    const eyes = w.eye ? [...OUTSIDE, w.eye.map((v, i) => v - HOUSE.at[i])] : w.id === undefined ? OUTSIDE : [...OUTSIDE.slice(0, -1), to.map((v, i) => v + (last[i] - v) * 0.58 + (i === 1 ? 0.12 : 0))];   // nearer, for one duck
    fly([WINDOW, ...eyes.map((eye, i) => ({ eye, at: i < 1 ? mix(WINDOW.at, to, 0.5) : to, fov: i < 3 ? 40 : w.fov ?? 34 }))], 1.7, () => { watch.there = true; });
  }
  function home() { if (phase !== 'watching' || watch.back) return; watch.back = true; const eyes = OUTSIDE.slice(0, -1).reverse(); fly([...eyes.map((eye) => ({ eye, at: watch.to, fov: 40 })), WINDOW, lookOf(watch.from, aspect())], 1.7, () => { phase = 'in'; H().visit(watch.from); watch = null; }); }   // to the valves again, or into the room when it was the duck that went

  let quiet = 0, calls = 3, call = 0; const touch = matchMedia('(hover: none)');
  for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, () => { quiet = 0; }, { signal, capture: true, passive: true });
  on(go, 'click', () => enter(go));
  // a word is as good to press as the thing it stands by, whatever lies under it (and where nothing does, its slip, never lower than a finger)
  const worded = ({ target, clientX: X, clientY: Y }) => {
    if (phase !== 'in') return null;
    const within = (q) => q && X > q[0] && X < q[2] && Y > q[1] && Y < q[3], off = ({ slip: q }) => Math.hypot(X - (q[0] + q[2]) / 2, Y - (q[1] + q[3]) / 2), shown = things.filter((s) => !s.el.hidden);
    return shown.find((s) => within(s.mark)) ?? (target === panel ? shown.filter((s) => within(s.slip)).reduce((m, s) => (m && off(m) <= off(s) ? m : s), null) : null);
  };
  let onWord = null, trodden = false;
  on(panel, 'pointermove', (e) => { const s = e.pointerType === 'touch' ? null : worded(e); if (s !== onWord) { if (over === onWord) over = s; onWord = s; panel.style.cursor = s ? 'pointer' : ''; } });
  on(panel, 'pointerdown', (e) => {
    const s = worded(e); trodden = !!s?.foot && e.target !== s.el; if (!s || e.target === s.el) return;
    e.stopPropagation(); if (trodden) { panel.setPointerCapture(e.pointerId); H().foot(true); }
  }, { capture: true });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(panel, ev, () => { if (trodden) H().foot(false); });
  on(panel, 'click', (e) => {
    const s = e.detail ? worded(e) : null;
    if (phase === 'watching') home();
    else if (trodden && e.detail) e.stopPropagation();
    else if (s && e.target !== s.el) { e.stopPropagation(); s.act?.(); }
    else if (e.target === panel && phase === 'in' && !here('room')) back();
  }, { capture: true });
  on(panel, 'keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (phase === 'watching') home(); else if (phase === 'in') back(); return; }
    if (phase === 'watching' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); home(); }
    if (e.code !== 'KeyM') e.stopPropagation();
  });
  root.append(ui); signal.addEventListener('abort', () => ui.remove());

  const api = {
    get phase() { return phase; }, get open() { return phase !== 'out'; }, get near() { return phase === 'in' && !here('room') ? 1 : 0; }, enter, visit, back, things: () => things.filter((s) => !s.el.hidden).map((s) => s.id),
    /** The words that show, and where the middle of each is. */
    words: () => Object.fromEntries(things.filter((s) => s.slip && !s.el.hidden).map((s) => [s.id, [(s.slip[0] + s.slip[2]) / 2, (s.slip[1] + s.slip[3]) / 2]])),
    /** The player went off on the way here. */
    interrupt() { if (phase === 'coming') { phase = 'out'; H().open(false); } },
    /** At once, wherever one is (a new visit). */
    drop() { if (phase === 'out') return; const h = H(); h.inside = h.shown = false; h.open(false); close(); },
    /** The camera, once a frame, while it is this one's. True: it was. */
    steer(dt) {
      if (phase === 'out') { if (door && H().door <= 0 && !H().doorTo) { H().shown = false; door = 0; } return false; }
      if (phase === 'coming') { if ((wait -= dt) > 0) return false; arrive(); }
      if (flight) {
        flight.t = flight.T > 0 ? Math.min(1, flight.t + dt / flight.T) : 1; still = along(flight);
        if (flight.t >= 1) { const f = flight; flight = null; f.then?.(); }
      } else if (phase === 'in') still = lookOf(H().station, aspect());
      if (watch && !watch.back) {
        const d = watch.id !== undefined && world.ducks.find((q) => q.id === watch.id); if (d) { const to = d.body.p.map((v, i) => v - HOUSE.at[i]), k = Math.min(1, dt * 4); watch.to.forEach((v, i) => { watch.to[i] += (to[i] - v) * k; }); }
        if (!flight) still = { ...still, at: watch.to.slice() };
        if ((watch.left -= dt) <= 0 && watch.there) home();
      }
      if (phase === 'out') return false;
      Object.assign(cam, gaze(cam, world.block.toWorld(block(still.eye)), world.block.toWorld(block(still.at)), 1)); cam.fov = still.fov * RAD;
      return true;
    },
    /** What is seen of it over the picture, once a frame, after it is drawn; events: what happened in the world. */
    frame(dt, events) {
      if (phase === 'out') {   // from outside: the word at its door
        // while one looks on and has not been in: its word at its door now and then, or, with the door out of a phone's picture, at the edge it lies beyond
        const door_ = toPx(block([0, 0.62, HOUSE.front + 0.1])), hover = view.hovered?.kind === 'house' && open(), away = !!door_ && (door_[0] < 40 || door_[0] > innerWidth - 40), off = away || !!door_ && (door_[1] < 0 || door_[1] > innerHeight);
        quiet = free() ? quiet + dt : 0;
        if (calls > 0 && !off && quiet > (calls === 3 ? 4 : 16)) { calls--; quiet = 0; call = 5; }
        call = free() ? call - dt : 0;
        const edge = away && touch.matches && free() && (quiet > 1.5 || go.classList.contains('there')), want = !!door_ && (hover || edge || (call > 0 && !off));
        api.hover = clamp((api.hover ?? 0) + (want ? dt / WRITE : -1));
        go.classList.toggle('there', edge);
        if (want) {
          const size = ink?.size() ?? 25, text = edge ? (door_[0] > innerWidth / 2 ? 'Pool house >' : '< Pool house') : 'Go in', half = (ink?.width(text, size) ?? 100) / 2 + 14;
          const x = clamp(door_[0], half, innerWidth - half), y = clamp(door_[1], innerHeight * 0.12, innerHeight * 0.88);
          if (edge) go.style.transform = `translate(${Math.round(x - 75)}px, ${Math.round(y - 28)}px)`;
          ink?.show([{ text, x, y, size, p: api.hover }]);
        } else if (ink && api.wrote) ink.show([]);
        api.wrote = want;
        return;
      }
      const h = H();
      for (const e of events) if (e.type === 'house') {
        const d = world.ducks.find((q) => q.id === e.id) ?? guest()?.d;
        if (LINES[e.what]) say(LINES[e.what](d?.name ?? 'It'));
        if (phase === 'in' && (e.what === 'baked' || e.what === 'burst')) visit('room');   // to see where it goes
        if (WATCH[e.what] && e.why !== 'home') look({ at: d && e.what === 'out' ? d.fly?.b.slice() ?? P.DROP : [0, 1.2, 0], ...WATCH[e.what], ...(e.what === 'out' ? { id: e.id } : {}) });
      }
      if ((phase === 'in' || phase === 'door') && !h.guest && h.door > 0.5 && (asked -= dt) <= 0) { asked = 0.7; h.invite(); }   // one comes along; and another when that one has gone
      if (startIn > 0 && (startIn -= dt) <= 0) h.dial(h.tan.left);
      const marks = [], still_ = phase === 'in' && !flight, size = ink?.size() ?? 25, up = innerHeight / (2 * Math.tan(cam.fov / 2)), tall = Math.max(22, size * 0.8);
      const eye = still ? block(still.eye) : null, taken = []; for (const s of things) s.slip = s.mark = null;
      const whole = (text, most) => Math.min(most, most * (innerWidth - 2 * EDGE) / ink.width(text, most));   // as large as the window has room for
      if (still_ && here('shelf') && ink) {
        const text = h.reply > 0 ? 'One is out at sea.' : h.shelf.length ? 'Set one adrift.' : 'The bottles you fill stand here.', s = whole(text, size), wide = ink.width(text, s) / 2, x = innerWidth / 2, y = innerHeight * 0.3;
        taken.push([x - wide, y - s / 2, x + wide, y + s / 2]); marks.push({ text, x, y, size: s });
      }
      for (const s of [thing.back, ...things.filter((q) => q !== thing.back)]) {   // the way back keeps its place, the other words go round it
        const seen = still_ && !!s.show(); let c = seen && !s.edge ? toPx(s.at()) : null; if (c && (c[0] < 8 || c[1] < 8 || c[0] > innerWidth - 8 || c[1] > innerHeight - 8)) c = null;   // out of the picture
        const had = document.activeElement === s.el; s.el.hidden = !(seen && (c || s.edge));   // (hidden, it has lost the focus already)
        if (s.el.hidden) { if (had) panel.focus(); s.p = 0; continue; }
        const px = c ? up / Math.hypot(...s.at().map((v, i) => v - eye[i])) : 0, w = s.edge ? (ink?.width(s.word(), size) ?? 160) + 20 : Math.max(40, 2 * s.w * px), t = s.edge ? 2 * tall : Math.max(40, 2 * s.h * px), x = c ? c[0] : innerWidth / 2, y = c ? c[1] : innerHeight - Math.max(34, size / 2 + EDGE);
        const r = [x - w / 2, y - t / 2, x + w / 2, y + t / 2].map(Math.round);
        s.r = r; if (String(r) !== s.was) { s.was = String(r); Object.assign(s.el.style, { transform: `translate(${r[0]}px, ${r[1]}px)`, width: `${r[2] - r[0]}px`, height: `${r[3] - r[1]}px` }); }
        if (s.slider && !held && s.el.value !== String(Math.round(h.tan.left * 2) / 2)) { s.el.value = String(Math.round(h.tan.left * 2) / 2); s.el.setAttribute('aria-valuetext', `${Math.ceil(h.tan.left)} seconds`); }
        if (s.named) { const name = s.word(); if (s.el.textContent !== name) s.el.textContent = name; }
        s.p = calm() ? 1 : Math.min(1, s.p + dt / WRITE);
        const lit = over === s || s.key; if (s.key) marks.push({ ring: [r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4] });
        const text = s.hint && !lit ? '' : s.word() || (lit ? s.name : ''); if (!text || !ink) continue;
        const wide = ink.width(text, size) / 2, X = s.side ? x + s.side * (w / 2 + wide + 10) : x, Y = s.edge ? y : s.above ? r[1] - size * 0.55 : s.below ? r[3] + size * 0.62 : y;
        const [mx, my] = clearSpot(X, Y, wide, size, taken, innerWidth, innerHeight);
        taken.push(s.mark = [mx - wide, my - size / 2, mx + wide, my + size / 2]); s.slip = [mx - wide - 10, my - tall, mx + wide + 10, my + tall]; marks.push({ text, x: mx, y: my, size, p: s.p });
      }
      if (line.left > 0 && ink) { line.left -= dt; line.p = calm() ? 1 : Math.min(1, line.p + dt / 0.7); const s = whole(line.text, Math.min(size * 1.12, innerWidth * 0.052)), [x, y] = clearSpot(innerWidth / 2, innerHeight * (aspect() < 0.9 ? 0.13 : 0.10), ink.width(line.text, s) / 2, s, taken, innerWidth, innerHeight); marks.push({ text: line.text, x, y, size: s, p: line.left < 0.3 ? line.left / 0.3 : line.p }); }
      ink?.show(marks);
    },
  };
  return api;
}
