// The open logbook as it is seen: a cloth-bound book over the softened scene, with three tabs (the finds, the places, the
// settings) and what its pages hold drawn by the page's pen (ink.js) and in our own watercolours (public/book, painted
// from the models by tools/book). Everything pressed is a real control laid over its drawing, and what a screen reader
// reads is book-view.js's. It draws when something changed, not every frame.
import { word, ring, rule, width, wrap } from './ink.js';
import { letter } from './lettering.js';

const PW = 640, PH = 794;   // a page's drawing units
const low = (T) => 752 - 22 * T;   // the last line of a find's page: its underline keeps clear of the paper's edge at any size
const BOOK = 2000 / 1360, SIDES = { l: [0.1084, 0.1304, 0.3916, 0.7223], r: [0.5, 0.1304, 0.4, 0.7223] };   // the book's picture (open.webp) and its two pages in it: x, y, width, height
const INK = '#2f3038', SOFT = '#4c4c55', PALE = '#6a645a', PENCIL = '#4a4b55', TEAL = '#1c6a70', RED = '#a03a28', RIPPLE = '#8f8c86';
const TURN = 760, DRAWN = 1200, STAMPED = 260;   // ms: a page turned, a find drawn, the stamp down
export const TABS = Object.freeze(['Finds', 'Places', 'Settings']);
const SIDE = [['All finds >', '< This find'], ['More places >', '< The Pool'], ['Controls >', '< Settings']];   // where one page is seen at a time: what the button under it turns to, from the left page and from the right
const OPTIONS = [['move', 'Movement', ['Full', 'Gentle']], ['words', 'Text size', ['Small', 'Large']], ['picture', 'Quality', ['Fast', 'Fine']]];
const HANDS = {
  mouse: ['Mouse and keys', [['Look around', 'Drag'], ['Walk', 'W A S D'], ['Come closer', 'Wheel'], ['Pick up', 'Press and drag'], ['Sit', 'Press a chair'], ['Lean in', 'Press the cooler'], ['Back', 'Esc'], ['Mute', 'M']]],
  touch: ['Fingers', [['Look around', 'One finger'], ['Walk', 'Two fingers'], ['Come closer', 'Pinch'], ['Pick up', 'Press and drag'], ['Sit', 'Tap a chair'], ['Lean in', 'Tap the cooler'], ['Back', 'Tap beside it']]],
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);

export const CSS = `
.pool .book-ui dialog { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; overscroll-behavior: contain; pointer-events: auto; font: 20px/1.4 system-ui, sans-serif; color: #fffdf4; transition: opacity .26s, transform .26s ease-in, display .26s allow-discrete, overlay .26s allow-discrete; opacity: 0; transform: translate(3%, 9%) scale(.42) rotate(8deg); }
.pool .book-ui dialog[open] { opacity: 1; transform: none; transition: opacity .2s, transform .42s cubic-bezier(.2, .8, .3, 1), display .42s allow-discrete, overlay .42s allow-discrete; }
@starting-style { .pool .book-ui dialog[open] { opacity: 0; transform: translate(3%, 9%) scale(.42) rotate(8deg); } }
.pool .book-ui dialog::backdrop { background: rgb(8 22 26 / .34); backdrop-filter: blur(7px) saturate(.9); }
.pool .book-ui .sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.pool .book-ui button { margin: 0; padding: 0; border: 0; background: none; cursor: pointer; }
.pool .book-ui dialog, .pool .book-ui dialog * { touch-action: none; }   /* a finger drawn over it turns the page: the browser must not take it for a scroll */
.pool .bk { position: absolute; isolation: isolate; pointer-events: none; }
.pool .bk-cover { position: absolute; inset: 0; background: center / 100% 100% no-repeat; }
.pool .bk-cover::after { content: ''; position: absolute; inset: 11.6% 8.4% 11.4%; pointer-events: auto; }
.pool .bk button, .pool .bk a, .pool .bk input { pointer-events: auto; }
.pool .bk-page { position: absolute; }
.pool .bk-page canvas { position: absolute; inset: 0; width: 100%; height: 100%; mix-blend-mode: multiply; pointer-events: none; }
.pool .bk-page > button, .pool .bk-hit { position: absolute; display: block; font-size: 0; color: transparent; border-radius: 14px; }
.pool .bk-page > button:hover:not([aria-disabled="true"]), .pool .bk-hit:hover { background: radial-gradient(closest-side, rgb(240 198 76 / .30), transparent); }
.pool .bk-page > button:active:not([aria-disabled="true"]), .pool .bk-hit:active { background: radial-gradient(closest-side, rgb(240 198 76 / .55), transparent); }
.pool .bk-page > button[aria-disabled="true"], .pool .bk-hit[aria-current="page"] { cursor: default; }
.pool .bk-page > button:focus-visible, .pool .bk-hit:focus-visible { outline: 2px dashed ${PENCIL}; outline-offset: -3px; }
.pool .bk-page input.bk-hit { appearance: none; -webkit-appearance: none; margin: 0; background: none; cursor: grab; touch-action: none; }
.pool .bk-page input.bk-hit::-webkit-slider-thumb { -webkit-appearance: none; width: 44px; height: 64px; opacity: 0; }
.pool .bk-page input.bk-hit::-moz-range-thumb { width: 44px; height: 64px; opacity: 0; }
.pool .book-ui dialog:not([data-tab="0"]) .bk-page > button { display: none; }
.pool .bk-turn { position: absolute; pointer-events: none; }
.pool .bk-tabs { position: absolute; z-index: 1; display: flex; gap: 1.2%; pointer-events: auto; }   /* before the cover, tucked in under the page's edge */
.pool .bk-tabs button { flex: 1; height: calc(100% - 9px); margin-top: 9px; padding: 0 0 4px; display: flex; justify-content: center; align-items: center; border-radius: 7px 7px 0 0; box-shadow: 0 0 6px rgb(0 0 0 / .27), inset 0 -7px 7px -5px rgb(20 12 4 / .55); clip-path: inset(-10px -10px 0); transition: margin .12s, height .12s; }
.pool .bk-tabs button:nth-child(1) { background: #f0c64c; color: ${INK}; } .pool .bk-tabs button:nth-child(2) { background: #2b7d77; } .pool .bk-tabs button:nth-child(3) { background: #b84a37; }
.pool .bk-tabs button[aria-current="true"], .pool .bk-tabs button:hover { height: 100%; margin-top: 0; }
.pool .bk-tabs button:focus-visible, .pool .book-close:focus-visible, .pool .bk-side:focus-visible { outline: 2px dashed #fffdf4; outline-offset: 3px; }
.pool .book-ui .book-close { position: absolute; display: flex; justify-content: center; align-items: center; background: #23454a; box-shadow: 0 0 6px rgb(0 0 0 / .27), inset 0 -7px 7px -5px rgb(0 0 0 / .5); clip-path: inset(-10px -10px 0); border-radius: 7px 7px 0 0; }
.pool .book-ui .book-close.under { clip-path: inset(0 -10px -10px); border-radius: 0 0 9px 9px; box-shadow: 0 2px 8px rgb(0 0 0 / .3), inset 0 7px 7px -5px rgb(0 0 0 / .5); }
.pool .book-ui .bk-side:not([hidden]) { position: absolute; width: 100px; height: 48px; display: flex; justify-content: center; align-items: center; pointer-events: auto; background: #23454a; border-radius: 0 0 9px 9px; clip-path: inset(0 -10px -10px); box-shadow: 0 2px 8px rgb(0 0 0 / .3), inset 0 7px 7px -5px rgb(0 0 0 / .5); }
.pool .bk-go { position: fixed; z-index: 20; background: #f4ecdd center / cover no-repeat; transition: all .52s cubic-bezier(.5, 0, .3, 1); }
@media (prefers-reduced-motion: reduce) { .pool .book-ui dialog, .pool .book-ui dialog[open] { transition: none; } }
.pool .book-ui dialog.calm, .pool .book-ui dialog.calm[open] { transition: none; }
`;
export const HTML = `<div class="bk"><div class="bk-tabs" role="group" aria-label="Tabs">${TABS.map((t) => `<button type="button">${t}</button>`).join('')}</div><div class="bk-cover"></div>
<div class="bk-page bk-l"><canvas aria-hidden="true"></canvas><button type="button" class="book-summon" aria-describedby="book-summon-hint"></button><button type="button" class="book-prev">Previous</button><button type="button" class="book-next">Next</button><div class="bk-hits"></div></div>
<div class="bk-page bk-r"><canvas aria-hidden="true"></canvas><div class="bk-hits"></div></div>
<canvas class="bk-turn" aria-hidden="true" hidden></canvas></div>
<button type="button" class="bk-side" hidden></button><button type="button" class="book-close">Close the book</button>`;

/** To another place: its picture grows out of box (left, top, width, height on the page) to fill the view, then the page goes there. */
export function enter(place, box, host, calm) {
  const href = place.href(), go = () => { location.href = href; };
  if (calm) return go();
  const el = document.createElement('div'), size = (l, t, w, h) => Object.assign(el.style, { left: l, top: t, width: w, height: h });
  el.className = 'bk-go'; el.style.backgroundImage = `url("${new URL(`book/place-${place.id}.webp`, document.baseURI).href}")`;
  size(...box.map((v) => `${v}px`)); host.append(el); el.getBoundingClientRect(); size('0', '0', '100%', '100%');
  setTimeout(go, 540);
  window.addEventListener('pageshow', () => el.remove(), { once: true });   // back from there
}
/** The spread in dialog (book-view.js, with HTML in it). settings: settings.js's store; sound: { level(), set(n) } (index.js);
 * places: [{ id, name, line? (said of the place one is in), href?() }]; today() -> the date as the stamp has it;
 * onSet(key): a setting was changed; choose(i): a find's page asked for; close(). Null where there is no canvas to draw on
 * (a test's stand-in DOM). */
export function createSpread({ dialog, settings, sound, places, today, onSet, choose, close, cue = () => {}, signal }) {
  if (!dialog.querySelector?.('.bk canvas')?.getContext) return null;
  const $ = (s) => dialog.querySelector(s), on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal, ...o });
  const bk = $('.bk'), leaf = $('.bk-turn'), tabs = [...dialog.querySelectorAll('.bk-tabs button')], side = $('.bk-side'), shut = $('.book-close');
  const page = { l: $('.bk-l'), r: $('.bk-r') }, sheet = { l: page.l.querySelector('canvas'), r: page.r.querySelector('canvas') }, layer = { l: page.l.querySelector('.bk-hits'), r: page.r.querySelector('.bk-hits') };
  const summon = $('.book-summon'), prev = $('.book-prev'), next = $('.book-next');
  const calm = () => settings.get('move') === 'Gentle' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tab = 0, half = 0, one = false, unit = 1, dirty = true, drawn = 1, stamp = null, turning = null, now = null, w = 0, h = 0;

  // ----- pictures: fetched the first time the book is opened
  const pics = new Map();
  function pic(name) {
    let p = pics.get(name);
    if (!p) { pics.set(name, p = { im: new Image(), ok: false }); p.im.onload = () => { p.ok = true; dirty = true; }; p.im.src = new URL(`book/${name}.webp`, document.baseURI).href; }
    return p.ok ? p.im : null;
  }
  const fetchAll = () => { pic('open'); for (const p of places) pic(`place-${p.id}`); for (const q of now?.pages ?? []) { pic(`${q.id}-pencil`); if (q.found) pic(q.id); } };
  /** A picture fitted in a box, its paper left out (its white multiplies to nothing). */
  function paint(c, im, [x0, y0, x1, y1], alpha = 1) {
    if (!im || alpha <= 0) return;
    const k = Math.min((x1 - x0) / im.naturalWidth, (y1 - y0) / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k;
    c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = alpha; c.drawImage(im, (x0 + x1 - iw) / 2, (y0 + y1 - ih) / 2, iw, ih); c.restore();
  }

  /** A page not found yet: its thing in pencil, faint, on the big page the sea's rings under it; the colour comes when it is home. */
  function unfound(c, id, box, rings) {
    paint(c, pic(`${id}-pencil`), box, 0.6);
    if (rings) ripples(c, (box[0] + box[2]) / 2, box[1] + (box[3] - box[1]) * 0.80, 150, 1);
  }

  // ----- what the pages hold: each draws itself and names what is pressed on it
  const scale = (most = 1.5) => Math.min(most, clamp(15.5 / (28 * unit), 1, 1.5) * (settings.get('words') === 'Large' ? 1.25 : 1));   // body words are never under 15.5 CSS px
  const ripples = (c, x, y, r, seed) => { for (const k of [1, 0.62, 0.3]) ring(c, [x - r * k, y - r * k * 0.32, x + r * k, y + r * k * 0.32], { colour: RIPPLE, seed: seed + k * 9, width: 1.8 }); };
  const chevron = (c, x, y, d) => { rule(c, [x - d * 7, y - 17], [x + d * 7, y], { colour: PENCIL, width: 2.6, seed: 2 }); rule(c, [x + d * 7, y], [x - d * 7, y + 17], { colour: PENCIL, width: 2.6, seed: 5 }); };
  const lines = (c, text, x, y, o) => { const L = wrap(text, o.max, o.size, o.weight); L.forEach((t, i) => word(c, t, x, y + i * o.size * 1.4, o)); return L.length; };
  /** The grid's cells: two across for one shelf, three for two; over the note's lines under them. */
  function grid() {
    const n = now.pages.length, across = n > 6 ? 3 : 2, T = scale(), said = [`${now.pages.filter((q) => q.found).length} of ${n} found.`, now.foot].filter(Boolean).join(' '), foot = wrap(said, 512, 22 * T, 430).length * 22 * T * 1.4 + 18;
    const cw = across === 3 ? 180 : 262, ch = Math.min(cw * 1.02, (PH - 62 - foot) / Math.ceil(n / across)), x0 = (PW - cw * across) / 2 - 8;
    return { foot, said, T, cell: (i) => [x0 + (i % across) * cw, 34 + Math.floor(i / across) * ch, x0 + (i % across + 1) * cw, 34 + (Math.floor(i / across) + 1) * ch] };
  }
  const plateBox = (i) => (i === 0 ? [44, 214, 604, 529] : [56, 44 + (i - 1) * 376, 556, 325 + (i - 1) * 376]);
  function plate(c, i) {
    const p = places[i], b = plateBox(i), T = scale(1.25);
    paint(c, pic(`place-${p.id}`), b);
    word(c, p.name, b[0] + 20, b[3] + 38, { size: 36 * T, weight: 450, colour: INK, align: -1 });
    const go = p.href ? 'Go here' : 'You are here', s = 25 * T; word(c, go, b[2] - 20, b[3] + 40, { size: s, weight: 460, colour: p.href ? TEAL : PALE, align: 1 });
    if (p.href) rule(c, [b[2] - 22 - width(go, s, 460), b[3] + 40 + s * 0.8], [b[2] - 18, b[3] + 40 + s * 0.8], { colour: TEAL, width: 1.8, seed: i });
    if (!p.href) { ring(c, [b[0], b[3] + 38 - 32 * T, b[0] + 42 + width(p.name, 36 * T, 450), b[3] + 38 + 34 * T], { colour: PENCIL, seed: 3, width: 2.4 }); }
  }
  const optionAt = (i, j) => [352 + j * 156, 268 + i * 108];
  const pages = [{
    l(c) {
      const m = now.model, found = m.state === 'filled', T = scale(), id = now.pages[m.index]?.id, p = clamp(drawn * 1.5 - 0.2), able = m.summon.state === 'ready' || m.summon.state === 'placed';
      let y = low(T);
      if (found || document.activeElement === summon) {
        const s = Math.min(29 * T, 29 * T * 470 / width(m.summon.label, 29 * T, 470)), wide = width(m.summon.label, s, 470);
        word(c, m.summon.label, 64, y, { size: s, weight: 470, colour: able ? TEAL : PALE, align: -1, p });
        if (able) rule(c, [62, y + s * 0.78], [62 + (wide + 6) * p, y + s * 0.78], { colour: TEAL, width: 1.8, seed: 4 });
      }
      y -= 62 * T;
      word(c, m.text, 64, y, { size: 23 * T, weight: 430, colour: PALE, align: -1, p }); y -= 46 * T;
      if (m.description) { const L = wrap(m.description, 512, 28 * T, 410); y -= (L.length - 1) * 39 * T; L.forEach((t, i) => word(c, t, 64, y + i * 39 * T, { size: 28 * T, weight: 410, colour: SOFT, align: -1, p })); y -= 62 * T; }
      const size = Math.min(52 * T, 52 * T * 512 / width(m.title ?? ' ', 52 * T, 440));
      word(c, m.title ?? '', 64, y, { size, weight: 440, colour: INK, align: -1, p });
      const box = [64, 34, 576, y - size * 0.8 - 14];
      if (found) { paint(c, pic(`${id}-pencil`), box, drawn < 1 ? clamp(drawn * 3) * (1 - ease(clamp(drawn * 1.6 - 0.6))) : 0); paint(c, pic(id), box, ease(clamp(drawn * 1.6 - 0.5))); }
      else unfound(c, id, box, true);
      if (m.canPrev) chevron(c, 30, 300, -1);
      if (m.canNext) chevron(c, 606, 300, 1);
    },
    r(c) {
      const g = grid();
      now.pages.forEach((q, i) => {
        const b = g.cell(i), gap = (b[2] - b[0]) * 0.075, at = [b[0] + gap, b[1] + gap, b[2] - gap, b[3] - gap];
        if (q.found) paint(c, pic(q.id), at); else unfound(c, q.id, at, false);
        if (i === now.model.index) ring(c, [b[0] + 5, b[1] + 5, b[2] - 5, b[3] - 5], { colour: PENCIL, seed: i + 1, p: clamp(drawn * 1.4), width: 2.4 });
      });
      lines(c, g.said, 60, PH - g.foot + 4, { size: 22 * g.T, weight: 430, colour: now.keeps ? PALE : RED, align: -1, max: 512 });
    },
    hits: () => ({ l: [], r: now.pages.map((q, i) => ({ box: grid().cell(i), label: q.found ? now.titles[q.id] ?? '' : `Page ${i + 1}, not found yet`, current: i === now.model.index ? 'true' : null, press: () => choose(i) })) }),
  }, {
    l(c) { plate(c, 0); }, r(c) { plate(c, 1); plate(c, 2); },
    hits: () => ({ l: [{ box: [44, 214, 604, 600], label: `${places[0].name}, where you are`, current: 'page', press: close }], r: places.slice(1).map((p, i) => ({ tag: 'a', box: [...plateBox(i + 1).slice(0, 3), plateBox(i + 1)[3] + 70], label: p.name, href: p.href(), press: (e) => travel(e, p, i + 1) })) }),
  }, {
    l(c) {
      const T = scale(1.2), H = { size: 38 * T, weight: 450, colour: INK, align: -1 }, level = sound.level();
      word(c, 'Sound', 64, 92, H); rule(c, [66, 176], [566, 176], { colour: PENCIL, width: 2.2, seed: 3 });
      for (let i = 0; i <= 10; i++) rule(c, [66 + i * 50, 168], [66 + i * 50, 184], { colour: PALE, width: 1.5, seed: i });
      floater(c, 66 + level * 50, 166);
      OPTIONS.forEach(([k, name, values], i) => {
        word(c, name, 64, optionAt(i, 0)[1], H);
        values.forEach((v, j) => {
          const [x, y] = optionAt(i, j), size = 30 * T, is = settings.get(k) === v, half = width(v, size, 430) / 2;
          word(c, v, x, y, { size, weight: 430, colour: INK });
          if (is) ring(c, [x - half - 22, y - 30, x + half + 22, y + 32], { colour: PENCIL, seed: i + y, width: 2.4 });
        });
      });
      if (stamp !== null) {
        const k = clamp(stamp / STAMPED), date = today();
        c.save(); c.translate(one ? 190 : 440, 672); c.rotate(-0.1); c.globalAlpha = 0.8 * k; c.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
        ring(c, [-108, -46, 108, 46], { colour: TEAL, seed: 2, width: 3 }); word(c, 'Saved', 0, -14, { size: 27, weight: 500, colour: TEAL }); word(c, date, 0, 19, { size: 18, weight: 500, colour: TEAL }); c.restore();
      }
    },
    r(c) {
      const [name, rows] = HANDS[matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'], T = scale(1.15);
      word(c, name, 74, 92, { size: 38 * T, weight: 450, colour: INK, align: -1 });
      rows.forEach(([what, how], i) => { const y = 172 + i * 76; word(c, what, 74, y, { size: 29 * T, weight: 430, colour: INK, align: -1 }); word(c, how, 566, y, { size: 26 * T, weight: 410, colour: SOFT, align: 1 }); rule(c, [74, y + 36], [566, y + 36], { colour: '#b9b2a2', width: 1.4, seed: i + 5 }); });
    },
    hits: () => ({ l: [{ tag: 'input', box: [44, 130, 588, 214], label: 'Sound' }, ...OPTIONS.flatMap(([k, name, values], i) => values.map((v, j) => { const [x, y] = optionAt(i, j); return { box: [x - 76, y - 44, x + 76, y + 44], label: `${name}: ${v}`, pressed: String(settings.get(k) === v), press: () => { settings.set(k, v); saved(k); } }; }))], r: [] }),
  }];
  /** The little duck that slides along the sound's line. */
  function floater(c, x, y) {
    c.save(); c.translate(x, y); c.fillStyle = '#f6c324'; c.strokeStyle = '#5b4a1a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-24, -4); c.quadraticCurveTo(-20, 12, 2, 12); c.quadraticCurveTo(24, 12, 22, -8); c.quadraticCurveTo(12, -2, 6, -8); c.quadraticCurveTo(18, -30, -2, -32); c.quadraticCurveTo(-20, -30, -14, -10); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e8762c'; c.beginPath(); c.ellipse(-19, -20, 8, 4, -0.1, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#26262c'; c.beginPath(); c.arc(-7, -23, 2.4, 0, 7); c.fill(); c.restore();
  }
  const saved = (k) => { stamp = calm() ? STAMPED : 0; cue('stamp'); onSet(k); hits(); dirty = true; };

  // ----- the controls over the drawing
  const lay = (el, [x0, y0, x1, y1]) => { const css = `left:${x0 / PW * 100}%;top:${y0 / PH * 100}%;width:${(x1 - x0) / PW * 100}%;height:${(y1 - y0) / PH * 100}%`; if (el.at !== css) { el.at = css; el.style.cssText = css; } };
  const attr = (el, k, v) => { if (v === null || v === undefined) { if (el.hasAttribute(k)) el.removeAttribute(k); } else if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
  function hits() {
    const T = scale(), wide = Math.min(520, width(now.model.summon.label, 29 * T, 470) + 40);
    lay(summon, [44, low(T) - 30 * T, 44 + wide, low(T) + 32 * T]);
    lay(prev, [2, 250, 62, 350]); lay(next, [576, 250, 636, 350]);
    const all = pages[tab].hits();
    for (const k of ['l', 'r']) {
      all[k].forEach((s, i) => {
        const tag = s.tag ?? 'button'; let el = layer[k].children[i];
        if (el?.localName !== tag) {
          const made = document.createElement(tag); made.className = 'bk-hit';
          if (tag === 'button') made.type = 'button';
          if (tag === 'input') { Object.assign(made, { type: 'range', min: 0, max: 10, step: 1 }); on(made, 'input', () => { sound.set(+made.value); dirty = true; }); on(made, 'change', () => saved('sound')); }
          else on(made, 'click', (e) => made.press?.(e));
          if (el) el.replaceWith(made); else layer[k].append(made);
          el = made;
        }
        el.press = s.press; lay(el, s.box);
        attr(el, 'aria-label', s.label); attr(el, 'aria-current', s.current); attr(el, 'aria-pressed', s.pressed); attr(el, 'href', s.href);
        if (tag === 'input' && +el.value !== sound.level()) el.value = sound.level();
      });
      while (layer[k].children.length > all[k].length) layer[k].lastChild.remove();
    }
    tabs.forEach((b, i) => attr(b, 'aria-current', String(i === tab)));
  }

  // ----- the book's place on the screen: both pages, or one at a time where they would be too small to read
  function seat() {
    const W = innerWidth, H = innerHeight;
    one = W < H * 1.05;
    w = one ? Math.min(W * 2.32, (H - 190) / 0.775 * BOOK) : Math.min(W * 1.14, Math.min(H * 1.16, (H - 74) / 0.775) * BOOK); h = w / BOOK; unit = w * SIDES.l[2] / PW;
    const x = one ? W / 2 - w * (half ? 0.70 : 0.304) : (W - w) / 2, y = Math.max(H * (one ? 0.5 : 0.53) - h * 0.497, 52 - h * 0.11);
    Object.assign(bk.style, { width: `${w}px`, height: `${h}px`, left: `${x}px`, top: `${y}px` });
    for (const k of ['l', 'r']) Object.assign(page[k].style, Object.fromEntries(['left', 'top', 'width', 'height'].map((p, i) => [p, `${SIDES[k][i] * 100}%`])));
    const bar = $('.bk-tabs').style, pageTop = h * 0.11, span = Math.min(W * 0.9, 460);
    Object.assign(bar, one ? { left: `${(W - span) / 2 - x}px`, width: `${span}px` } : { left: `${w * 0.9 - Math.max(w * 0.36, 300)}px`, width: `${Math.max(w * 0.36, 300)}px` }); const edge = h * SIDES.r[1] + 3; bar.height = `${edge - pageTop + 44}px`; bar.top = `${pageTop - 44}px`;
    const text = settings.get('words') === 'Large' ? 23 : 19;
    tabs.forEach((b, i) => letter(b, TABS[i], { size: one ? Math.min(text, 20) : text, weight: 520, colour: i ? '#fffdf4' : INK }));
    letter(shut, 'Close the book', { size: one ? 19 : text, weight: 520, colour: '#fffdf4' });
    Object.assign(shut.style, one ? { left: '50%', transform: 'translateX(-50%)', top: `${Math.min(H - 52, y + h * 0.879)}px`, width: `${Math.min(180, W - 224)}px`, height: '48px' } : { left: `${Math.max(12, x + w * SIDES.l[0] + w * 0.012)}px`, transform: 'none', top: `${y + pageTop - 35}px`, width: `${Math.max(w * 0.13, 168)}px`, height: `${edge - pageTop + 35}px` });
    shut.classList.toggle('under', one);
    side.hidden = !one;
    if (one) { Object.assign(side.style, half ? { left: '8px', right: 'auto' } : { right: '8px', left: 'auto' }); side.style.top = shut.style.top; letter(side, SIDE[tab][half], { size: 19, weight: 520, colour: '#fffdf4' }); }   // the other page, by its name
    dirty = true;
  }
  const density = (k) => Math.min(2, devicePixelRatio || 1) * unit * (k === 'r' ? SIDES.r[2] / SIDES.l[2] : 1);
  function draw(canvas, sideOf, of, onPaper = false) {
    const k = density(sideOf), W = Math.round(PW * k), H = Math.round(PH * k);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const book = onPaper && pic('open'), [x, y, w1, h1] = SIDES[sideOf];
    if (onPaper) { c.fillStyle = '#f4ecdd'; c.fillRect(0, 0, W, H); if (book) c.drawImage(book, x * book.naturalWidth, y * book.naturalHeight, w1 * book.naturalWidth, h1 * book.naturalHeight, 0, 0, W, H); }   // the leaf's own paper, shaded as the page it lies on
    c.setTransform(k, 0, 0, H / PH, 0, 0); pages[of][sideOf](c);
  }
  const both = () => { draw(sheet.l, 'l', tab); draw(sheet.r, 'r', tab); dirty = false; };
  /** To another tab: its page is turned over (or, with gentle movement, is simply there). */
  function turn(to) {
    if (to === tab || turning) return;
    cue('page');
    const on = to > tab, from = tab, made = () => document.createElement('canvas');
    tab = to; half = 0; drawn = 1; dialog.dataset.tab = to; seat(); hits();
    if (calm()) return;
    turning = { t: 0, on, right: made(), left: made() };
    draw(turning.right, 'r', on ? from : to, true); draw(turning.left, 'l', on ? to : from, true);   // the leaf's two faces
    if (on) draw(sheet.r, 'r', to); else draw(sheet.l, 'l', to);   // what it uncovers
    const r = SIDES.r, over = 0.16;
    Object.assign(leaf.style, { left: 0, width: '100%', top: `${(r[1] - over) * 100}%`, height: `${(r[3] + 2 * over) * 100}%` });
    const k = Math.min(2, devicePixelRatio || 1); leaf.width = Math.round(w * k); leaf.height = Math.round(h * (r[3] + 2 * over) * k);
    bend(); leaf.hidden = false;
  }
  /** The leaf in the air: paper held by its outer edge, which goes first, bent toward the fold that follows it; seen from
   * above in upright strips, each nearer the eye the higher it is, over the shadow it throws. */
  function bend() {
    const c = leaf.getContext('2d'), W = leaf.width, H = leaf.height, q = turning.on ? turning.t : 1 - turning.t, N = 110, EYE = 9;
    const wide = (SIDES.r[2] + (SIDES.l[2] - SIDES.r[2]) * q) * W, tall = SIDES.r[3] * W / BOOK, fold = SIDES.r[0] * W, edge = Math.PI * ease(clamp(q * 1.3)), root = Math.PI * ease(clamp(q * 1.3 - 0.3));
    const at = [[0, 0, root]];
    for (let i = 1; i <= N; i++) { const [x, z] = at[i - 1], a = root + (edge - root) * ((i - 0.5) / N) ** 0.8; at.push([x + Math.cos(a) / N, z + Math.sin(a) / N, a]); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.translate(Math.round(fold), H / 2);
    const top = Math.max(...at.map((v) => v[1])), reach = at.map((v) => v[0]);
    c.save(); c.filter = `blur(${(6 + 34 * top) * W / 2000}px)`; c.fillStyle = `rgb(40 32 22 / ${0.34 * Math.min(1, top * 2.4)})`;
    const x0 = Math.min(...reach) * wide, x1 = Math.max(...reach) * wide; c.beginPath(); c.rect(-SIDES.l[2] * W, -tall / 2, SIDES.l[2] * W + wide, tall); c.clip(); c.fillRect(x0 + top * wide * 0.10, -tall / 2 + top * 14, x1 - x0, tall); c.restore();
    for (let i = 0; i < N; i++) {
      const [xa, za] = at[i], [xb, zb, a] = at[i + 1], ka = EYE / (EYE - za), kb = EYE / (EYE - zb), sa = xa * ka * wide, sb = xb * kb * wide, up = Math.cos(a), face = up >= 0 ? turning.right : turning.left;
      const from = (up >= 0 ? i / N : 1 - (i + 1) / N) * face.width, high = tall * (ka + kb) / 2, left = Math.round(Math.min(sa, sb)), across = Math.round(Math.max(sa, sb)) - left;   // edges on whole pixels, shared by neighbours: no seams
      if (!across) continue;
      c.drawImage(face, from, 0, face.width / N, face.height, left, -high / 2, across, high);
      const shade = 0.34 * (1 - Math.abs(up)) + (up < 0 ? 0.05 * Math.sin(Math.PI * q) : 0);   // turned from the light as it stands up
      if (shade > 0.004) { c.fillStyle = `rgb(58 44 28 / ${shade})`; c.fillRect(left, -high / 2, across, high); }
    }
  }
  /** Into another place's picture: it grows to fill the view, then the page goes there. */
  function travel(e, p, i) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   // a new tab is the browser's own
    e.preventDefault();
    const r = sheet.r.getBoundingClientRect(), b = plateBox(i);
    enter(p, [r.left + b[0] / PW * r.width, r.top + b[1] / PH * r.height, (b[2] - b[0]) / PW * r.width, (b[3] - b[1]) / PH * r.height], dialog, calm());
  }
  tabs.forEach((b, i) => on(b, 'click', () => turn(i)));
  for (const e of ['focus', 'blur']) on(summon, e, () => { dirty = true; });   // on a page not found yet its words show only to the keyboard on it
  const flip = (v) => { if (half !== v) { half = v; seat(); } };
  on(side, 'click', () => flip(1 - half));
  let down = null;   // a swipe over the book turns to its other page where only one is seen
  on(dialog, 'pointerdown', (e) => { down = one && e.target.localName !== 'input' ? [e.clientX, e.clientY] : null; });
  on(dialog, 'pointerup', (e) => { if (!down) return; const dx = e.clientX - down[0]; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(e.clientY - down[1])) flip(dx < 0 ? 1 : 0); down = null; });
  on(dialog, 'click', (e) => { if (e.target === dialog) close(); });   // beside the book: put it down
  on(window, 'resize', () => { if (dialog.open) { seat(); hits(); } });

  return {
    /** The book is opened on a tab. */
    open(to = 0) { tab = to; half = 0; stamp = null; drawn = calm() ? 1 : 0; dialog.dataset.tab = tab; dialog.classList.toggle('calm', calm()); $('.bk-cover').style.backgroundImage = `url("${new URL('book/open.webp', document.baseURI).href}")`; seat(); if (now) hits(); fetchAll(); },
    /** What it holds now: { model (bookPage's), pages, titles, foot (said under the finds), keeps }. */
    show(next) {
      const was = now; now = next; hits(); dirty = true;
      if (was && (was.model.index !== next.model.index || was.model.state !== next.model.state)) { drawn = calm() ? 1 : 0; if (one && was.model.index !== next.model.index) flip(0); }
    },
    /** Every frame while it is open, dt in seconds. */
    frame(dt = 0) {
      if (turning) { turning.t += dt * 1000 / TURN; if (turning.t >= 1) { turning = null; leaf.hidden = true; dirty = true; } else bend(); }
      if (drawn < 1 && (now?.model.state !== 'filled' || pic(now.pages[now.model.index].id))) { if (!drawn && !tab && now?.model.state === 'filled') cue('pencil'); drawn = Math.min(1, drawn + dt * 1000 / DRAWN); dirty = true; }
      if (stamp !== null && stamp < STAMPED) { stamp += dt * 1000; dirty = true; }
      if (dirty && now && !turning) both();
    },
    seat() { seat(); hits(); },
    get tab() { return tab; },
  };
}
