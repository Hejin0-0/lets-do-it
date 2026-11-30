// Data for the atelier's paint: colours, papers and brush tips. Plain values, read by wash-sim.js.

// A pigment is a per-channel absorbance (Beer-Lambert in display RGB): a layer of strength 1 lets through exactly the
// swatch colour, and layers add their absorbance, so overlapping colours multiply like glazes (yellow + blue = green).
const absorbFromHex = (hex) => [1, 3, 5].map((i) => -Math.log(Math.max(0.03, parseInt(hex.slice(i, i + 2), 16) / 255)));
const pigment = (name, hex) => ({ name, hex, pigment: { absorb: absorbFromHex(hex) } });

// [3] is a red and [5] a deep blue: the demo hook paints with those two.
export const PALETTE = [
  pigment('Primrose', '#f3cc2c'),
  pigment('Marigold', '#ec9426'),
  pigment('Ember', '#d9532e'),
  pigment('Rosehip', '#c42a52'),
  pigment('Plum', '#7b3b7c'),
  pigment('Deep Marine', '#22409a'),
  pigment('Lagoon', '#1f86aa'),
  pigment('Sky Wash', '#73a9d6'),
  pigment('Fern', '#3f8a3c'),
  pigment('Olive Moss', '#6f7a2e'),
  pigment('Clay', '#b4733c'),
  pigment('Bark', '#5d3d27'),
  pigment('Coral', '#ea7c6b'),
  pigment('Slate', '#4c5762'),
  pigment('Ink Black', '#211f22'),
];

// tooth: grain size in canvas pixels; depth: how much the grain shows and steers pigment; fiber: share of long,
// stretched fibres in the height; tint: paper colour (0..1 RGB).
export const PAPERS = [
  { name: 'Rag Cotton', tooth: 5, depth: 0.55, fiber: 0.25, tint: [0.985, 0.972, 0.94] },
  { name: 'Rough Mill', tooth: 9, depth: 0.9, fiber: 0.15, tint: [0.975, 0.962, 0.93] },
  { name: 'Satin', tooth: 3, depth: 0.22, fiber: 0.1, tint: [0.99, 0.985, 0.97] },
  { name: 'Rice Fiber', tooth: 4, depth: 0.45, fiber: 0.8, tint: [0.97, 0.958, 0.915] },
  { name: 'Kraft Tone', tooth: 6, depth: 0.6, fiber: 0.4, tint: [0.9, 0.84, 0.74] },
];

// tip: disc | band | bristle | blot | spray. r: radius as a share of the canvas height at size 1. wet: water it lays
// down (x the water slider). carry: pigment it lays down (x the load slider). direct: share of that pigment pressed
// straight into the paper instead of floating in the water. soft: soft edge share. spacing: dab step / radius.
// press: how much pen pressure changes the width. taper: how much speed thins it. aspect: band length / width.
// hairs: bristle count. skip: share of hairs that leave a gap. hills: 1 = touches only the paper's raised grain.
export const BRUSHES = [
  { id: 'round', name: 'Round', hint: 'Soft pointed round for everyday wet strokes', tip: 'disc', r: 0.09, wet: 1, carry: 1, direct: 0, soft: 0.45, spacing: 0.22, press: 0.6, taper: 0.25 },
  { id: 'detail', name: 'Liner', hint: 'Small and crisp for fine lines', tip: 'disc', r: 0.028, wet: 0.55, carry: 1.3, direct: 0.35, soft: 0.25, spacing: 0.3, press: 0.7, taper: 0.4 },
  { id: 'flat', name: 'Chisel Flat', hint: 'Square edge for even bands', tip: 'band', r: 0.075, aspect: 0.28, wet: 0.95, carry: 1, direct: 0.05, soft: 0.18, spacing: 0.2, press: 0.3, taper: 0.1 },
  { id: 'hake', name: 'Wide Hake', hint: 'Broad, very wet sweeps for skies', tip: 'band', r: 0.15, aspect: 0.2, wet: 1.3, carry: 0.55, direct: 0, soft: 0.35, spacing: 0.18, press: 0.2, taper: 0.05 },
  { id: 'mop', name: 'Soft Mop', hint: 'Holds lots of water for wet-in-wet blooms', tip: 'disc', r: 0.13, wet: 1.45, carry: 0.9, direct: 0, soft: 0.7, spacing: 0.2, press: 0.4, taper: 0.1 },
  { id: 'dry', name: 'Dry Bristle', hint: 'Little water, catches only the paper grain', tip: 'bristle', r: 0.07, aspect: 0.3, hairs: 14, skip: 0.3, hills: 1, wet: 0.12, carry: 1.2, direct: 0.8, soft: 0.2, spacing: 0.18, press: 0.4, taper: 0.1 },
  { id: 'fan', name: 'Fan', hint: 'Splayed hairs for grass and foliage', tip: 'bristle', r: 0.1, aspect: 0.12, hairs: 9, skip: 0.15, hills: 0.3, wet: 0.5, carry: 0.9, direct: 0.4, soft: 0.3, spacing: 0.15, press: 0.3, taper: 0.1 },
  { id: 'sponge', name: 'Sea Sponge', hint: 'Mottled, open dabs', tip: 'blot', r: 0.1, wet: 0.7, carry: 1, direct: 0.3, soft: 0.3, spacing: 0.6, press: 0.3, taper: 0 },
  { id: 'spatter', name: 'Flick', hint: 'Throws a spray of droplets', tip: 'spray', r: 0.1, wet: 0.8, carry: 1.2, direct: 0.2, soft: 0.3, spacing: 0.5, press: 0.3, taper: 0 },
  { id: 'sumi', name: 'Ink Point', hint: 'Tapers with speed and pressure, dark and fluid', tip: 'disc', r: 0.06, wet: 0.7, carry: 2, direct: 0.45, soft: 0.2, spacing: 0.15, press: 1, taper: 0.9 },
];

// The pen tool's own tip: a thin, sharp, nearly dry line.
export const PEN = { id: 'pen', tip: 'disc', r: 0.012, wet: 0.08, carry: 2.2, direct: 0.85, soft: 0.2, spacing: 0.35, press: 0.6, taper: 0.3 };

// A brush value for setBrush: a frozen copy, so a card's preset can't be changed through it.
export const makeBrush = (preset) => Object.freeze({ ...preset });
