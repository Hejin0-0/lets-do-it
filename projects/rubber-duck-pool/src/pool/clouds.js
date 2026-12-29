// The sky's clouds: eight made by tools/resort/clouds.py, each lit from six sides, packed by tools/book/clouds.js into two
// pictures (public/sky): a the light from the right, the left and above; b from below, the front and behind.
import { loadLayers } from './layers.js';

export const ATLAS = [2048, 1280];
/** name: [x, y, width] in the pictures, in pixels; every cell is half as high as it is wide */
export const CELLS = { tower: [0, 0, 1024], heap: [1024, 0, 1024], bank: [0, 512, 1024], anvil: [1024, 512, 1024],
  puff: [0, 1024, 512], pair: [512, 1024, 512], scrap: [1024, 1024, 512], streak: [1536, 1024, 512] };
/** Where they stand round the island, far ones first: [which, how far round (0.25: out to sea), its foot's height over the
 * horizon and its width, both over its distance, turned left to right]. All feet are at one height in the air, so a low
 * one is a far one: smaller, and slower to drift. */
export const RING = [
  ['streak', .205, .016, .26], ['streak', .315, .020, .30, 1], ['scrap', .060, .018, .20], ['streak', .465, .018, .28], ['bank', .640, .020, .30], ['streak', .800, .018, .26, 1], ['streak', .930, .022, .30],
  ['tower', .278, .034, .40], ['pair', .180, .040, .26], ['bank', .385, .036, .42, 1], ['heap', .100, .040, .40], ['anvil', .540, .040, .44], ['tower', .720, .040, .42, 1], ['heap', .870, .036, .44, 1],
  ['puff', .232, .100, .24], ['scrap', .335, .120, .28, 1], ['pair', .010, .110, .34], ['puff', .600, .110, .30, 1],
  ['bank', .135, .230, .70], ['heap', .430, .260, .74], ['anvil', .775, .240, .78, 1],
];
export const loadClouds = (device) => loadLayers(device, ['sky/clouds-a.webp', 'sky/clouds-b.webp'], ATLAS, 'rgba8unorm');
