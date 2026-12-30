// The seat's own controls: real buttons and sliders, unseen, laid over the things on the cooler's lid (lid.js), so the
// things are what one presses and a keyboard, a screen reader and a finger can use them too. Standing: a "Sit in the ..."
// button for each chair, unseen until it has focus. Seated, looking out: a press on the cooler (or Tab to one of its
// things) leans the player in to the lid; the bottom edge of the view stands them up. Leaned in: the bell sends the boat,
// the clock's hands and the radio's knob turn, the book opens, the key goes home; a press beside them, or Escape, leans
// back. Leaned in, each thing's word stands by it (ink.js); looking out, nothing is written until it is pointed at. What the boat did is
// said in one line for a few seconds; all of it stays readable in the live regions.
// It shows what seating.js says and changes the seat only through it; the camera is the page's.
import { HOUR_STEP, HOUR_MAX, clockText } from './seat-choices.js';
import { LID_SPOTS, lidFrame } from './lid.js';
import { A } from '@lid/diorama/parts.js';
import { createInk } from './ink.js';
const SR = 'position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap;';
const CSS = `
.pool .seat-ui .seat-sit:not(:focus) { ${SR} position: fixed; }
.pool :is(.seat-sit, .house-go:not(.there), .prop-keys button):focus { position: fixed; left: 50%; bottom: 40px; transform: translateX(-50%); padding: 10px 14px; border: 0; background: none; pointer-events: auto; font: 600 21px ui-rounded, 'Nunito', system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px rgb(0 20 30 / .75), 0 0 14px rgb(0 20 30 / .55); outline: none; text-decoration: underline 2px; text-underline-offset: 7px; }
.pool .seat-ui .seat-ink { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pool .seat-ui .seat-ink[hidden] { display: none; }
.pool .seat-ui dialog { position: fixed; inset: 0; margin: 0; padding: 0; border: 0; width: 100%; height: 100%; max-width: none; max-height: none; background: none; overflow: hidden; outline: none; pointer-events: none; font: 16px system-ui, sans-serif; }
.pool .seat-ui dialog[data-lean] { pointer-events: auto; }
.pool .seat-ui .sr { ${SR} }
.pool .seat-ui .on { position: fixed; left: 0; top: 0; margin: 0; padding: 0; border: 0; background: none; font-size: 0; color: transparent; opacity: 0; outline: none; touch-action: none; pointer-events: none; }
.pool .seat-ui dialog[data-lean] button.on, .pool .seat-ui dialog[data-lean] .grip { pointer-events: auto; cursor: pointer; }
.pool .seat-ui dialog[data-lean] .grip { cursor: grab; z-index: 1; }   /* the clock and the radio stand up: their feet win over the box of the book that lies before them */
.pool .seat-ui dialog[data-lean] .grip:active { cursor: grabbing; }
.pool .seat-ui dialog:not([data-lean]) .seat-look, .pool .seat-ui dialog:not([data-lean]) .seat-up { pointer-events: auto; cursor: pointer; }
.pool .seat-ui .seat-up { left: 50%; top: auto; bottom: 0; width: min(46vw, 420px); height: 64px; transform: translateX(-50%); }
.pool .seat-ui .seat-duck { left: 50%; top: 10vh; width: 240px; height: 44px; transform: translateX(-50%); }
`;
const WRITE = 0.38, FADE = 0.14, SHOWN = 6, SAID = 4.5, PRESS = 0.34, HINT = 20, STILL = 4, CALLS = 2, BECKON = 3.2;   // seconds: a word written, gone; how long they all stay after a touch; a line stays; a press's arcs; before the cooler's word shows itself once; standing with nothing touched before a chair's does, and how often it may
const TURN_HOURS = 12;   // what one turn of the hands is
const reads = (fn) => { try { return fn(); } catch { return false; } };

/** root: the pool's layer; fallback: where focus goes on standing when no button of ours opened the seat; boat: what
 * the boat's control needs of the page, { state() -> { adrift, out, brought: [title], opened (that find opened a
 * shelf), away (it came home while the player was gone), waiting (the visit's item has yet to come), found, total,
 * complete }, send() -> boolean } (index.js);
 * choices: the duck and the hour, { ducks() -> { options, value, notice } (seat-choices.js createDuckChoice().view of
 * the world's ducks and its selection),
 * chooseDuck(id | null) -> boolean, chooseHour(hours) -> hour | null, hour() -> the world clock }; bookView: the book
 * (book-view.js), opened by Open the book; sound: the page's sound as the player wants it, {
 * level() -> 0 to 10 (0: off), set(level) } (index.js; M turns it off and on too); lean: { on -> leaning in to the lid,
 * there -> how far (0 to 1), set(boolean) }; lid: what the page shows with the things ({ site }, lid.js); strike(): the
 * bell is struck; point(id | null): what is pointed at; calm(): words appear whole; large(): the words are larger.
 * cue(type): something is heard (sound.js HEARD);
 * chairs: standing, a chair says "Sit" where it is pointed at, and all in sight by themselves to a player who has never sat
 * and touches nothing, { free() -> the camera is the player's, known() -> the player knows the chairs, over() -> the one pointed at
 * or null, at(i) -> where its word goes, CSS pixels, or null when it is not in sight } (index.js).
 * Call frame() every frame after the camera and the seat are settled, in the frame that drew the scene. */
export function createSeatMenu({ root, seats, seating, toPx, fallback, boat, choices, bookView, goHome, sound, signal, lean = { on: false, there: 0, set() {} }, lid = null, strike = () => {}, point = () => {}, cue = () => {}, chairs = null, calm = () => false, large }) {
  const on = (el, ev, fn) => el.addEventListener(ev, fn, { signal });
  const ui = document.createElement('div');
  ui.className = 'seat-ui';
  ui.innerHTML = `<style>${CSS}</style><canvas class="seat-ink" aria-hidden="true" hidden></canvas><dialog tabindex="-1" aria-labelledby="seat-name"><h2 id="seat-name" class="sr"></h2>
<p class="seat-boat sr" role="status" aria-live="polite"></p><p class="seat-clock sr"></p><p class="seat-hour-note sr" role="status" aria-live="polite"></p>
<p class="seat-note sr" role="status" aria-live="polite"></p><div class="seat-look on"></div>
<label class="sr" for="seat-duck">Duck to watch</label><select id="seat-duck" class="seat-duck on"><option value="">No duck</option></select>
<label class="sr" for="seat-sound">Sound</label><input type="range" id="seat-sound" class="seat-sound on" min="0" max="10" step="1"><div class="grip grip-sound on"></div>
<label class="sr" for="seat-hour">Hour</label><input type="range" id="seat-hour" class="seat-hour on" min="0"><div class="grip grip-hour on"></div>
<button type="button" class="seat-home on">Go home</button>
<button type="button" class="seat-send on" aria-disabled="true">Send the boat</button>
<button type="button" class="seat-book on">Open the book</button>
<button type="button" class="seat-up on">Stand up</button></dialog>`;
  const panel = ui.querySelector('dialog'), name = ui.querySelector('h2'), up = ui.querySelector('.seat-up');
  const send = ui.querySelector('.seat-send'), report = ui.querySelector('.seat-boat'), openBook = ui.querySelector('.seat-book');
  const soundBox = ui.querySelector('.seat-sound'), duck = ui.querySelector('.seat-duck'), hour = ui.querySelector('.seat-hour'), clock = ui.querySelector('.seat-clock'), note = ui.querySelector('.seat-note'), hourNote = ui.querySelector('.seat-hour-note');
  const homeKey = ui.querySelector('.seat-home'), lookAt = ui.querySelector('.seat-look'), ink = createInk(ui.querySelector('.seat-ink'), large);
  let said = '', can = false, refused = false, was = '';
  let options = '', watching, watchedAs, told = '', clockSaid = '', spoke = '', hourTold = '', hourSpoke = '', shownHour = '', dragging = false;   // what the controls show now (written only when it changes)
  let shown = null, opener = null, via = null;
  seats.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'seat-sit'; b.textContent = `Sit in the ${s.label.toLowerCase()}`;
    on(b, 'click', () => { via = b; seating.sit(i); via = null; });
    panel.before(b);
  });
  seating.on((e) => { if (e.type === 'sit') opener = via; });   // a chair clicked in the scene opens it with no button
  on(up, 'click', () => seating.stand('button'));
  on(homeKey, 'click', () => goHome());
  on(openBook, 'click', () => bookView.open(openBook));
  const loud = (n) => { n = Math.min(10, Math.max(0, Math.round(n))); if (n !== sound.level()) cue('notch'); sound.set(n); };
  on(soundBox, 'input', () => loud(Number(soundBox.value)));
  // the hour: any time of day; the slider follows the running clock, except while a pointer holds it
  hour.max = String(HOUR_MAX); hour.step = String(HOUR_STEP);
  on(hour, 'pointerdown', () => { dragging = true; });
  on(hour, 'lostpointercapture', () => { dragging = false; });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) on(window, ev, () => { dragging = false; });
  on(document, 'visibilitychange', () => { if (document.hidden) dragging = false; });
  on(hour, 'input', () => {
    const at = choices.chooseHour(Number(hour.value));
    if (at !== null) { cue('notch'); shownHour = hour.value; hour.setAttribute('aria-valuetext', clockText(at)); }
  });
  const hourSet = () => { hourTold = `The hour is now ${clockText(Number(hour.value))}.`; };   // said once a choice is let go
  on(hour, 'change', hourSet);
  /** The clock's hands turned to h, any part of an hour (the slider keeps the quarter it is in). */
  function handsTo(h) {
    const at = choices.chooseHour(h), was = shownHour; if (at === null) return;
    shownHour = hour.value = String(Math.min(HOUR_MAX, Math.floor(at / HOUR_STEP + 1e-6) * HOUR_STEP)); hour.setAttribute('aria-valuetext', clockText(at)); if (shownHour !== was) cue('notch');
  }

  // ----- the things on the lid: each control's place, its word, and what has been drawn of it -----
  const spots = [
    { id: 'sound', el: soundBox, thing: 'radio', word: () => 'Radio', side: -1 },
    { id: 'hour', el: hour, thing: 'clock', word: () => clockText(choices.hour()), side: -1 },
    { id: 'home', el: homeKey, thing: 'key', word: () => 'Go home', side: 1 },
    { id: 'boat', el: send, thing: 'bell', word: () => (boat.state().out ? 'Out at sea' : 'Send boat'), side: 1 },
    { id: 'book', el: openBook, thing: 'book', word: () => 'Open book', side: 1 },
    { id: 'look', el: lookAt, up: true, word: () => under?.word() ?? 'Look', side: -1 },
    { id: 'up', el: up, up: true, word: () => 'Stand' },
    { id: 'duck', el: duck, up: true, word: () => duck.selectedOptions[0]?.textContent ?? '' },
  ];
  for (const s of spots) Object.assign(s, { p: 0, key: false, rect: null, grip: ui.querySelector(`.grip-${s.id}`) ?? null });
  const spot = Object.fromEntries(spots.map((s) => [s.id, s]));
  let over = null, held = null, allFor = 0, pressed = null, line = { text: '', left: 0, p: 0 }, satFor = 0, leaned = false, hinted = 0, then = 0, beckons = false, beckon = 0;
  const say = (text) => { if (text) line = { text, left: SAID, p: 0 }; };
  const lit = (s) => over === s || s.key || held?.s === s;
  const seen = (e) => e.pointerType !== 'touch';   // a finger points at nothing before it presses
  for (const s of spots) {
    for (const el of [s.el, s.grip]) if (el) {
      on(el, 'pointerenter', (e) => { if (seen(e)) over = s; });
      on(el, 'pointerleave', () => { if (over === s) over = null; });
    }
    // Tab to one of the lid's things leans in to it; Tab to one of the view's own leans back out
    on(s.el, 'focus', () => { const byKey = reads(() => s.el.matches(':focus-visible')); s.key = byKey; if (byKey || !s.up) lean.set(!s.up); });
    on(s.el, 'blur', () => { s.key = false; });
    if (!s.up) on(s.el, 'click', () => { pressed = { s, t: 0 }; });
  }
  // sitting back, a mouse on the bell or the book is on that, not only on the cooler: pressed, it does its thing at once
  let under = null;
  const atLid = (e) => (seen(e) && e.detail !== undefined ? [spot.boat, spot.book].find(({ rect: r }) => r && e.clientX > r[0] - 5 && e.clientX < r[2] + 5 && e.clientY > r[1] - 5 && e.clientY < r[3] + 5) ?? null : null);
  on(lookAt, 'pointermove', (e) => { under = atLid(e); }); on(lookAt, 'pointerleave', () => { under = null; });
  on(lookAt, 'click', (e) => { const s = e.detail ? atLid(e) : null; if (s) s.el.click(); else lean.set(true); });
  // a press beside the things leans back
  on(panel, 'pointerdown', (e) => {
    if (!seen(e)) allFor = SHOWN;
    const s = spots.find((q) => q.grip && q.grip === e.target);
    if (!s || !s.face) return;
    held = { s, a: turnAt(s, e), v: s.id === 'hour' ? choices.hour() : sound.level(), moved: 0, x: e.clientX, y: e.clientY }; dragging = s.id === 'hour';
    s.grip.setPointerCapture(e.pointerId); s.el.focus({ preventScroll: true });
  });
  // (a word is as good to press as the thing it stands by)
  const worded = (e) => (e.target === panel && lean.on && spots.find((s) => s.thing && s.slip && e.clientX > s.slip[0] && e.clientX < s.slip[2] && e.clientY > s.slip[1] && e.clientY < s.slip[3])) || null;
  let onWord = null, lastMove = 0;
  on(panel, 'pointermove', (e) => { const s = seen(e) ? worded(e) : null; if (s !== onWord) { if (over === onWord) over = s; onWord = s; panel.style.cursor = s ? 'pointer' : ''; } });
  on(panel, 'click', (e) => { const s = worded(e); if (s) { if (s.grip) s.el.focus(); else s.el.click(); } else if (e.target === panel && lean.on) lean.set(false); });
  // sitting back, a mouse that has lain still and moves again brings the words up for a moment
  on(window, 'pointermove', (e) => { const now = performance.now(); if (seen(e) && shown !== null && !lean.on && now - lastMove > 2500 && lastMove) allFor = Math.max(allFor, SHOWN / 2); lastMove = now; });
  /** How far round its middle a turning thing is held: the pointer in the plane of its face (its middle, right and top on the screen). */
  function turnAt(s, e) {
    const [c, x, y] = s.face, a = [x[0] - c[0], x[1] - c[1]], b = [y[0] - c[0], y[1] - c[1]], d = a[0] * b[1] - a[1] * b[0], X = e.clientX - c[0], Y = e.clientY - c[1];
    return Math.atan2((X * b[1] - Y * b[0]) / d, (a[0] * Y - a[1] * X) / d);
  }
  for (const s of spots) if (s.grip) {
    on(s.grip, 'pointermove', (e) => {
      if (held?.s !== s) return;
      if (s.id === 'sound') {   // the knob is pulled, not wound: right or up is louder, the radio's own width from silent to full
        held.v = Math.min(10, Math.max(0, held.v + (e.clientX - held.x - e.clientY + held.y) / Math.max(s.grip.clientWidth, 110) * 10));
        held.x = e.clientX; held.y = e.clientY; loud(held.v); return;
      }
      const a = turnAt(s, e), d = ((a - held.a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      held.a = a; held.moved += Math.abs(d); held.v += d / (2 * Math.PI) * TURN_HOURS;
      handsTo(held.v);
    });
    const end = () => { if (held?.s !== s) return; if (s.id === 'hour' && held.moved > 0) { handsTo(Math.round(held.v / HOUR_STEP) * HOUR_STEP); hourSet(); } held = null; dragging = false; };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(s.grip, ev, end);
    s.grip.addEventListener('wheel', (e) => {
      e.preventDefault(); const by = -Math.sign(e.deltaY); if (!by) return;
      if (s.id === 'hour') { handsTo((Math.round(choices.hour() / HOUR_STEP) + by) * HOUR_STEP); hourSet(); } else loud(sound.level() + by);
    }, { signal, passive: false });
  }
  // the page keeps the world's selection and this list in step every frame (a duck tapped in the scene is a choice too);
  // a change here goes to the world, and the next frame shows what the world holds
  on(duck, 'change', () => {
    const id = duck.value === '' ? null : Number(duck.value), label = duck.selectedOptions[0]?.textContent;
    if (!choices.chooseDuck(id)) { told = 'That duck has left.'; return; }
    watching = id; watchedAs = id === null ? null : label;
    told = id === null ? 'Not watching a duck.' : `Watching ${label}.`;
  });
  /** The list as the world's ducks are, keeping the option of each duck still there (a list the player has open keeps
   * its items): only a duck that came or went, or a label that changed, touches the list. */
  function keepOptions(list) {
    const have = new Map([...duck.options].slice(1).map((o) => [o.value, o]));
    const want = list.map((o) => { const el = have.get(String(o.id)) || new Option(o.label, String(o.id)); if (el.textContent !== o.label) el.textContent = o.label; return el; });
    for (const [v, el] of have) if (!list.some((o) => String(o.id) === v)) el.remove();
    want.forEach((el, i) => { if (duck.options[i + 1] !== el) duck.insertBefore(el, duck.options[i + 1] || null); });
  }
  // aria-disabled, not disabled: a button that vanishes from the tab order while it has focus (the boat sets out as it
  // is pressed) would throw the keyboard back to the page
  // a send the boat refuses (no water route to something adrift) says so, until the state changes
  on(send, 'click', () => {
    strike(); cue('bell');
    if (!can) { say(said.split(' Pages found')[0]); return; }   // nothing to fetch, or it is out already: the bell says which
    if (boat.send()) can = false; else { said = 'The boat cannot get there just now.'; report.textContent = said; say(said); refused = true; }
  });
  // The world's shortcuts (navigation.js WASD and R, index.js M) listen on window: a key pressed on seated controls stays
  // here, but for M (the sound) off the list of ducks, where it picks a name. Escape goes on, to lean back and then to
  // stand wherever focus is. Only keydown: a key held from the scene must still be let go.
  on(panel, 'keydown', (e) => {
    if (e.target === panel && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); lean.set(true); }
    if (e.key !== 'Escape' && (e.code !== 'KeyM' || e.target === duck)) e.stopPropagation();
  });
  on(window, 'keydown', (e) => {   // the book keeps its own keys (book-view.js)
    if (e.key !== 'Escape') return;
    if (lean.on) { lean.set(false); if (panel.contains(document.activeElement)) panel.focus(); e.preventDefault(); } else if (seating.stand('escape')) e.preventDefault();
  });
  root.append(ui);
  signal.addEventListener('abort', () => ui.remove());

  function open(i) {
    name.textContent = seats[i].label;
    panel.show();
    panel.focus();
  }
  function close() {
    if (bookView.isOpen) bookView.close();   // its focus comes back here first, then goes on below
    const had = panel.contains(document.activeElement);
    panel.close();
    dragging = false; held = null; over = null; allFor = 0; line = { text: '', left: 0, p: 0 }; satFor = 0; pressed = null; for (const q of spots) { q.p = 0; q.key = false; }
    ink?.show([]); point(null); refused = false; hourTold = ''; hourSpoke = ''; hourNote.textContent = '';
    watching = undefined; watchedAs = undefined; told = ''; spoke = ''; note.textContent = '';
    if (had) (opener || fallback).focus();   // never left on a hidden panel
  }
  let still = 0, calls = CALLS, call = { list: [], left: 0, p: 0 };
  for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, () => { still = 0; }, { signal, capture: true, passive: true });
  seating.on((e) => { if (e.type === 'sit') calls = 0; });
  /** Standing: the chairs' word. */
  function invite(dt) {
    if (!ink || !chairs) return;
    const free = chairs.free() && seating.phase === 'standing', over = free ? chairs.over() : null;
    still = free ? still + dt : 0;
    if (still > STILL && calls > 0) {
      still = 0;
      const list = chairs.known() ? [] : chairs.near().filter((k) => chairs.at(k));   // those in sight
      if (list.length) { calls--; call = { list, left: SHOWN, p: 0 }; }
    }
    call.left = free ? Math.max(0, call.left - dt) : 0;
    if (over !== null && !call.list.includes(over)) call = { list: [over], left: 0, p: 0 };
    const want = over !== null || call.left > 0, at = call.list.map((i) => chairs.at(i)).filter(Boolean);
    call.p = !at.length ? 0 : calm() ? +want : Math.min(1, Math.max(0, call.p + (want ? dt / WRITE : -dt / FADE)));
    if (call.p <= 0) { if (call.list.length) { ink.show([]); if (!want) call.list = []; } return; }
    const size = ink.size();
    ink.show(at.map(([x, y]) => ({ text: 'Sit', x, y: Math.max(size, y - size * 0.62), p: call.p, size })));
  }
  return {
    frame() {
      const at = performance.now(), dt = Math.min(0.1, (at - then) / 1000); then = at;
      // from the seat's state rather than its events: a seat the page stands up in the arrival's own frame (index.js)
      // never shows the panel or takes focus
      const want = seating.phase === 'seated' ? seating.seat : null;
      if (want !== shown) { if (shown !== null) close(); shown = want; if (want !== null) open(want); }
      if (shown === null) { invite(dt); return; }
      const b = boat.state(), text = `${b.out ? 'The boat is out.' : b.adrift ? `Something is adrift.${b.inSight && seats[shown].id === 'pool' ? ' The sea chair looks out on it.' : ''}` : b.brought.length ? `${b.away ? 'While you were away, the boat brought home' : 'The boat brought home'}: ${b.brought.join(', ')}.${b.opened ? ' The first shelf is full. A second shelf is open.' : ''}` : b.found === 0 && b.waiting ? 'Nothing is adrift yet. Keep watching the sea.' : 'Nothing is adrift.'} Pages found: ${b.found} of ${b.total}.${b.complete ? ' Every page is found.' : ''}`;
      if (b.adrift > 0 && !b.out && !can && !b.found && !leaned) hinted = SHOWN;   // the first time ever: the cooler says where to look
      can = !b.out && b.adrift > 0; beckons = can && !b.found;
      if (!refused || text !== was) {   // a refusal stays on screen while nothing has changed
        refused = false; was = text;
        if (text !== said) { if (!/^Nothing is adrift/.test(text)) say(text.split(' Pages found')[0]); said = text; report.textContent = text; }   // the news, not the count
      }
      const off = String(!can);
      if (send.getAttribute('aria-disabled') !== off) send.setAttribute('aria-disabled', off);
      const loudness = String(sound.level());   // M turns it too
      if (soundBox.value !== loudness) { soundBox.value = loudness; soundBox.setAttribute('aria-valuetext', loudness === '0' ? 'Off' : loudness); }
      const c = choices.ducks(), list = c.options.map((o) => `${o.id}\t${o.label}`).join('\n');
      if (list !== options) { options = list; keepOptions(c.options); }
      const value = c.value === null ? '' : String(c.value);
      if (duck.value !== value) duck.value = value;
      const label = c.value === null ? null : c.options.find((o) => o.id === c.value)?.label;
      if (c.value !== watching || label !== watchedAs) {   // a duck tapped in the scene, the one watched left, or its label changed
        watching = c.value; watchedAs = label;
        told = c.value === null ? '' : `Watching ${label}.`;
      }
      const now = choices.hour(), time = `The clock says ${clockText(now)}.`, line = c.notice ?? told;
      const step = String(Math.min(HOUR_MAX, Math.floor(now / HOUR_STEP) * HOUR_STEP));
      if (!dragging && step !== shownHour) { shownHour = step; hour.value = step; hourTold = ''; hour.setAttribute('aria-valuetext', clockText(Number(step))); }
      if (time !== clockSaid) { clockSaid = time; clock.textContent = time; }
      if (line !== spoke) { spoke = line; note.textContent = line; }
      if (hourTold !== hourSpoke) { hourSpoke = hourTold; hourNote.textContent = hourTold; }
      place(); write(dt);
    },
  };

  /** Lay each control over its thing as it is drawn now (at least 44 px across). */
  function place() {
    const leans = lean.on;
    if (leans !== ('lean' in (panel.dataset ?? {}))) { if (leans) panel.dataset.lean = ''; else delete panel.dataset?.lean; over = null; if (leans) leaned = true; }
    if (!lid || lid.site === null) return;
    const M = lidFrame(lid.site), px = (q) => toPx(A.apply(M, q));
    let all = [Infinity, Infinity, -Infinity, -Infinity];
    for (const s of spots) if (s.thing) {
      const box = LID_SPOTS[s.thing].box.map(px);
      if (box.some((q) => !q)) { s.rect = null; continue; }
      const x = box.map((q) => q[0]), y = box.map((q) => q[1]), r = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
      all = [Math.min(all[0], r[0]), Math.min(all[1], r[1]), Math.max(all[2], r[2]), Math.max(all[3], r[3])];
      lay(s, r);
      if (LID_SPOTS[s.thing].face) { const f = LID_SPOTS[s.thing].face.map(px); s.face = f.every(Boolean) ? f : null; }
    }
    if (all[0] < innerWidth && all[2] > 0 && all[1] < innerHeight) lay(spot.look, all); else { lay(spot.look, [-99, -99, -99, -99]); spot.look.rect = null; }
    const W = innerWidth, H = innerHeight;
    spot.up.rect = [W / 2 - 60, H - 52, W / 2 + 60, H - 12]; spot.duck.rect = [W / 2 - 110, H * 0.1, W / 2 + 110, H * 0.1 + 44];
  }
  function lay(s, r) {
    const w = Math.max(44, r[2] - r[0]), h = Math.max(44, r[3] - r[1]), x = (r[0] + r[2] - w) / 2, y = (r[1] + r[3] - h) / 2;
    s.rect = r;
    const at = [x, y, w, h];
    if (s.laid?.every((v, i) => Math.abs(v - at[i]) < 1)) return;   // a gaze still coming to rest does not move the buttons to and fro over a pixel's edge
    s.laid = at;
    for (const el of [s.el, s.grip]) if (el) Object.assign(el.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px`, width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
  }
  /** Where the lid's words over (side -1) or under (1) the things stand: all on one line, each by its thing, none on another; smaller together where the window has no room for them. */
  function wordRow(side, size) {
    const list = spots.filter((s) => s.thing && s.side === side && s.rect), W = innerWidth; if (!list.length) return new Map();
    const wide = list.map((s) => ink.width(s.word(), size)), k = Math.min(1, (W - 40) / (wide.reduce((a, b) => a + b, 0) + size * 0.8 * (list.length - 1))), z = size * k, w = wide.map((v) => v * k);
    const order = list.map((s, i) => i).sort((a, b) => list[a].rect[0] + list[a].rect[2] - list[b].rect[0] - list[b].rect[2]), at = list.map((s) => (s.rect[0] + s.rect[2]) / 2), apart = (a, b) => (w[a] + w[b]) / 2 + z * 0.8;
    const right = [...at], left = [...at];   // pushed apart to the right, and to the left: halfway between the two they are apart as well
    order.forEach((i, n) => { right[i] = Math.max(at[i], 20 + w[i] / 2, n ? right[order[n - 1]] + apart(i, order[n - 1]) : 0); });
    [...order].reverse().forEach((i, n, o) => { left[i] = Math.min(at[i], W - 20 - w[i] / 2, n ? left[o[n - 1]] - apart(i, o[n - 1]) : W); });
    const over = Math.max(0, ...order.map((i) => (right[i] + left[i]) / 2 + w[i] / 2 - (W - 20))), under = Math.max(0, ...order.map((i) => 20 + w[i] / 2 - (right[i] + left[i]) / 2));
    const y = side < 0 ? Math.min(...list.map((s) => s.rect[1])) - size * 0.62 : Math.max(...list.map((s) => s.rect[3])) + size * 0.72;
    return new Map(list.map((s, i) => [s, { x: (right[i] + left[i]) / 2 - over + under, y: Math.min(innerHeight - size, Math.max(size, y)), w: w[i], size: z }]));
  }
  /** The words, the keyboard's ring, a press's arcs and the line of what the boat did. */
  function write(dt) {
    satFor += dt; allFor = Math.max(0, allFor - dt); line.left = Math.max(0, line.left - dt);
    if (!leaned && !hinted && satFor > HINT) hinted = SHOWN;   // the cooler's word shows itself, once
    if (hinted > 0) hinted = Math.max(leaned ? 0 : 1e-6, hinted - dt);
    const there = lean.there, still = lean.on ? there >= 1 : there <= 0;
    point(lean.on && over ? over.id : null);
    if (!ink) return;
    const size = ink.size(), W = innerWidth, H = innerHeight, marks = [], rows = { '-1': wordRow(-1, size), 1: wordRow(1, size) };
    for (const s of spots) {
      s.slip = null; const want = still && s.rect && !!s.up === !lean.on && (lit(s) || lean.on || (s.id === 'look' && (hinted > 0.01 || allFor > 0)) || (s.id === 'up' && allFor > 0));
      s.p = calm() ? +want : Math.min(1, Math.max(0, s.p + (want ? dt / WRITE : -dt / FADE)));
      if (s.p <= 0 || !s.rect || !still) { s.p = still ? s.p : 0; continue; }
      const text = s.word(), [x0, y0, x1, y1] = s.rect, on = s.thing && rows[s.side].get(s), w = on ? on.w : ink.width(text, size);
      const edge = 20 + w / 2, x = on ? on.x : Math.min(W - edge, Math.max(edge, (x0 + x1) / 2)), y = on ? on.y : Math.min(H - size, Math.max(size, s.side === -1 ? y0 - size * 0.62 : (y0 + y1) / 2));
      marks.push({ text, x, y, w, p: s.p, size: on ? on.size : size }); s.slip = [x - w / 2 - 10, y - 22, x + w / 2 + 10, y + 22];
      if (s.key) marks.push({ ring: s.side ? [x0 - 8, y0 - 8, x1 + 8, y1 + 8] : [x - w / 2 - 16, y - size * 0.8, x + w / 2 + 16, y + size * 0.8], p: s.p });
    }
    if (pressed) {
      pressed.t += dt; const r = pressed.s.rect;
      if (pressed.t > PRESS || !r || calm()) pressed = null;
      else marks.push({ press: [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], r: Math.max(26, (r[2] - r[0]) * 0.5), n: Math.min(3, 1 + Math.floor(pressed.t / 0.085)) });
    }
    // something adrift and no page found yet: the bell stirs by itself now and then, until it has been rung once
    beckon = beckons && still && !pressed && !calm() ? (beckon + dt) % BECKON : 0;
    if (beckon > 0 && beckon < 0.7 && spot.boat.rect) {
      const r = spot.boat.rect, t = beckon % 0.35; if (t < dt) strike();
      if (r[0] < W && r[1] < H) marks.push({ press: [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], r: Math.max(16, (r[2] - r[0]) * 0.55), n: Math.min(3, 1 + Math.floor(t / 0.085)) });
    }
    line.p = calm() ? +(line.left > 0) : Math.min(1, Math.max(0, line.p + (line.left > 0 ? dt / (WRITE * 2) : -dt / FADE)));
    if (line.p > 0) {
      const small = size * 0.86, lines = line.text.split(' ').reduce((o, q) => { const t = o.length ? `${o[o.length - 1]} ${q}` : null; if (t && ink.width(t, small) <= W * 0.86) o[o.length - 1] = t; else o.push(q); return o; }, []);
      const half = Math.max(...lines.map((t) => ink.width(t, small))) / 2 + small, on = spot.look.rect;   // under the view, or over it where the cooler stands there
      const y = on && on[0] < W / 2 + half && on[2] > W / 2 - half && on[3] > H * 0.4 ? H * 0.2 : H - 92 - (lines.length - 1) * small * 1.4;
      lines.forEach((text, i) => marks.push({ text, x: W / 2, y: y + i * small * 1.4, p: line.p, size: small }));
    }
    ink.show(marks);
  }
}
