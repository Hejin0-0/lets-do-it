// Rubber Duck Pool — the rubber ducks: fifteen designs, each a model of its own (assets/02_models/ducks, packed by npm run
// assets:ducks into public/flock and duck-shape.js, drawn by the duck layers, renderer.js), and seven things to wear (a
// party hat, a top hat, a crown, sunglasses, a bow tie, a flower, a pirate's hat) and the flyer's propeller cap (hats.js).
import { DUCK_SHAPE } from './duck-shape.js';

export const MAX_DUCKS = 40;
/** The designs, in the order of their pictures (public/flock/<id>.webp). unexpected: one of the five that are a surprise;
 * crest: something stands on its head, so no hat does; glow: how much it shines by night; wool: a soft, fuzzy skin; stars: a night sky for a skin; clear: a shell with things dry inside; soft: how far it gives when it is pressed or lands (1, rubber, unless it says). Tapped,
 * each answers in its own voice (sound.js) and throws off its own burst (fx.js: a shape, its colours, how many, how it
 * drifts: up > 0 floats, < 0 falls), hopping as high as hop. */
export const DESIGNS = [
  { id: '01-glow_polygon', label: 'Glow Polygon', glow: 0.6, voice: 'twinkle', fx: { shape: 'spark', colours: ['#7df0c4', '#ffffff', '#38c79a'], n: 13, up: 0.2 }, hop: 1.1 },
  { id: '02-pool_mosaic', soft: 0.35, label: 'Pool Mosaic', voice: 'chime', fx: { shape: 'drop', colours: ['#3f9fb0', '#ffffff', '#ff7a2a', '#ffd23a'], n: 15, up: -0.8 }, hop: 0.85 },
  { clear: true, id: '03-bottle_ship', soft: 0.15, label: 'Bottle Ship', unexpected: true, voice: 'rainbow', fx: { shape: 'bubble', colours: ['#ffffff', '#5cc7e6', '#b9813f'], n: 13, up: 0.4 }, hop: 0.7 },
  { id: '04-toy_brick', soft: 0.3, label: 'Toy Brick', voice: 'zap', fx: { shape: 'spark', colours: ['#ffd21f', '#e3392c', '#2b7de0'], n: 14, up: -0.7 }, hop: 1.0 },
  { id: '05-crochet_plush', label: 'Crochet Plush', wool: 0.9, voice: 'kiss', fx: { shape: 'heart', colours: ['#f0cf6a', '#f08a5a', '#7cc7bd'], n: 9, up: 0.4 }, hop: 0.75 },
  { id: '06-foil_balloon', label: 'Foil Balloon', voice: 'boing', fx: { shape: 'star', colours: ['#ff5cae', '#ffc23a', '#ffffff'], n: 13, up: 0.5 }, hop: 1.5 },
  { id: '07-yuzu_onsen', label: 'Yuzu Onsen', crest: true, voice: 'squeak', fx: { shape: 'drop', colours: ['#ffd05a', '#ffffff', '#9fd4dc'], n: 14, up: -0.9 }, hop: 0.8 },
  { id: '08-snorkel_diver', label: 'Snorkel Diver', crest: true, voice: 'bubbles', fx: { shape: 'bubble', colours: ['#c6f2fb', '#ffffff', '#2bb3c0'], n: 15, up: 0.55 }, hop: 0.9 },
  { clear: true, id: '09-melon_soda_float', label: 'Melon Soda Float', crest: true, voice: 'trill', fx: { shape: 'bubble', colours: ['#8df0a0', '#ffffff', '#e0263a'], n: 15, up: 0.6 }, hop: 0.9 },
  { id: '10-lavender_dino', label: 'Lavender Dino', crest: true, voice: 'roar', fx: { shape: 'petal', colours: ['#c3a4ec', '#ff8d7a', '#f4e08a'], n: 13, up: 0.1 }, hop: 1.0 },
  { id: '11-honeybee_drip', label: 'Honeybee Drip', crest: true, voice: 'moo', fx: { shape: 'drop', colours: ['#f5b32a', '#5b2a14', '#ffe08a'], n: 12, up: -0.6 }, hop: 1.2 },
  { id: '12-mini_astronaut', soft: 0.5, label: 'Mini Astronaut', unexpected: true, crest: true, voice: 'fanfare', fx: { shape: 'star', colours: ['#ffffff', '#2f6fe0', '#ff6a3a'], n: 13, up: 0.35 }, hop: 1.4 },
  { clear: true, id: '13-koi_pond_crystal', soft: 0.15, label: 'Koi Pond Crystal', unexpected: true, crest: true, voice: 'chime', fx: { shape: 'petal', colours: ['#f7b3cd', '#ffffff', '#5fb84a'], n: 13, up: 0.15 }, hop: 0.7 },
  { id: '14-starlight_aurora', label: 'Starlight Aurora', unexpected: true, crest: true, stars: true, voice: 'twinkle', fx: { shape: 'star', colours: ['#e8d08a', '#6fe0d0', '#9a7cf0'], n: 14, up: 0.3 }, hop: 1.0 },
  { id: '15-clockwork_musicbox', soft: 0.3, label: 'Clockwork Music Box', unexpected: true, voice: 'fanfare', fx: { shape: 'spark', colours: ['#d9b45a', '#fff4dc', '#8a6a2a'], n: 13, up: 0.1 }, hop: 0.8 },
];
/** The first duck of a visit: in the water up to its chin, a towel and a yuzu on its head. */
export const FIRST = 6;
/** The indices of the designs met every day, and of the ones that are a surprise. */
export const COMMON = DESIGNS.flatMap((d, i) => (d.unexpected ? [] : [i])), RARE = DESIGNS.flatMap((d, i) => (d.unexpected ? [i] : []));
/** The twenty-four designs before these, by their place in that list -> the one that took its place here: what a saved book
 * knew of them (logbook.js), and map 2, which still goes by them (src/sanctuary/designs.js). */
export const WAS = [6, 0, 5, 4, 3, 4, 5, 7, 10, 9, 14, 1, 14, 12, 6, 5, 2, 8, 13, 14, 3, 11, 1, 0];
/** The twelve recorded voices, in the order of the recordings (sound.js duck0 to duck11). */
export const VOICES = ['squeak', 'bubbles', 'boing', 'trill', 'zap', 'moo', 'kiss', 'twinkle', 'roar', 'chime', 'fanfare', 'rainbow'];
/** Pick a design index at random from seeded R: a surprise comes 1 time in 4. */
export function pickDesign(R) {
  const u = R() * 4;
  return u < 3 ? COMMON[Math.floor(u / 3 * COMMON.length)] : RARE[Math.floor((u - 3) * RARE.length)];
}
/** The design of a duck that arrives by itself (world.js): one not in the pools yet (here: a Set of designs), an
 * unexpected one 1 time in 4 while both kinds are missing; null once all fifteen are there, and the arrivals stop. */
export function arrivalDesign(R, here) {
  const classic = [], odd = [];
  DESIGNS.forEach((d, i) => { if (!here.has(i)) (d.unexpected ? odd : classic).push(i); });
  if (!classic.length && !odd.length) return null;
  const from = !classic.length || (odd.length && R() < 0.25) ? odd : classic;
  return from[Math.floor(R() * from.length)];
}
export const HATS = [
  { id: 'none', label: 'None' }, { id: 'party', label: 'Party hat' }, { id: 'tophat', label: 'Top hat' }, { id: 'crown', label: 'Crown' },
  { id: 'shades', label: 'Shades' }, { id: 'bowtie', label: 'Bow tie' }, { id: 'flower', label: 'Flower' }, { id: 'pirate', label: 'Pirate' },
  { id: 'propeller', label: 'Propeller', special: true },   // only a flyer wears it: it is what lets it fly
];
export const PROPELLER = HATS.findIndex((h) => h.id === 'propeller');
const ON_TOP = new Set(['party', 'tophat', 'crown', 'pirate', 'propeller']);
/** The hat a duck of design `colour` can wear of `hat`: none that sits on the crown over a crest (a towel, a cherry, a helmet). */
export const wearable = (colour, hat) => (DESIGNS[colour]?.crest && ON_TOP.has(HATS[hat]?.id) ? 0 : hat);
/** What a duck of design `colour` has on when it arrives: nothing two times in three, else something it can wear that no
 * other has on (worn: a Set of hats); in the propeller cap it is a flyer. */
export function arrivalHat(R, colour, worn) {
  if (R() * 3 >= 1) return 0;
  const free = HATS.flatMap((h, i) => (i && wearable(colour, i) && !worn.has(i) ? [i] : []));
  return free.length ? free[Math.floor(R() * free.length)] : 0;
}
/** The ducks' names, ours: a duck's number picks one (17 steps on each time, so forty ducks never share one). */
const NAMES = ['Puddle', 'Biscuit', 'Noodle', 'Pip', 'Waddles', 'Mango', 'Clementine', 'Pickle', 'Bean', 'Dot', 'Olive', 'Sunny',
  'Ziggy', 'Marlow', 'Basil', 'Juniper', 'Pudding', 'Toffee', 'Fig', 'Nutmeg', 'Pebble', 'Hazel', 'Moss', 'Wren', 'Admiral',
  'Sprout', 'Kiwi', 'Peanut', 'Maple', 'Sorbet', 'Doodle', 'Paddle', 'Ripple', 'Squeaks', 'Barnaby', 'Tofu', 'Lemon', 'Captain',
  'Gherkin', 'Plum', 'Crumpet', 'Rosie', 'Bramble', 'Nibbles', 'Fritz', 'Saffron', 'Dumpling', 'Twig'];
export const nameOf = (id) => NAMES[(id * 17) % NAMES.length];
/** The duck as a floater: three spheres (body, tail, head) fitted to the model (duck-shape.js), light, so it rides high. */
/** Where along the body its weight has to sit for it to float level: over the middle of the water it pushes away. */
export function levelAt(spheres, rho) {
  const under = (h) => spheres.map(([x, y, , r]) => { const d = Math.min(Math.max(h - y + r, 0), 2 * r); return [d * d * (3 * r - d) / 4, x]; });
  const all = spheres.reduce((v, [, , , r]) => v + r ** 3, 0) * rho; let lo = -1, hi = 1;
  for (let i = 0; i < 40; i++) { const h = (lo + hi) / 2; if (under(h).reduce((v, [q]) => v + q, 0) < all) lo = h; else hi = h; }
  const caps = under(hi); return { x: caps.reduce((v, [q, x]) => v + q * x, 0) / all, draft: hi };
}
const RHO = 0.32;
export const DUCK_FLOAT = { spheres: DUCK_SHAPE.spheres, com: [levelAt(DUCK_SHAPE.spheres, RHO).x, 0.03, 0], rho: RHO, mu: 0.35, e: 0.4 };
