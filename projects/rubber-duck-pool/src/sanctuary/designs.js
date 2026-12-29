// Map 2's ducks go by the twenty-four designs its scene was built with: a design's weight, voice and what calls it are kept
// by these ids. Map 1's own fifteen are in src/pool/ducks.js; PLAYED_BY says which of those each of these is now, for the
// logbook the two maps share.
import { WAS } from '../pool/ducks.js';
export const DESIGNS = [
  { id: '01-classic', label: 'Classic', voice: 'squeak', fx: { shape: 'drop', colours: ['#ffd84a', '#ffffff'], n: 14, up: -1 }, hop: 0.9 },
  { id: '02-mint', label: 'Mint', voice: 'bubbles', fx: { shape: 'bubble', colours: ['#c6f7e6', '#ffffff'], n: 12, up: 0.5 }, hop: 0.8 },
  { id: '03-cherry', label: 'Cherry', voice: 'boing', fx: { shape: 'drop', colours: ['#e8304a', '#5aa83a'], n: 12, up: -1 }, hop: 1.3 },
  { id: '04-daisy', label: 'Daisy', voice: 'trill', fx: { shape: 'petal', colours: ['#ffffff', '#ffd84a'], n: 14, up: 0.15 }, hop: 0.8 },
  { id: '05-lightning', label: 'Lightning', voice: 'zap', fx: { shape: 'bolt', colours: ['#fff35a', '#8fd8ff'], n: 10, up: 0 }, hop: 1.5 },
  { id: '06-cow', label: 'Cow', voice: 'moo', fx: { shape: 'drop', colours: ['#ffffff', '#262626'], n: 12, up: -1 }, hop: 0.5 },
  { id: '07-heart', label: 'Heart', voice: 'kiss', fx: { shape: 'heart', colours: ['#ff5c8a', '#ffa2c4'], n: 9, up: 0.45 }, hop: 0.9 },
  { id: '08-stars', label: 'Stars', voice: 'twinkle', fx: { shape: 'star', colours: ['#ffe066', '#ffffff'], n: 12, up: 0.2 }, hop: 1.0 },
  { id: '09-tiger', label: 'Tiger', voice: 'roar', fx: { shape: 'bolt', colours: ['#ff8a1e', '#1e1e1e'], n: 10, up: -0.5 }, hop: 0.7 },
  { id: '10-lavender', label: 'Lavender', voice: 'chime', fx: { shape: 'petal', colours: ['#c8a8f0', '#8a62c8'], n: 14, up: 0.1 }, hop: 0.8 },
  { id: '11-crown', label: 'Crown', crown: true, voice: 'fanfare', fx: { shape: 'star', colours: ['#ffc83a', '#fff2b0'], n: 14, up: 0.3 }, hop: 1.1 },
  { id: '12-prism', label: 'Prism', voice: 'rainbow', fx: { shape: 'drop', colours: ['#ff4a4a', '#ffa52a', '#ffe94a', '#5ad15a', '#4aa8ff', '#a45aff'], n: 18, up: 0.05 }, hop: 1.0 },
  { id: '13-teapot', label: 'Teapot', unexpected: true, voice: 'chime', fx: { shape: 'bubble', colours: ['#f6f2e8', '#e6941a', '#2b5bb8'], n: 12, up: 0.45 }, hop: 0.75 },
  { id: '14-terrarium', label: 'Terrarium', unexpected: true, voice: 'trill', fx: { shape: 'petal', colours: ['#68b830', '#ffffff', '#ffba14'], n: 14, up: 0.2 }, hop: 0.7 },
  { id: '15-citrus', label: 'Citrus', unexpected: true, voice: 'boing', fx: { shape: 'drop', colours: ['#ff7a08', '#fff0be', '#429e28'], n: 14, up: -0.9 }, hop: 1.25 },
  { id: '16-cloud', label: 'Cloud', unexpected: true, voice: 'zap', fx: { shape: 'bolt', colours: ['#ffb814', '#48a4f4', '#ffffff'], n: 12, up: -0.35 }, hop: 1.35 },
  { id: '17-bookbinder', label: 'Bookbinder', unexpected: true, voice: 'fanfare', fx: { shape: 'star', colours: ['#e89c20', '#ead6b3', '#7a1818'], n: 12, up: 0.25 }, hop: 0.85 },
  { id: '18-ramen', label: 'Ramen', unexpected: true, voice: 'squeak', fx: { shape: 'bubble', colours: ['#f4c668', '#ff5a14', '#fff5e4'], n: 13, up: 0.4 }, hop: 0.95 },
  { id: '19-moon', label: 'Moon', unexpected: true, voice: 'twinkle', fx: { shape: 'star', colours: ['#f5eee6', '#a890c8', '#e8a024'], n: 14, up: 0.35 }, hop: 1.4 },
  { id: '20-radio', label: 'Radio', unexpected: true, voice: 'roar', fx: { shape: 'bolt', colours: ['#e89c20', '#e4ca9c', '#383028'], n: 11, up: 0.1 }, hop: 1.0 },
  { id: '21-magnet', label: 'Magnet', unexpected: true, voice: 'zap', fx: { shape: 'spark', colours: ['#e01818', '#d4d8dc', '#c85018'], n: 14, up: 0.05 }, hop: 1.2 },
  { id: '22-snow-globe', label: 'Snow Globe', unexpected: true, voice: 'rainbow', fx: { shape: 'star', colours: ['#ffffff', '#a6dcff', '#286e38'], n: 15, up: -0.25 }, hop: 0.8 },
  { id: '23-mosaic', label: 'Mosaic', unexpected: true, voice: 'bubbles', fx: { shape: 'drop', colours: ['#1a4ab8', '#f0e6d2', '#48a4f4'], n: 15, up: -0.8 }, hop: 1.05 },
  { id: '24-lantern', label: 'Lantern', unexpected: true, voice: 'kiss', fx: { shape: 'bubble', colours: ['#fff2a6', '#2eaeff', '#0e2878'], n: 13, up: 0.55 }, hop: 0.9 },
];
/** An index here -> the index of the pool's design that plays it (src/pool/ducks.js). */
export const PLAYED_BY = WAS;
