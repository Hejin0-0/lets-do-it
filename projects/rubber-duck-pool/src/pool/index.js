// Rubber Duck Pool: a walled pool terrace on a cliff above the sea, filling the page. Rubber ducks circle the big
// pool, go down the slide into the round one on the lawn, are drawn down its drain and ride a clear tube back up
// into the big pool; new ones drop into its middle. The pool answers the canvas (drag a duck or a float, tap a duck,
// click the hourglass, the radio or a deck chair, drag the water, look round); a seat brings its menu (seat-menu.js);
// the page's other controls are being made again, so the hook (window.__pool) holds the rest, for the checks too.
// On the shared diorama engine (@lid/diorama);
// src/main.js hosts it.
import { srgbToLinear as hexLin } from '@lid/diorama/math.js';
import { createDioramaView, sunSetup } from '@lid/diorama/view.js';
import { UO } from '@lid/diorama/renderer.js';
import { setPart } from '@lid/diorama/parts.js';
import { P } from './layout.js';
import { isleH } from './island.js';
import { COLLECTIBLE_VIEW_CONE, createWorld } from './world.js';
import { buildScene, poseScene } from './scene.js';
import { walled } from './scenery.js';
import { createRenderer, PAL, POOL_WATER, fxBase, propBase, instFloats } from './renderer.js';
import { createSound, HEARD, RECORDINGS, createAudioGate } from './sound.js';
import { loadDuckAssets } from './duck-assets.js';
import { createOcean } from './ocean-gpu.js';
import { createFx, FX_FLOATS } from './fx.js';
import { createCritters } from './critters.js';
import { SEA_VIEW_OCCLUDERS, adriftTops, boatSway, clearance, loadProps, poseProps } from './props.js';
import { STATIONS } from './radio.js';
import { daylight } from './daylight.js';
import { installNavigation } from './navigation.js';
import { letter } from './lettering.js';
import { createLogbook } from './logbook.js';
import { createSeating } from './seating.js';
import { createHouseView } from './house-view.js';
import { houseLight } from './house.js';
import { createSeatMenu } from './seat-menu.js';
import { createInk } from './ink.js';
import { createBookView } from './book-view.js';
import { createPropKeys } from './prop-keys.js';
import { createDuckChoice, chooseDuck, chooseHour, createHead, gaze, turned } from './seat-choices.js';
import { createSettings } from './settings.js';
import { buildPortalHref } from '../sanctuary/portal-link.js';
import { homeAt, startVisit, DUSK_SECONDS } from './home.js';
import { broughtHome } from './rescue.js';
import { enter } from './book-spread.js';
import { SIGN, createTitle, overview, pressLetters, shapeOf, titleLook } from './title.js';
import { createSharpness } from './sharpness.js';
import { lidState, stepLid, strike, lidLook, lidLight, mixCam, seatEye, seatLook } from './lid.js';

export const meta = { name: 'Rubber Duck Pool' };

// the name tags' layer (shown by the hook's names(true)): one span per duck over its head
export const extra = `<style>
.pool .dk-tags { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 0; }
.pool .dk-tags span { position: absolute; left: 0; top: 0; padding: 3px 9px 4px; border-radius: 999px; background: rgb(255 255 255 / .88); color: #1f2a30; box-shadow: 0 1px 3px rgb(0 0 0 / .2); font: 600 12px/1.2 system-ui, sans-serif; white-space: nowrap; will-change: transform; }
.pool[data-words="Large"] .dk-tags span { font-size: 17px; }
.pool .dk-tags span.picked { background: #1f2a30; color: #fff; }
.pool .dk-tags span { transition: opacity .15s; }
.pool .dk-tags span.crowded { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .pool .dk-tags span { transition: none; } }
.pool .sound-status { position: fixed; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style><div class="pool"></div>`;

const PAINT = { grass: '#6d9440', tile: '#4cbcb4', tile2: '#1d6a80', grout: '#2a4a50', stone: '#ecd2b6', stone2: '#e0c2a0', coping: '#f0ddc6', mosaic: '#f7c81e', beak: '#f2731e', concrete: '#b8b4ac', band: '#1d5f80', sand: '#f3cca0', terracotta: '#d38a62', tub: '#9a7ed6',
  rock: '#b3a797', rock2: '#8f8880', weed: '#4a5a3a' };
const POOL_SIGMA = POOL_WATER.a.map((v, i) => v + POOL_WATER.s[i]);   // the pools' water's extinction (renderer.js: after minamo)
const SKY_PAL = ['SKY', 'HAZE', 'SEA', 'SHALLOW', 'LID', 'TITLE', 'AFLOAT', 'HOUSE', 'PRESS'];
const POOL_HUES = [[0.14, 0.6, 0.79], [0.42, 0.28, 0.86], [0.8, 0.3, 0.55], [0.16, 0.78, 0.6]].map((c) => { const m = Math.hypot(...c); return c.map((v) => v / m); });   // the slots the time of day sets
const SUN = sunSetup([-0.35, 0.82, 0.45], [0, 1.2, 0], 6);
/** The sun's near shadow map: round what lies before the eye when it is close to things, round what it looks at from afar. */
function shadowAround({ target, dist, az, el }) {
  const ext = Math.min(8, Math.max(dist < 1.4 ? 1.5 : 3, dist * 0.5)), far = Math.min(1, Math.max(0, (dist - 6) / 8)), back = dist - (Math.min(dist, ext * 0.8) * (1 - far) + dist * far);
  return [[target[0] + back * Math.cos(el) * Math.sin(az), target[1] + back * Math.sin(el), target[2] + back * Math.cos(el) * Math.cos(az)], ext, 20, 2048];
}
const ISLAND = [[1.7, 1, 1], 13.5, 32];   // and the wide one, over the whole island

export async function mount(ctx) {
  const { canvas, signal, stage } = ctx, root = stage.el.extra.querySelector('.pool');
  const on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal, ...o });
  const Sound = createSound(), cues = [], cue = (type) => { cues.push({ type }); };   // what the page itself does, heard with the world's next frame
  signal.addEventListener('abort', () => Sound.close());
  let paused = false, follow = false, home = null, visits = 1;
  // the sound starts on the first touch, click or key (a browser lets a page's sound start only then); M or the seated panel's
  // Sound box turns it off and on; a hidden page is silent. Registered before bookView so keyboard gestures still wake
  // or resume audio while the book blocks keys from the scene.
  let store = null;
  try { store = window.localStorage; } catch { /* storage blocked: the book lives for this visit */ }
  const settings = createSettings(store), audio = createAudioGate(Sound, { hidden: () => document.hidden, home: () => home, wanted: settings.get('sound') > 0 });
  // how loud, 0 to 10 (0: off), 7 as the sounds were mixed: the radio's knob on the lid turns it, M turns it off and back on
  const calm = () => stage.reduced.matches || settings.get('move') === 'Gentle', large = () => settings.get('words') === 'Large', fine = () => settings.get('picture') === 'Fine';   // read as they are used: a change in the book is there at once
  const volume = { last: settings.get('sound') || 7, level: () => (audio.wanted ? volume.last : 0), set(n) {
    if (n > 0) { volume.last = n; Sound.volume((n / 7) ** 1.5); }
    settings.set('sound', n);
    if (audio.wanted !== n > 0) audio.set(n > 0);
  } };
  Sound.volume((volume.last / 7) ** 1.5);
  window.addEventListener('pointerdown', audio.wake, { signal, capture: true });
  window.addEventListener('keydown', audio.wake, { signal, capture: true });
  window.addEventListener('click', audio.wake, { signal, capture: true });
  document.addEventListener('visibilitychange', audio.sync, { signal });
  const U = new Float32Array(UO.SIZE);

  // the pool house's bottles, from one visit to the next
  const kept = { read() { try { return JSON.parse(store.getItem('rubber-duck-pool.house.v1')); } catch { return null; } }, write() { try { store.setItem('rubber-duck-pool.house.v1', JSON.stringify(world.house.saved())); } catch { /* no storage: they last for this visit */ } } };
  // each page load is a visit: its own pick among the book's unfound items, its own delay and spot at sea
  let visitSeed = Math.floor(Math.random() * 2 ** 31);
  const world = createWorld({ reduced: calm(), seed: 14, visit: visitSeed, occluders: SEA_VIEW_OCCLUDERS, house: kept.read(), swanAfloat: true });
  world.lid = lidState();   // the player's things, on the lid of the cooler by the chair last sat in
  const { mesh, parts } = buildScene();
  const ocean = await createOcean(ctx.gpu.device);
  if (signal.aborted) return;
  ctx.progress?.(0.2);
  const phone = matchMedia('(pointer: coarse)').matches;
  const ducks = await loadDuckAssets(ctx.gpu.device, phone ? 512 : 1024);
  if (signal.aborted) return;
  ctx.progress?.(0.45);
  const props = await loadProps();
  if (signal.aborted) return;
  ctx.progress?.(0.8);
  // the title in the sand (title.js): its letters are drawn again when the window's shape asks for other lines
  const title = createTitle({ skip: ctx.arrived });
  let lettered = null;
  const quality = () => (phone || !fine() ? 'low' : 'high');
  const renderer = await createRenderer(ctx.gpu, canvas, mesh, ducks, ocean, props, quality());   // a phone, or the Fast picture: no occlusion or grain, a shorter bloom
  if (signal.aborted) return;
  const fxAt = fxBase(mesh), fx = createFx(P.rng(7), calm);   // the bursts, sprays and night shows, after the hats in inst
  const critters = createCritters(P.rng(11));   // the gulls, butterflies, fireflies and fish, drawn after the bursts
  critters.settle(world.day.hour);
  const propAt = propBase(mesh);   // the props' placements, after the bursts
  const inst = new Float32Array(instFloats(mesh)), waterBuf = new Float32Array(P.GN * P.GN * 4), bubBuf = new Float32Array(400 * 4);
  setPart(inst, 0, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  // the seat arrives as the camera's ease ends; with reduced motion the camera cuts to it (the view's reduced) and the seat
  // arrives the next frame
  const SIT_S = 2.2, seating = createSeating({ seats: P.SEATS, duration: SIT_S });
  seating.on((e) => { if (e.type === 'arrive') cue('sit'); else if (e.type === 'stand' && e.reason !== 'home') cue('stand'); });
  const LEAN_S = 0.75, lean = { on: false, there: 0, up: null, eye: null, az: 0, set(v) { lean.on = !!v && seating.phase === 'seated'; } };   // leaning in to the cooler's lid: whether, how far, the upright gaze it leaves, where the eye was put last, and which way the player looked before
  // seated, a drag, the arrows and the wheel move the head and the eyes, never the seat: only Escape, "Stand up", R or walking off leaves it
  const head = createHead(), inSeat = () => seating.seat !== null, looks = () => seating.phase === 'seated' && !lean.on;
  const turnHead = (az, el) => { if (looks()) head.turn(az, el); return inSeat(); }, lookCloser = (k) => { if (looks()) head.zoom(k); return inSeat(); };
  const GAZE_RATE = 1.5;   // how quickly the seated gaze turns to the duck being watched (and back), per second; reduced motion: at once
  const { cam0, fitPoints, ...ZOOM } = overview(canvas.clientWidth / canvas.clientHeight);   // the standing view, for the window as it opened
  const sharp = createSharpness();
  const view = createDioramaView({
    canvas, signal, renderer, block: world.block, water: world.water, sun: SUN, cam0, fitPoints, tiltMax: P.TILT_MAX, far: 6000,
    ...ZOOM,
    get sharpness() { return sharp.k; },
    get maxDpr() { return !fine() ? 1 : phone ? 1.5 : 2; },   // a phone's small screen stays sharp at 1.5, and its GPU fills 44% fewer pixels than at 2
    obstacles: () => [], clearance: (p) => Math.min(clearance(p), p[1] - Math.max(isleH(p[0], p[2]), P.SEA, world.water.isWet(p[0], p[2]) ? world.water.levelAt(p[0], p[2]) : 0)), pick: (o,d) => world.pick(o,d,seating.seat), bodies: world.hand, get reduced() { return calm(); },
    onInterrupt: () => { houseView.interrupt(); seating.stand('moved'); },
    turn: (dx, dy) => turnHead(...[dx, -dy].map((v) => v * 2 * view.cam.fov / canvas.clientHeight)), zoom: lookCloser,   // the scene goes with the hand
    onWaterTap: (p) => world.dabble(p[0], p[2]),
    handlers: {   // a tap (quick, still press) turns the hourglass, tunes the radio, toggles a cooler, or sits in a deck chair; a drag from one turns the camera
      glass: { start: (hit) => hit, tap() { world.turnGlass(); } },
      radio: { start: (hit) => hit, tap() { world.tuneRadio(); } },
      cooler: { start: (hit) => hit, tap(hit) { if (hit.cooler !== world.coolers.locked) world.coolers.toggle(hit.cooler); else if (!seating.sit(hit.cooler)) lean.set(true); } },   // the one with the player's things: sit by it, and lean in
      seat: { start: (hit) => hit, tap(hit) { seating.sit(hit.seat); } },
      sign: { start: (hit) => hit, tap(hit) { travel(hit.place); } },   // an arm of the signpost
      house: { start: (hit) => hit, tap() { houseView.enter(); } },   // the pool house's door
      gift: { start: (hit) => hit, tap(hit) { boat.send(hit.id); } },   // one of the two adrift when every page is found
    },
  });
  const cam = view.cam, SEES = cam.fov;
  // A seat holds the camera at its eye until the player stands up; walking off (W, A, S, D) is standing up too, and the
  // view goes back to where one stands before it walks: never from inside the chair's back or the glass of the tube.
  const reset = () => { setFollow(false); if (!seating.stand('reset')) view.resetView(); };
  const navigation=installNavigation({canvas,signal,view,block:world.block,...ZOOM,onMove:()=>{follow=false;if(seating.stand('walk'))navigation.clear();},onReset:reset,seated:inSeat,turn:turnHead,zoom:lookCloser});
  /** What the sea chair shows of the sea in this window: which way it looks, how far to either side, and what stands before it (undefined in a window too narrow to show two gifts apart). */
  const seaView = () => {
    const aspect = canvas.clientWidth / canvas.clientHeight; if (!(aspect >= 0.4 && aspect < 10)) return;
    const eye = seatEye(1, aspect), at = seatLook(1, aspect);
    return { az: Math.atan2(at[0] - eye[0], at[2] - eye[2]), half: Math.min(COLLECTIBLE_VIEW_CONE, Math.atan(aspect * Math.tan(SEES / 2)) - 0.03), occluders: SEA_VIEW_OCCLUDERS };
  };
  seating.on((e) => {
    if (e.type === 'sit') { title.free = true; title.go(calm()); world.lid.next = e.seat; world.coolers.lock(e.seat); navigation.clear(); setFollow(false); view.lookFrom(seatEye(e.seat, canvas.clientWidth / canvas.clientHeight), seatLook(e.seat, canvas.clientWidth / canvas.clientHeight), SIT_S, true); }
    else if (e.type === 'arrive') world.collectibles.arm(seaView());   // the visit's item starts to come once the player first sits down, not when a seat is chosen and left on the way (arming again changes nothing)
    else if (e.type === 'stand') { duckChoice.forget(); if (e.reason !== 'moved') view.resetView(1.5, 0.9); }   // Stand up, Escape, R: the standing overview
  });
  const book = createLogbook(store, { now: Date.now });   // the date a page is found, shown in the book
  world.collectibles.setCollected(book.pages.filter((p) => p.found).map((p) => p.id));   // a page already found never drifts in again
  on(window, 'storage', () => {
    book.sync();
    world.collectibles.setCollected(book.pages.filter((p) => p.found).map((p) => p.id));
  });
  // closing the page is leaving too: the boat ends its trip and what it carries is recorded, as on Go home (home.js)
  // what a finger does to a duck is felt in it too, on a device that can (Android's browsers)
  const FELT = { squeak: 10, plop: 6, burst: 45 }; let finger = -Infinity;
  on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch') finger = performance.now(); }, { capture: true });
  const feel = (events) => { const ms = performance.now() - finger < 400 && Math.max(0, ...events.map((e) => FELT[e.what ?? e.type] ?? 0)); if (ms && !calm() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };
  const keepHouse = (events) => { if (events.some((e) => e.type === 'house' && /^(bottled|adrift|reply|answered)$/.test(e.what))) kept.write(); };
  on(window, 'pagehide', () => { world.boatHome(); keepHouse(world.events); book.observe(world, world.events); book.flush(); });
  // a phone may close a hidden page without a pagehide, and a hidden page may draw no frame: what the book saves at once (a
  // find, a summon, a Send it back) goes to it now; each is recorded once however often it is passed, so the next frame's
  // pass changes nothing
  const keptAtOnce = (e) => e.type === 'collected' || e.type === 'summoned' || e.type === 'sendBack';
  on(document, 'visibilitychange', () => { if (document.hidden) { keepHouse(world.events); book.observe(world, world.events.filter(keptAtOnce)); book.flush(); } });
  // the book's Summon into the pool: only what the book holds is summoned, and the world makes the item's one place in
  // the pool; no record of the book is read for anything else or changed
  const summon = { has: (id) => world.summons.has(id), request: (id) => (book.found(id) ? world.summon(id) : false),
    leaving: (id) => world.summons.leaving(id), sendBack: (id) => world.sendBack(id) };   // Send it back: a gull takes it away
  for (const id of book.inPool) if (book.found(id)) world.summon(id, { restore: true });   // what was left in the pool last visit floats there again
  const places = [{ id: 'pool', name: 'The Pool' },
    { id: 'sanctuary', name: 'The Sanctuary', href: () => buildPortalHref('sanctuary.html', { hour: world.day.hour, muted: !audio.wanted }) },   // it takes the hour and the quiet along
    { id: 'afterhours', name: 'After Hours', href: () => './afterhours.html' }];
  /** Where an arm of the signpost points: another place, or this one (the whole of it seen again). */
  function travel(id) {
    const p = places.find((q) => q.id === id), a = SIGN.arms.find((q) => q.place === id), at = view.toPx([SIGN.at[0] + a.way * a.w * 0.2, isleH(...SIGN.at) + a.y, SIGN.at[1]]);
    if (!p.href) reset(); else enter(p, [at[0] - 80, at[1] - 45, 160, 90], root, calm());
  }
  /** What a setting changes at once (the rest reads it as it goes). */
  function onSet(key) {
    if (key === 'picture') { renderer.post.setQuality(quality()); view.resize(); }
    else if (key === 'words') { wordSize(); bookView.layout(); }
  }
  const bookView = createBookView({ root, book, summon, signal, settings, sound: volume, places, onSet, now: Date.now, cue });   // opened from the seat's menu
  // the boat as the seat's menu offers it: anything adrift (the book's bottles, a flyer at sea), whether it is out, what
  // it last brought home this visit, and the pages found; read when the menu draws
  // opened: that find filled a shelf and opened the next; away: the trip ended while the player was gone (newVisit)
  let brought = [], broughtPages = [], opened = false, away = false;
  let chase = null;   // the boat just sent: seated, the gaze goes up from the lid, by the sea to what the boat fetches, and with the boat a little way back (left); then to the duck that a gift it brought went to (to)
  const chased = () => { if (chase.to) return world.ducks.find((q) => q.id === chase.to)?.body.p; const b = world.boat, c = world.collectibles.adrift.find((q) => q.id === b.target), d = world.ducks.find((q) => q.id === b.target); return b.state === 'home' ? b.p : c ? [c.at[0], P.SEA, c.at[1]] : d ? d.body.p : null; };
  /** Of what is adrift, the one nearer to where the player looks. */
  const faced = () => {
    const [ex, , ez] = P.SEATS[seating.seat ?? 1].eye, off = ({ at: [x, z] }) => 1 - Math.cos(Math.atan2(ex - x, ez - z) - lean.az);
    return world.collectibles.adrift.sort((a, b) => off(a) - off(b))[0]?.id;
  };
  const boat = {
    state: () => ({ adrift: world.collectibles.adrift.length + world.ducks.filter((d) => d.state === 'sea').length, out: world.boat.state !== 'moored',
      inSight: world.collectibles.adrift.length > 0, waiting: world.collectibles.list.some((c) => c.state === 'hidden' && c.t !== null), brought, opened, away, found: book.pages.filter((p) => p.found).length, total: book.pages.length, complete: book.complete }),
    send: (id = faced()) => { const sent = world.sendBoat(id); if (sent) { brought = []; broughtPages = []; opened = false; away = false; chase = { wait: 0.7, left: 3, duck: world.selected }; } return sent; },
  };
  // the duck to watch and the hour as the seat's menu offers them: the world's own selection and clock, so there is no
  // second copy of either; a choice moves no camera (the seat's eye stays)
  const duckChoice = createDuckChoice();
  const choices = {
    ducks: () => duckChoice.view(world.ducks, world.selected),
    chooseDuck: (id) => { if (id === null) duckChoice.forget(); return chooseDuck(world, id); },
    chooseHour: (id) => chooseHour(world, id),
    hour: () => world.day.hour,
  };
  const soundStatus = document.createElement('p'); soundStatus.className = 'sound-status';
  soundStatus.setAttribute('role', 'status'); soundStatus.setAttribute('aria-live', 'polite');
  root.append(soundStatus); signal.addEventListener('abort', () => soundStatus.remove());
  on(window, 'keydown', (e) => {
    if (!home && e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.type !== 'range' && e.target.closest?.('input, select, textarea, [contenteditable="true"]'))) {
      volume.set(audio.wanted ? 0 : volume.last); soundStatus.textContent = audio.wanted ? 'Sound is on.' : 'Sound is off.';
    }
  });
  let pointed = null;   // the thing on the lid under the pointer
  const chairs = {
    free: () => title.leaves() && shift >= 1 && !home && !bookView.isOpen && !houseView.open,
    known: () => book.pages.some((p) => p.found),
    over: () => (view.hovered?.kind === 'seat' ? view.hovered.seat : null),
    near: () => { const e = view.rayAt(innerWidth / 2, innerHeight / 2).o, far = (i) => Math.hypot(...P.SEATS[i].at.map((v, k) => v - e[k * 2])); return P.SEATS.map((_, i) => i).sort((a, b) => far(a) - far(b)); },
    at(i) {   // close over the top of its back, when nothing stands before the chair
      const s = P.SEATS[i], at = view.toPx([s.at[0], s.y + 0.56, s.at[1]]), sling = view.toPx([s.at[0], s.y + 0.3, s.at[1]]);
      if (!at || !sling || at[0] < 30 || at[0] > innerWidth - 30 || at[1] < 30 || at[1] > innerHeight - 30) return null;
      const r = view.rayAt(...sling), hit = world.pick(r.o, r.d);
      if (walled(r.o, [s.at[0], s.y + 0.3, s.at[1]])) return null;
      return hit?.kind === 'seat' && hit.seat === i ? at : null;
    },
  };
  const seatMenu = createSeatMenu({ root, seats: P.SEATS, seating, toPx: view.toPx, fallback: canvas, boat, choices, bookView, goHome, sound: volume, lean, lid: world.lid, strike: () => strike(world.lid), point: (id) => { pointed = id; }, cue, chairs, calm, large, signal });
  const propKeys = createPropKeys({ root, world, soundOn: () => Sound.on, signal,   // the radio, the hourglass, the coolers and the two gifts adrift, for a keyboard (the pointer clicks them in the scene)
    send: (id) => (boat.send(id) ? (inSeat() ? '' : 'The boat is out.') : world.boat.state !== 'moored' ? 'The boat is out.' : world.collectibles.adrift.some((c) => c.id === id) ? 'The boat cannot get there just now.' : 'Nothing is adrift.') });   // (seated, the seat's menu says it is out)
  const houseView = createHouseView({ root, world, view, cam, fallback: canvas, open: () => title.leaves() && !home && !bookView.isOpen, before: () => { if (seating.seat !== null) seating.stand('moved'); navigation.clear(); setFollow(false); }, after: () => view.resetView(calm() ? 0 : 1.5), calm, large, free: () => title.leaves() && shift >= 1 && !home && !bookView.isOpen && seating.phase === 'standing', signal });
  // name tags: one span per duck, placed over its head each frame while they are shown
  const tagLayer = document.createElement('div'); tagLayer.className = 'dk-tags'; tagLayer.setAttribute('aria-hidden', 'true');
  root.prepend(tagLayer); signal.addEventListener('abort', () => tagLayer.remove());
  const tagOf = new Map();
  function wordSize() { root.dataset.words = settings.get('words'); for (const el of tagOf.values()) { el.w = el.h = 0; el.dataset.picked = ''; } }
  wordSize();
  let showTags = false;
  function placeTags() {
    const seen = new Set(), list = [], ce = Math.cos(cam.el), eye = [cam.target[0] + cam.dist * ce * Math.sin(cam.az), cam.target[1] + cam.dist * Math.sin(cam.el), cam.target[2] + cam.dist * ce * Math.cos(cam.az)];
    for (const d of world.ducks) {
      if (!showTags && !(seating.phase === 'seated' && !lean.on && d === world.selected)) continue;   // seated, the duck being watched shows its name
      const b = d.body, at = d.state === 'tube' && b.p[1] < P.terrainH(b.p[0], b.p[2]) ? null : view.toPx([b.p[0], b.p[1] + 0.24, b.p[2]]);
      if (!at) continue;
      let el = tagOf.get(d);
      if (!el) { el = document.createElement('span'); tagLayer.append(el); tagOf.set(d, el); }
      el.hidden = false;
      el.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -100%)`;
      const picked = `${d === world.selected ? 1 : 0}:${window.devicePixelRatio || globalThis.devicePixelRatio || 1}`;
      el.classList.toggle('picked', d === world.selected);
      if (el.dataset.picked !== picked) { el.dataset.picked = picked; letter(el, d.name); }   // its colours turn when picked, and redraw sharp if DPR changes
      list.push({ d, el, at, rank: d === world.selected ? -1e9 : (el.classList.contains('crowded') ? 0 : -1e6) + Math.hypot(b.p[0] - eye[0], b.p[1] - eye[1], b.p[2] - eye[2]) });
      seen.add(d);
    }
    for (const [d, el] of tagOf) if (!seen.has(d)) {
      if (world.ducks.includes(d)) el.hidden = true;   // keep the tag and its canvas while the duck is only out of sight
      else { el.remove(); tagOf.delete(d); }
    }
    // in a crowd, a name only where it covers none shown before it: the picked duck's, then those shown a moment ago (so
    // they don't flicker), then the nearest
    const shown = [];
    for (const t of list.sort((a, b) => a.rank - b.rank)) {
      const w = (t.el.w ||= t.el.offsetWidth) || 48, h = (t.el.h ||= t.el.offsetHeight) || 20, r = [t.at[0] - w / 2 - 2, t.at[1] - h - 2, t.at[0] + w / 2 + 2, t.at[1] + 2];
      const free = t.d === world.selected || !shown.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
      t.el.classList.toggle('crowded', !free);
      if (free) shown.push(r);
    }
  }
  const setFollow = (v) => {
    follow = v && world.ducks.length > 0;
    if (follow && !world.selected) world.selected = world.ducks[Math.floor(Math.random() * world.ducks.length)];
  };

  // A focusable live region and a separate dark veil keep the farewell readable throughout the fade.
  const homeLayer = document.createElement('div');
  homeLayer.innerHTML = `<style>.pool .home-scene { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; pointer-events: auto; outline: none; } .pool .home-scene[hidden] { display: none; } .pool .home-veil { position: absolute; inset: 0; background: #080d19; } .pool .home-ink { position: absolute; inset: 0; width: 100%; height: 100%; } .pool .home-ink[hidden] { display: none; } .pool .home-line { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }</style><div class="home-scene" role="dialog" aria-modal="true" aria-labelledby="home-line" tabindex="-1" hidden><div class="home-veil"></div><canvas class="home-ink" aria-hidden="true" hidden></canvas><p class="home-line" id="home-line" role="status" aria-live="polite"></p></div>`;
  root.append(homeLayer); signal.addEventListener('abort', () => homeLayer.remove());
  const homeScene = homeLayer.querySelector('.home-scene'), veil = homeLayer.querySelector('.home-veil'), line = homeLayer.querySelector('.home-line'), farewell = createInk(homeLayer.querySelector('.home-ink'), large);
  const blockedKeys = new Set(), pointers = new Set();
  on(window, 'blur', () => { blockedKeys.clear(); pointers.clear(); });
  on(window, 'pointerdown', e => { if (!home) pointers.add(e.pointerId); }, { capture: true });
  for (const type of ['pointerup', 'pointercancel']) on(window, type, e => pointers.delete(e.pointerId), { capture: true });
  for (const type of ['keydown', 'keyup']) on(window, type, e => {
    if (type === 'keydown' && home) blockedKeys.add(e.code);
    const block = home || blockedKeys.has(e.code);
    if (type === 'keyup') blockedKeys.delete(e.code);
    if (block) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu']) {
    on(window, type, e => { if (home) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true, passive: false });
  }
  function finishHome() {
    home = null; homeScene.hidden = true; line.textContent = ''; farewell?.show([]); canvas.focus();
  }
  function releasePointers() {
    view.cancel();
    for (const id of pointers) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    pointers.clear();
  }
  function newVisit() {
    releasePointers(); bookView.close(); houseView.drop(); seating.stand('home'); seatMenu.frame(); navigation.clear(); setFollow(false); duckChoice.forget(); fx.reset();
    let next = Math.floor(Math.random() * 2 ** 31);
    if (next === visitSeed) next = (next + 1) % 2 ** 31;
    // what the boat brought home while the screen darkened (Go home clears it) is said on the next visit too: pages only, never ducks
    const shelves = book.pages.length, landed = startVisit(world, book, next), before = home ? broughtPages : [], duringFade = before.length > 0;
    if (landed.length) kept.write();   // a gift may have gone to its shelf
    critters.settle(world.day.hour);
    if (landed.length) { brought = [...before, ...broughtHome([{ type: 'collected', ids: landed }], [])]; opened = (duringFade && opened) || book.pages.length > shelves; }
    else { brought = before; if (!duringFade) opened = false; }
    broughtPages = [];
    away = landed.length > 0 || duringFade;
    visitSeed = next; visits++; view.resetView(); if (!ctx.arrived) title.show();
  }
  function goHome() {
    if (home) return 'busy';
    releasePointers();
    bookView.close(); houseView.drop(); seating.stand('home'); seatMenu.frame(); navigation.clear(); setFollow(false);
    home = { elapsed: 0, startHour: world.day.hour, changed: false }; brought = []; broughtPages = []; opened = false; away = false;
    world.leaving = true; world.setDayRun(false); veil.style.opacity = '0'; homeScene.hidden = false; line.textContent = 'See you tomorrow.'; homeScene.focus();
    return 'going';
  }
  function advanceHome(dt) {
    if (!home) return;
    const next = home.elapsed + Math.max(0, dt);
    if (!home.changed && next >= DUSK_SECONDS) {
      home.elapsed = DUSK_SECONDS; home.changed = true;
      veil.style.opacity = '1'; newVisit();
    } else home.elapsed = next;
    const scene = homeAt(home.elapsed, home.startHour, calm());
    if (!scene) { finishHome(); return; }
    veil.style.opacity = String(scene.opacity);
    if (farewell) {   // written as the light goes; it leaves with the dark
      const size = Math.min(farewell.size() * 1.35, innerWidth * 0.085);
      farewell.show([{ text: line.textContent, x: innerWidth / 2, y: innerHeight / 2, size, p: calm() ? 1 : Math.min(1, Math.max(0, (home.elapsed - 0.35) / 1.5)), dark: false }]);
      homeLayer.querySelector('.home-ink').style.opacity = scene.phase === 'dawn' ? String(scene.opacity) : '1';
    }
    if (scene.hour !== null && !home.changed) world.setHour(scene.hour);
  }

  U.set([...hexLin(PAINT.grass), 0], UO.PAL);
  for (const [k, slot] of Object.entries(PAL)) if (!SKY_PAL.includes(k)) U.set([...hexLin(PAINT[k.toLowerCase()]), 0], UO.PAL + 4 * slot);
  let look = null, lookOver = {};
  /** The depth of field: focused on what the camera looks at; all of the resort is sharp, as in its
   * pictures; only the horizon and what is right before the eye go a little soft. */
  const focus = () => ({ focus: cam.dist, dof: 0.06 + 0.12 * Math.min(1, Math.max(0, (cam.dist - 8) / 18)) + 0.3 * lean.there + 0.35 * houseView.near });
  /** The sun (or moon), the sky, the sea, the pools' glow and the look (exposure, grading, bloom) for the hour. */
  function timeOfDay(hour) {
    const L = daylight(hour);
    look = houseView.open ? { ...L.look, contact: 0 } : L.look;   // (indoors nothing casts by the sun's march)
    Object.assign(SUN, sunSetup(L.dir, ...shadowAround(cam))); SUN.far = sunSetup(L.dir, ...ISLAND); SUN.tint = L.tint;
    U.set([...POOL_SIGMA, L.exposure], UO.SIGMA); U.set([...poolGlow(L), 0], UO.TINT);
    U.set([...L.sky, L.night], UO.PAL + 4 * PAL.SKY); U.set([...L.haze, L.lst], UO.PAL + 4 * PAL.HAZE);
    U.set([...L.sea, 0], UO.PAL + 4 * PAL.SEA); U.set([...L.shallow, 0], UO.PAL + 4 * PAL.SHALLOW);
    U.set([...(world.lid.site === null ? [0, 0, 0] : lidLight(world.lid.site)), 2.6 * world.lid.glow], UO.PAL + 4 * PAL.LID);
    return L;
  }
  /** The pools' glow: by night its lamps drift slowly through aqua, violet, rose and sea green, a round in a minute. */
  function poolGlow(L) {
    const t = (world.time / 15) % POOL_HUES.length, a = POOL_HUES[Math.floor(t)], b = POOL_HUES[(Math.floor(t) + 1) % POOL_HUES.length], e = t % 1, m = Math.hypot(...L.glow), k = 0.3 * L.night;
    return L.glow.map((v, i) => v + ((a[i] + (b[i] - a[i]) * e * e * (3 - 2 * e)) * m - v) * k);
  }

  // While the title stands the camera is held at the water's edge, square to the picture; when the wave turns back it rises
  // to the overview (or to the chair that was pressed), and the framing's shift comes in with it.
  let framed = cam.shift, shown = framed, shift = 1, left = true, then = null, way = 0, was = [0, 0];
  /** The title goes: the wave, and what comes after it (sitting down, say) once the camera is let go. */
  function leaveTitle(next = null) { if (title.go(calm())) then = next; }
  const held = () => !title.leaves() && !home;
  on(window, 'pointerdown', (e) => { if (held() && e.target === canvas) e.stopImmediatePropagation(); }, { capture: true });
  on(window, 'pointerup', (e) => {
    if (!held() || e.target !== canvas) return;
    e.stopImmediatePropagation();
    const r = view.rayAt(e.clientX, e.clientY), hit = world.pick(r.o, r.d);
    if (hit?.kind === 'sign' && hit.place !== 'pool') travel(hit.place);
    else leaveTitle(hit?.kind === 'seat' ? () => seating.sit(hit.seat) : hit?.kind === 'house' ? () => houseView.enter() : null);
  }, { capture: true });
  on(window, 'wheel', (e) => { if (held() && e.target === canvas) leaveTitle(); }, { capture: true, passive: true });
  on(window, 'keydown', (e) => { if (held() && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(Tab|Shift|CapsLock|F\d+)$/.test(e.key) && !e.target.closest?.('button, input, dialog')) leaveTitle(); });
  const pressed = [0, 1, 2].map(() => ({ body: null, w: 0 }));
  function titleFrame(dt) {
    title.step(dt); world.beachToys = title.phase === 'gone' ? Math.max(1e-3, Math.min(1, title.dry * 2)) : 1e-3;
    if (cam.shift !== shown) framed = cam.shift;   // the view has framed itself anew
    const aspect = canvas.clientWidth / canvas.clientHeight;
    if (!title.leaves()) {
      const k = titleLook(aspect), e = world.block.toWorld(k.eye), at = world.block.toWorld(k.at), d = e.map((v, i) => v - at[i]), dist = Math.hypot(...d);
      Object.assign(cam, { az: Math.atan2(d[0], d[2]), el: Math.asin(d[1] / dist), dist, target: at });
      if (lettered !== shapeOf(aspect)) { lettered = shapeOf(aspect); renderer.press(pressLetters(aspect)); }
      shift = 0; left = false;
    } else {
      if (!left) { left = true; if (!title.free) view.resetView(2.4); then?.(); then = null; }
      shift = calm() ? 1 : Math.min(1, shift + dt / 2.4);
    }
    const s = shift * shift * (3 - 2 * shift);
    cam.shift = shown = s === 1 ? framed : framed.map((v) => v * s);
    U.set(title.wave(), UO.PAL + 4 * PAL.TITLE);
    // what stirs the sea: the boat, its wake growing and dying with its way, and up to two things adrift
    const b = world.boat, going = b.state !== 'moored';
    way += ((going && Math.hypot(b.p[0] - was[0], b.p[2] - was[1]) > 1e-4 ? 1 : 0) - way) * Math.min(1, dt * 1.5); was = [b.p[0], b.p[2]];
    U.set([b.p[0], b.p[2], b.yaw + boatSway(world.time), way * (1 + b.row)], UO.PAL + 4 * PAL.AFLOAT);
    // what lies on the grass, three things at most: the blades go down under it and come up again behind it
    const low = [...world.ducks.map((d) => d.body), ...world.toys].filter((q) => q.p[1] - q.rad < P.LAWN + 0.03 && Math.abs(P.terrainH(q.p[0], q.p[2]) - P.LAWN) < 0.02);
    pressed.forEach((s, i) => {
      if (s.body && !low.includes(s.body) && s.w < 0.02) s.body = null;
      s.body ??= low.find((q) => !pressed.some((o) => o.body === q)) ?? null;
      s.w += ((low.includes(s.body) ? 1 : 0) - s.w) * Math.min(1, dt * 7);
      U.set(s.body ? [s.body.p[0], s.body.p[2], s.body.rad * 0.8, s.w] : [0, 0, 1, 0], UO.PAL + 4 * (PAL.PRESS + i));
    });
    const floating = world.collectibles.list.filter((c) => c.at);
    for (let i = 0; i < 2; i++) { const a = floating[i]; U.set(a ? [a.at[0], a.at[1], a.kind === 'hat' ? 0.19 : 0.13, a.size] : [0, 0, 0, 0], UO.PAL + 4 * (PAL.AFLOAT + 1 + i)); }
  }

  let fps = 60;
  function draw(dt) {
    world.reduced = calm();
    world.holdGulls = bookView.isOpen;
    if (!paused) world.advance(dt);
    advanceHome(dt);
    navigation.frame(dt);
    if (follow) {   // ride along with the chosen duck
      const d = world.selected;
      if (!d) setFollow(false);
      else { const k = calm() ? 1 : Math.min(1, dt * 2.5), p = d.body.p; cam.target = cam.target.map((v, i) => v + (p[i] - v) * k); cam.dist += (Math.min(cam.dist, 5.5) - cam.dist) * k; }
    }
    const L = timeOfDay(world.day.hour);
    titleFrame(dt);
    const CAMV = view.frame(dt, U, world.time);
    const ce = Math.cos(cam.el), eye = world.block.toLocal([cam.target[0] + cam.dist * ce * Math.sin(cam.az), cam.target[1] + cam.dist * Math.sin(cam.el), cam.target[2] + cam.dist * ce * Math.cos(cam.az)]);   // as view.js places it
    seating.update(calm() ? SIT_S : dt);
    // seated: the eye stays at the seat and the gaze turns to the duck being watched, else back to the seat's own look, and
    // the player's own look round is on top of it. A duck in hand (floating while held, not on a ride) or out of sight under the island in the tube holds the gaze still
    if (seating.phase !== 'seated') { lean.on = false; lean.there = 0; lean.up = lean.eye = chase = null; head.straight(); head.frame(dt, null, calm()); }
    else {
      const from = seatEye(seating.seat, canvas.clientWidth / canvas.clientHeight), d = world.selected;
      if (chase) {
        if (chase.wait > 0 && (chase.wait -= dt) <= 0) lean.set(false);   // once the bell has been seen to ring
        if (chase.to || world.boat.state === 'home') chase.left -= dt;
        if (chase.left <= 0 || (!chase.to && world.boat.state === 'moored') || d !== chase.duck || (chase.wait <= 0 && lean.on)) chase = null;
      }
      lean.up ??= { az: cam.az, el: cam.el, dist: cam.dist, target: cam.target.slice() };
      if (!(d && ((d.body.state === 'held' && d.state === 'float') || (d.state === 'tube' && d.body.p[1] < P.terrainH(d.body.p[0], d.body.p[2])))))
        lean.up = gaze(lean.up, world.block.toWorld(from), world.block.toWorld((chase && chase.wait <= 0 && (chase.to || P.SEATS[seating.seat].id !== 'pool') && chased()) || (d ? d.body.p : seatLook(seating.seat, canvas.clientWidth / canvas.clientHeight))), calm() ? 1 : 1 - Math.exp(-dt * GAZE_RATE));
      lean.there = calm() ? +lean.on : Math.min(1, Math.max(0, lean.there + (lean.on ? dt : -dt) / LEAN_S));
      let to = lean.up; lean.eye = null;
      if (lean.there > 0) {
        const k = lean.there * lean.there * (3 - 2 * lean.there), lid = lidLook(world.lid.site, canvas.clientWidth / canvas.clientHeight), at = world.block.toWorld(lid.eye);
        to = mixCam(lean.up, gaze(lean.up, at, world.block.toWorld(lid.at), 1), k);
        lean.eye = from.map((v, i) => v + (lid.eye[i] - v) * k);
      }
      if (lean.on) head.straight();
      head.frame(dt, chase ?? (d && d.body.state !== 'held' ? d : null), calm());
      Object.assign(cam, turned(to, head.az, head.el));
      if (!lean.there) lean.az = cam.az;
    }
    if (!houseView.open) cam.fov = SEES / head.near;
    houseView.steer(dt); U.set(houseLight(world), UO.PAL + 4 * PAL.HOUSE);
    const nDucks = poseScene(inst, parts, world, L, true);
    for (const e of world.events) {
      if (e.type === 'voice') fx.burst([e.x, e.y, e.z], e.colour);
      else if (e.type === 'splash' && (e.speed ?? 1) >= 0.5) fx.splash([e.x, world.water.surface(e.x, e.z), e.z], e.speed ?? 1);
      else if (e.type === 'puff') fx.puff(e);
    }
    keepHouse(world.events);
    critters.step(dt, world.day.hour);
    for (const e of critters.events) if (e.type === 'fishSplash') fx.splash([e.x, P.SEA, e.z], 0.8);
    fx.show(dt, L.night);
    fx.glints(dt, adriftTops(world));
    fx.step(dt);
    const nOwn = fx.pack(inst, fxAt), nFx = nOwn + critters.pack(inst, fxAt + nOwn * FX_FLOATS, world.summons.gulls);
    poseProps(inst, propAt, world);
    world.water.pack(waterBuf);
    const nBubbles = world.bubbles.pack(bubBuf);
    ocean.update(world.time);
    renderer.render({ U, cam: CAMV, sun: SUN.SUNV, sunFar: SUN.far.SUNV, water: waterBuf, foam: world.foam.pack(), inst, instFloats: inst.length, bubbles: bubBuf, nBubbles, nDucks, duckRuns: parts.duckRuns, hatRuns: parts.hatRuns, nFx, post: { ...look, ...focus(), ...lookOver } });
    const happened = world.events.concat(fx.events, critters.events);
    const shelves = book.pages.length;
    book.observe(world, happened);
    feel(happened);
    const home = broughtHome(happened, world.ducks);
    const to = happened.find((e) => e.type === 'gifted')?.id;
    if (to && seating.phase === 'seated' && !lean.on && !bookView.isOpen) chase = { wait: 0, left: 5, duck: world.selected, to };
    if (home) { cue('home'); brought = home; broughtPages = broughtHome(happened.filter((e) => e.type === 'collected'), []) || []; opened = book.pages.length > shelves; away = false; }
    stepLid(world.lid, calm() ? 1 : dt, { volume: volume.level() / 10, out: world.boat.state !== 'moored', fresh: false, lift: pointed === 'home', here: seating.phase === 'seated' });
    placeTags(); seatMenu.frame(); propKeys.frame(); houseView.frame(dt, happened); bookView.frame(dt);
    Sound.frame(happened.concat(cues.splice(0)), { station: world.station, hour: world.day.hour, eye, at: world.block.toLocal(cam.target), run: { tan: world.house?.tan.on } });
    world.events.length = 0; fx.events.length = 0; critters.events.length = 0;
  }
  view.start();
  let first = true;
  ctx.frames((dt) => { if (sharp.frame(dt) && !view.sharpen() && sharp.k > 1) sharp.full(); if (dt > 0) fps += (1 / dt - fps) * 0.05; draw(dt); if (first) { first = false; ctx.gpu.device.queue?.onSubmittedWorkDone().then(() => ctx.progress?.(1)); } });

  ctx.hook({
    world, renderer, cam, ocean, book, bookView, critters,
    state: () => ({ paused, follow, home: home ? (({ phase, t }) => ({ phase, t }))(homeAt(home.elapsed, home.startHour, calm())) : null, visits, ...world.tally(), selected: world.selected ? world.selected.id : null, current: world.currentK, sound: Sound.on, sand: +world.glass.s.toFixed(3), hour: +world.day.hour.toFixed(2), clock: world.day.run, night: +daylight(world.day.hour).night.toFixed(2), radio: world.radio, station: world.station ? STATIONS[world.station - 1].name : null, energy: world.water.energy, fps: Math.round(fps), size: renderer.size, quality: renderer.post.quality,
      camera: { az: cam.az, el: cam.el, dist: cam.dist, fit: view.fitDist, target: cam.target.slice() } }),
    /** Where the clickable props are drawn (block-local points for toPx), from the layout. */
    spots: () => ({ radio: [P.RADIO[0], P.TER + 0.04 * P.SIZE.radio, P.RADIO[1]], hourglass: [P.HOURGLASS[0], P.TER + 0.3 * P.SIZE.glass, P.HOURGLASS[1]], seats: P.SEATS.map((q) => ({ chair: [q.at[0], q.y + 0.06 * P.SIZE.chair, q.at[1]], eye: q.eye, side: [q.side[0], q.y, q.side[1]] })) }),
    step(n = 1) { world.step(n); },
    render(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) draw(dt); },
    reset: () => { if (home) finishHome(); newVisit(); }, goHome,
    pause: (p) => { paused = !!p; },
    add: (n = 1) => world.addDucks(n), addFlyer: () => !!world.addFlyer(), remove: () => world.removeDuck(), colour: (i) => world.setColour(i), hat: (i) => world.setHat(i), mix: () => world.mixUp(), current: (k) => world.setCurrent(k), follow: (v) => setFollow(!!v),
    /** The finishing pass's quality: 'high' (occlusion, grain, the long bloom) or 'low'. */
    quality: (q) => renderer.post.setQuality(q),
    /** The picture's pixels: k times what they would be and staying so (0: by how fast the pictures come, sharpness.js); how many there are. */
    sharp: (k) => { if (k !== undefined) { sharp.pin(k); view.sharpen(); } return renderer.size; },
    /** Override the hour's look (post.js LOOK fields), e.g. { bloom: 0, ao: 0 } to compare; {} gives it back. */
    look: (o = {}) => { lookOver = o; },
    /** What the last frame lit the scene with, read from the uniforms the renderer used: how night the sky is (0 to 1) and the exposure. */
    /** The items in the pool, summoned from the book: [{ id, kind, at: [x, z], state: 'floating' | 'taken' }], in the order they came (copies). */
    summoned: () => world.summons.list,
    light: () => ({ night: +U[UO.PAL + 4 * PAL.SKY + 3].toFixed(3), exposure: +U[UO.SIGMA + 3].toFixed(3) }),
    hour: (h) => world.setHour(h), clock: (run) => world.setDayRun(!!run), names: (v) => { showTags = !!v; }, sound: (v) => audio.set(!!v), createSound, heard: HEARD, recordings: RECORDINGS, resetView: reset,
    /** Leaning in to the lid (a press on the cooler does it): { on, there } and set(boolean). */
    lean,
    /** The seat (seating.js: its state, sit(i), stand(reason)); sit(i) as a click on chair i. */
    seating, sit: seating.sit,
    /** The pool house (house-view.js): its phase, enter(), visit(station), back(), things(): what can be pressed now. */
    house: houseView,
    select: (i) => { world.selected = world.ducks[i] || null; },
    /** Tap duck i (as a quick press on it does); fx(): how many sprites are flying. */
    tap: (i) => world.hand.tap(world.ducks[i].body), fx: () => fx.count, cue: (kind) => fx.cue(kind),
    tags: () => [...tagLayer.children].filter((el) => !el.hidden).map((el) => el.textContent),
    toPx: view.toPx, title,
    pick: (x, y) => { const r = view.rayAt(x, y), h = world.pick(r.o, r.d, seating.seat); return h && h.kind; },
  });
}
