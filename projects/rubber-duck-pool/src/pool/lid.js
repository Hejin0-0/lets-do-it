// The things on the cooler's lid: the logbook, a travel clock, a small radio, the bell that calls the boat and the house
// key. They are the page's controls (seat-menu.js lays the real buttons and sliders over them), so each shows its own
// state: the hands the hour, the needle and the knob how loud, the button whether the boat is out, the ribbon a new page.
// Built here like the walls (props.js architecture()): no texture, every tick and hole is a shape. Lengths are the
// cooler's model units, from the middle of its lid's top: +x the sitter's right, +z toward the sitter.
import { A, partsBuilder } from '@lid/diorama/parts.js';
import { COOLER_SITES } from './cooler-sites.js';
import { P } from './layout.js';

const VINYL = 0, WOOD = 1, METAL = 2, CLOTH = 3, PLASTIC = 4, BRASS = 17;   // the props' materials (renderer.js fsProp)
const TOP = 0.2035;   // the lid's top over the cooler's foot
/** Where each thing stands: x, z and how far it is turned. */
const AT = { book: [.086, .006, -.13], clock: [-.018, -.046, .06], radio: [-.104, -.040, .30], key: [-.122, .036, 1.12], bell: [-.056, .048, 0] };
const DIAL_R = .031, LEAN_BACK = -.2, RADIO_H = .054, RADIO_D = .022, KNOB = [.0265, .019], NEEDLE = [-.0002, .0375, .0452];   // the needle's slot: x from, x to, y
const stand = (name) => { const [x, z, ry] = AT[name]; return A.mul(A.t(x, 0, z), A.ry(ry)); };
const FACE = A.mul(stand('clock'), A.t(0, DIAL_R + .004, 0), A.rx(LEAN_BACK));   // the clock's face: its middle, +z out of it

/** A slab with round corners and soft edges, w by d, from y0 to y1; r its corners, b its edges. */
function pad(B, w, d, y0, y1, r, b) {
  const N = 6, ring = (inset) => [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 1]].flatMap(([sx, sz], c) => (c === 4 ? [[w / 2 - inset, d / 2 - r]] : Array.from({ length: N + 1 }, (_, i) => {
    const t = (c + i / N) * Math.PI / 2;
    return [sx * (w / 2 - r) + Math.cos(t) * (r - inset), sz * (d / 2 - r) + Math.sin(t) * (r - inset)];
  })));
  const rows = [];
  for (const [y, s] of [[y0, 1], [y1, -1]]) { const part = [0, .02, .3, .6, .98, 1].map((k) => { const a = k * Math.PI / 2; return [b * (1 - Math.sin(a)), y + s * b * (1 - Math.cos(a))]; }); rows.push(...(s > 0 ? part : part.reverse())); }
  const rings = rows.map(([inset, y]) => ring(inset).map(([x, z]) => [x, y, z]));
  B.sheet(rings.length, rings[0].length, (i, j) => rings[i][j]);
  for (const [y, up] of [[y0, 0], [y1, 1]]) { const e = ring(b); B.sheet(2, e.length, (i, j) => { const k = i === up ? 0.01 : 1; return [e[j][0] * k, y, e[j][1] * k]; }); }   // the row order turns each face outward; its middle a speck, not a point, so it has a normal
}
/** A flat ellipse facing up at height y. */
const blot = (B, x, y, z, rx, rz, turn = 0, seg = 28) => B.at(A.mul(A.t(x, y, z), A.ry(turn), A.s(rx, 1, rz)), () => B.disc(1, 0, 1, seg));

const MAKE = {
  // cloth boards, a pale block of pages, a gold border and the duck stamped in gold
  lid_book(B) {
    const w = .118, d = .152, gold = '#e6c877', cloth = '#2b565b';
    B.mat(CLOTH).col(cloth);
    pad(B, w, d, 0, .0032, .003, .0010); pad(B, w, d, .0178, .021, .003, .0010);
    B.at(A.t(-w / 2 + .0022, .0105, 0), () => B.at(A.rz(Math.PI / 2), () => pad(B, .0206, d, -.0022, .0022, .002, .0018)));   // its spine
    B.mat(PLASTIC).col('#eadfc4'); B.at(A.t(.0012, .0105, 0), () => B.box(w - .008, .0150, d - .008));
    B.col('#cbbd9b'); for (let i = 0; i < 8; i++) B.at(A.t(.0012, .0042 + i * .0018, 0), () => B.box(w - .0076, .0004, d - .0076));
    B.mat(BRASS).col(gold);
    const y = .02125, m = .0088;
    for (const [bw, off] of [[.0011, 0], [.0005, .0024]]) for (const s of [-1, 1]) {
      B.at(A.t(0, y, s * (d / 2 - m - off)), () => B.box(w - 2 * (m + off) + bw, .0003, bw));
      B.at(A.t(s * (w / 2 - m - off), y, 0), () => B.box(bw, .0003, d - 2 * (m + off) + bw));
    }
    const g = y + .0002;   // the duck, facing left, as on a cloth-bound spine: body, tail, breast, head, bill
    blot(B, .002, g, .011, .0235, .0125); blot(B, .0215, g, .0035, .0085, .0036, -.62); blot(B, -.0135, g, .006, .0095, .0105);
    blot(B, -.0118, g, -.0122, .0118, .0112); blot(B, -.0245, g, -.0098, .0066, .0030, .10);
    B.mat(CLOTH).col(cloth); blot(B, -.0148, g + .0002, -.0146, .0014, .0015); blot(B, .0070, g + .0002, .0092, .0105, .0011, -.32); blot(B, .0050, g + .0002, .0130, .0085, .0009, -.24);
  },
  // the ribbon, out past the foot of the pages; it lies longer when a page is new
  lid_ribbon(B) { B.mat(CLOTH).col('#eebc2e'); const P = [[0, 0, -.004], [0, .0004, .006], [0, -.0022, .014], [.001, -.0078, .021], [.0022, -.0112, .029], [.0026, -.0114, .040]]; B.sheet(P.length, 2, (i, j) => [P[i][0] + (j - .5) * .0062, P[i][1], P[i][2]]); },
  lid_clock(B) {
    const R = DIAL_R;
    B.at(A.mul(A.t(0, R + .004, 0), A.rx(LEAN_BACK)), () => {
      B.mat(BRASS).col('#c9963f');
      B.at(A.rx(Math.PI / 2), () => B.lathe([[0, -.0085], [R * .55, -.0083], [R * .92, -.0066], [R, -.0035], [R + .0006, .001], [R + .0006, .0058], [R - .0002, .0082], [R - .0018, .0090], [R - .0034, .0082], [R - .0040, .0070]], 72));
      B.mat(PLASTIC).col('#f5eedc'); B.at(A.rx(Math.PI / 2), () => B.disc(R - .0036, .0072, 1, 72));
      B.col('#2b2826');
      for (let i = 0; i < 60; i++) { const big = i % 15 === 0, five = i % 5 === 0, l = big ? .0046 : five ? .0030 : .0009, wd = big ? .0015 : five ? .0010 : .0004; B.at(A.mul(A.rz(i * Math.PI / 30), A.t(0, R - .0056 - l / 2, .00735)), () => B.box(wd, l, .0002)); }
      B.mat(BRASS).col('#c9963f'); B.at(A.t(0, R + .0035, 0), () => B.ball(.0032, .0042, .0032, 2));
      const loop = Array.from({ length: 25 }, (_, i) => { const t = i / 24 * 2 * Math.PI; return [Math.sin(t) * .0072, R + .0130 - Math.cos(t) * .0072, 0]; }); B.tube(loop, .0011, 8);
    });
    B.mat(BRASS).col('#c9963f'); for (const s of [-1, 1]) B.at(A.t(s * .0175, .0040, .0045), () => B.ball(.0042, .0040, .0042, 2));
    B.at(A.mul(A.t(0, .004, -.0185), A.rx(.42)), () => B.at(A.t(0, .012, 0), () => B.box(.010, .030, .0012)));   // the prop behind it
  },
  lid_hour(B) { B.mat(PLASTIC).col('#26242a'); B.prism([[-.0011, -.0040], [.0011, -.0040], [.0013, .0105], [0, .0155], [-.0013, .0105]], .0004); B.at(A.t(0, 0, .0002), () => B.at(A.rx(Math.PI / 2), () => B.cyl(.0021, .0009, 20))); },
  lid_minute(B) { B.mat(PLASTIC).col('#26242a'); B.prism([[-.0007, -.0052], [.0007, -.0052], [.0008, .0190], [0, .0232], [-.0008, .0190]], .0004); B.mat(BRASS).col('#d9a441'); B.at(A.t(0, 0, .0002), () => B.at(A.rx(Math.PI / 2), () => B.cyl(.0014, .0010, 16))); },
  // a cream transistor set: speaker holes on its left, the window with the needle over the knob on its right
  lid_radio(B) {
    const w = .088, h = RADIO_H, d = RADIO_D, f = d / 2;
    B.at(A.mul(A.t(0, h / 2, 0), A.rx(Math.PI / 2)), () => {
      B.mat(PLASTIC).col('#eee1c1'); pad(B, w, h, -f, f, .0070, .0026);
      B.col('#b9774b'); pad(B, w + .0006, h + .0006, -.0014, .0014, .0072, .0012);   // the leather-brown seam round its middle
    });
    B.mat(PLASTIC).col('#33363a');
    for (let i = 0; i < 13; i++) for (let j = 0; j < 12; j++) { const x = -.0375 + i * .0028 + (j % 2) * .0014, y = .0085 + j * .0032; B.at(A.mul(A.t(x, y, f + .00005), A.rx(Math.PI / 2)), () => B.disc(.00088, 0, 1, 10)); }
    B.at(A.t(.0186, .0412, f - .0002), () => B.box(.0412, .0128, .0008));   // the window's frame
    B.col('#ea7a3c'); B.at(A.t(.0186, .0412, f), () => B.box(.0388, .0104, .0008));
    B.col('#fff1d2'); for (let i = 0; i <= 10; i++) B.at(A.t(NEEDLE[0] + (NEEDLE[1] - NEEDLE[0]) * i / 10, .0440 - (i % 5 ? 0 : .0006), f + .00045), () => B.box(.0004, i % 5 ? .0022 : .0034, .0002));
    B.mat(METAL).col('#d5dadb'); B.tube([[-.0375, h - .002, -.004], [-.0375, h + .004, -.004], [-.0480, h + .046, -.004]], .0009, 8); B.at(A.t(-.0482, h + .047, -.004), () => B.ball(.0018, .0018, .0018, 2));
    B.mat(PLASTIC).col('#2f3134'); for (const s of [-1, 1]) B.at(A.t(s * .030, 0, 0), () => B.box(.008, .0022, .014));
  },
  lid_needle(B) { B.mat(PLASTIC).col('#2a2523'); B.box(.0009, .0098, .0003); },
  lid_knob(B) {
    B.at(A.rx(Math.PI / 2), () => { B.mat(BRASS).col('#c9963f'); B.lathe([[.0098, 0], [.0098, .0034], [.0092, .0046], [.0080, .0050], [0, .0050]], 40); });
    for (let i = 0; i < 28; i++) B.at(A.mul(A.rz(i * Math.PI / 14), A.t(0, .0098, .0018)), () => B.box(.0009, .0008, .0034));
    B.mat(PLASTIC).col('#2b2826'); B.at(A.t(0, .0058, .0051), () => B.box(.0013, .0048, .0004));
  },
  // the bell that calls the boat: a dark foot and a brass dome
  lid_bell(B) {
    B.mat(PLASTIC).col('#2c3336'); B.lathe([[0, 0], [.0252, 0], [.0256, .0012], [.0250, .0034], [.0238, .0046], [0, .0046]], 56);
    B.mat(BRASS).col('#cd9a42'); B.lathe([[.0208, .0052], [.0222, .0052], [.0224, .0062], [.0212, .0076], [.0198, .0106], [.0176, .0158], [.0140, .0204], [.0094, .0236], [.0046, .0250], [0, .0252]], 56);
  },
  lid_button(B) { B.mat(BRASS).col('#dcae55'); B.cyl(.0021, .0070, 18); B.at(A.t(0, .0082, 0), () => B.lathe([[0, -.0022], [.0030, -.0020], [.0044, -.0006], [.0042, .0010], [.0026, .0022], [0, .0026]], 26)); },
  // the house key, on a small duck
  lid_key(B) {
    B.mat(BRASS).col('#dab35c');
    const bow = Array.from({ length: 33 }, (_, i) => { const t = i / 32 * 2 * Math.PI; return [-.0165 + Math.cos(t) * .0092, .0026, Math.sin(t) * .0082]; });
    B.tube(bow, .0022, 10); B.tube([[-.0070, .0026, 0], [.0265, .0026, 0]], .0021, 12); B.at(A.t(.0268, .0026, 0), () => B.ball(.0021, .0021, .0021, 2));
    B.at(A.t(-.0052, .0026, 0), () => B.ball(.0032, .0030, .0032, 2));
    for (const [x, l] of [[.0245, .0088], [.0198, .0064], [.0152, .0080]]) B.at(A.t(x, .0026, l / 2), () => B.box(.0030, .0026, l));
    B.mat(METAL).col('#ccd2d4');
    for (let i = 0; i < 5; i++) { const c = [-.0272 - i * .0040, .0026, .0012 * i], flat = i % 2; B.tube(Array.from({ length: 15 }, (_, k) => { const t = k / 14 * 2 * Math.PI; return flat ? [c[0] + Math.cos(t) * .0031, c[1], c[2] + Math.sin(t) * .0023] : [c[0] + Math.cos(t) * .0031, c[1] + Math.sin(t) * .0020, c[2]]; }), .0006, 6); }
    B.at(A.mul(A.t(-.0560, .0080, .0085), A.ry(2.5)), () => {
      B.mat(VINYL).col('#ffc41f');
      B.at(A.t(0, 0, 0), () => B.ball(.0140, .0086, .0112, 3)); B.at(A.t(-.0128, .0046, 0), () => B.at(A.rz(-.55), () => B.ball(.0060, .0034, .0048, 2))); B.at(A.t(.0074, .0126, 0), () => B.ball(.0080, .0078, .0078, 3));
      for (const s of [-1, 1]) B.at(A.t(-.0015, .0012, s * .0098), () => B.ball(.0070, .0042, .0026, 2));
      B.col('#f0752a'); B.at(A.t(.0158, .0116, 0), () => B.ball(.0046, .0017, .0040, 2));
      B.mat(PLASTIC).col('#1b1a1a'); for (const s of [-1, 1]) B.at(A.t(.0132, .0152, s * .0043), () => B.ball(.0013, .0015, .0010, 2));
    });
  },
};
export const LID_MODELS = Object.keys(MAKE);
/** The models, in the props' own form (position, normal, colour, kind: ten floats a vertex). */
export function lidModels() {
  return Object.fromEntries(LID_MODELS.map((name) => {
    const B = partsBuilder(); MAKE[name](B);
    const { vert, index: I } = B.done(), n = vert.length / 11, V = new Float32Array(n * 10);
    for (let q = 0; q < n; q++) V.set(vert.subarray(q * 11, q * 11 + 10), q * 10);
    return [name, { vertex: 0, vertices: n, index: 0, indices: I.length, V, I }];
  }));
}

/** What the page shows with the things: which cooler they are on (null: none), how loud (0 to 1), how far the bell's button is
 * pressed (0 to 1) and its dome leans, which cooler they are carried to next (gathered up from the one, set down on the other: `away` 0 to 1), whether the book is on the lid, how far its ribbon is out, how far the key is lifted. */
export const lidState = () => ({ site: null, next: null, away: 0, volume: .7, press: 0, sway: 0, book: 1, ribbon: 0, key: 0, rung: 0, glow: 0 });
const RING = .9;   // how long the bell shakes, seconds
/** dt seconds on, toward what the page says: how loud, whether the boat is out, whether a page is new, whether the key is
 * pointed at, whether the player sits by it (by night a small light comes on over it). The bell's button goes down with a strike and stays down while the boat is out. */
export function stepLid(L, dt, { volume, out, fresh, lift, here }) {
  const to = (k, v, rate) => { L[k] = Math.abs(v - L[k]) < 1e-3 ? v : L[k] + (v - L[k]) * (1 - Math.exp(-rate * dt)); };
  L.rung = Math.max(0, L.rung - dt);
  if (L.next !== null && L.next !== L.site) { L.away = L.site === null ? 1 : Math.min(1, L.away + dt / .22); if (L.away === 1) L.site = L.next; } else L.away = Math.max(0, L.away - dt / .4);
  const down = out || L.rung > RING - .12 ? 1 : 0;
  to('volume', volume, 16); to('press', down, down ? 40 : 14); to('ribbon', fresh ? 1 : 0, 5); to('key', lift ? 1 : 0, 12); to('glow', here ? 1 : 0, 3);
  L.sway = Math.sin(L.rung * 46) * (L.rung / RING) ** 2;
}
export const strike = (L) => { L.rung = RING; };

/** The lid of cooler i: from the lid's own lengths to the block's. */
export const lidFrame = (i) => { const s = COOLER_SITES[i]; return A.mul(A.t(...s.at), A.ry(s.yaw), A.s(s.scale), A.t(0, TOP, 0)); };
const hidden = A.s(0), knobTurn = (v) => (0.5 - v) * 4.6;
/** Where a thing's model is now (block-local), or a transform of no size when it is not to be seen. */
export function lidPose(model, W) {
  const L = W.lid;
  if (!L || L.site === null || ((model === 'lid_book' || model === 'lid_ribbon') && !L.book)) return hidden;
  const up = L.away * L.away * (3 - 2 * L.away), M = up ? A.mul(lidFrame(L.site), A.t(0, .05 * up, 0), A.s(1 - up)) : lidFrame(L.site), hour = W.day.hour;
  switch (model) {
    case 'lid_book': return A.mul(M, stand('book'));
    case 'lid_ribbon': return A.mul(M, stand('book'), A.t(.018, .0125, .072 + .012 * L.ribbon - .014), A.s(1, 1, .75 + .45 * L.ribbon));
    case 'lid_clock': return A.mul(M, stand('clock'));
    case 'lid_hour': return A.mul(M, FACE, A.t(0, 0, .0079), A.rz(-hour / 12 * 2 * Math.PI));
    case 'lid_minute': return A.mul(M, FACE, A.t(0, 0, .0084), A.rz(-(hour % 1) * 2 * Math.PI));
    case 'lid_radio': return A.mul(M, stand('radio'));
    case 'lid_needle': return A.mul(M, stand('radio'), A.t(NEEDLE[0] + (NEEDLE[1] - NEEDLE[0]) * L.volume, .0412, RADIO_D / 2 + .0007));
    case 'lid_knob': return A.mul(M, stand('radio'), A.t(KNOB[0], KNOB[1], RADIO_D / 2), A.rz(knobTurn(L.volume)));
    case 'lid_bell': return A.mul(M, stand('bell'), A.rz(.05 * L.sway));
    case 'lid_button': return A.mul(M, stand('bell'), A.rz(.05 * L.sway), A.t(0, .0246 - .0042 * L.press, 0));
    case 'lid_key': return A.mul(M, A.t(0, .02 * L.key, 0), stand('key'), A.rx(.25 * L.key));
    default: throw new RangeError(`no such thing on the lid: ${model}`);
  }
}

/** What each control lies over, for the page: the thing's box in the lid's lengths (corners), and for the two that turn the
 * middle, right and top of what is turned. */
const boxed = (name, [x0, y0, z0], [x1, y1, z1]) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => A.apply(stand(name), [x, y, z]))));
export const LID_SPOTS = {
  book: { box: boxed('book', [-.059, 0, -.076], [.059, .021, .088]) },
  clock: { box: boxed('clock', [-.033, 0, -.014], [.033, .088, .014]), face: [[0, 0, .0079], [DIAL_R, 0, .0079], [0, DIAL_R, .0079]].map((p) => A.apply(FACE, p)) },
  radio: { box: boxed('radio', [-.050, 0, -.012], [.044, .102, .016]), face: [[0, 0], [.0098, 0], [0, .0098]].map(([x, y]) => A.apply(stand('radio'), [KNOB[0] + x, KNOB[1] + y, RADIO_D / 2 + .005])) },
  key: { box: boxed('key', [-.070, 0, -.012], [.030, .026, .022]) },
  bell: { box: boxed('bell', [-.026, 0, -.026], [.026, .036, .026]) },
};
/** Where the sitter's eye goes to look at the lid of cooler i and what it looks at (the block's lengths), farther back on a
 * window taller than wide so that everything on the lid stays in it. */
const LOOK = { eye: [.357, .4565, .7985], at: [-.012, .075, -.1525] };
/** Where the light over the lid of cooler i is. */
export const lidLight = (i) => A.apply(lidFrame(i), [-.10, .26, .16]);
export function lidLook(i, aspect) {
  const M = lidFrame(i), back = Math.max(1, 0.74 / aspect), at = back > 1 ? [LOOK.at[0] - 0.03, ...LOOK.at.slice(1)] : LOOK.at;   // in a narrow window the lid is in the middle
  return { eye: A.apply(M, LOOK.eye.map((v, k) => at[k] + (v - LOOK.at[k]) * back)), at: A.apply(M, at) };
}
const TAN = Math.tan(17 * Math.PI / 180), LID_HALF = 0.15, LOW = 0.2;   // the view's half height (view.js fov); how wide half a lid looks from its seat, and how far below the middle it may lie, radians
/** Where the sitter in seat i sees from: a narrow window may have a place of its own, from which what the seat is for shows over its lid. */
export const seatEye = (i, aspect) => (aspect < 0.8 && P.SEATS[i].tall) || P.SEATS[i].eye;
/** What the sitter in seat i looks at: the seat's own look, turned toward the cooler (and down to it) as far as a narrow
 * window needs to keep the things on its lid in view: they are the only controls. */
export function seatLook(i, aspect) {
  const s = P.SEATS[i], eye = seatEye(i, aspect), d = s.look.map((v, k) => v - eye[k]), c = A.apply(lidFrame(i), [0, 0, 0]).map((v, k) => v - eye[k]);
  const wrap = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, off = wrap(Math.atan2(c[0], c[2]) - Math.atan2(d[0], d[2]));
  const turn = Math.sign(off) * Math.max(0, Math.abs(off) - Math.max(0, Math.atan(aspect * TAN) - LID_HALF)), l = Math.hypot(d[0], d[2]);
  const own = eye !== s.eye, el = Math.atan2(d[1], l), low = Math.min(el, Math.atan2(c[1], Math.hypot(c[0], c[2])) + (own ? 0.16 : LOW)), to = el + (low - el) * (own ? 1 : Math.min(1, Math.abs(turn) / 0.15)), az = Math.atan2(d[0], d[2]) + turn;
  return [eye[0] + Math.sin(az) * l, eye[1] + Math.tan(to) * l, eye[2] + Math.cos(az) * l];
}
/** The camera part of the way (s, 0 to 1) from one to another: its eye goes straight there and its gaze turns the short way. */
export function mixCam(a, b, s) {
  const dir = (c) => { const ce = Math.cos(c.el); return [ce * Math.sin(c.az), Math.sin(c.el), ce * Math.cos(c.az)]; };
  const da = dir(a), db = dir(b), mix = (p, q) => p + (q - p) * s, turn = ((b.az - a.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const c = { az: a.az + turn * s, el: mix(a.el, b.el), dist: mix(a.dist, b.dist) }, d = dir(c);
  c.target = [0, 1, 2].map((k) => mix(a.target[k] + a.dist * da[k], b.target[k] + b.dist * db[k]) - c.dist * d[k]);
  return c;
}
