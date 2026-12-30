// The pool house's inside, after the owner's sheets: where its walls, its four stations and their moving parts are. The
// models (tools/resort/house.py), what the stations do (house.js) and the pointer's boxes (house-menu.js) all read it here.
// Lengths in units (two metres) from the middle of the house's slab: x to the right as one looks in at the door, y up,
// z out of the door. A station has its own lengths from its foot, turned by yaw.
import { P } from './layout.js';

export const HOUSE = {
  at: [6.55, P.TER - 0.02, -2.6], floor: 0.112,
  x: 0.72, back: -0.55, front: 0.67, top: 1.19,   // the side walls' faces, the back wall's, the front's outside, the walls' height
  window: { y: 0.75, r: 0.2 },                    // in the left wall, over the valves: it looks out on the pool
  door: { hinge: [-0.225, 0.62], w: 0.45, h: 0.825 },
  rug: [-0.02, 0.112, 0.16],                      // where the duck that came along sits
  shelf: { x: 0.655, y: 0.655, z: [-0.26, -0.13, 0, 0.13, 0.26] },   // the finished bottles' places
  stations: {
    tan: { at: [-0.13, 0.112, -0.375], yaw: 0 },
    valves: { at: [-0.72, 0.112, 0], yaw: Math.PI / 2 },
    pump: { at: [0.55, 0.112, 0.02], yaw: -Math.PI / 2 },
    blend: { at: [0.46, 0.112, -0.43], yaw: 0 },
  },
};
/** The tanning capsule: a barrel lying along x, its section an ellipse; the lid turns about its back edge. */
export const TAN = { cy: 0.15, ry: 0.112, rz: 0.14, L: 0.183, from: 8, to: 140, hinge: [0.222, -0.1072], bed: 0.118,
  dial: { at: [0.1, 0.139, 0.166], tilt: -0.62, r: 0.031 }, stool: [-0.366, -0.045], stoolTop: 0.2, spots: { shades: [-0.080, -0.006], sun: [0, 0.004], star: [0.086, 0.004] } };
/** The valve panel: two wheels, a lever, the gauge and the bubbling glass, all facing out of the wall. */
export const VALVES = { red: [-0.165, 0.215, 0.146], mint: [-0.02, 0.235, 0.146], lever: [0.075, 0.165, 0.112], gauge: [0.075, 0.3, 0.121], glass: { x: 0.165, z: 0.085, y: [0.165, 0.335], r: 0.027 } };
/** The pump's bench: the pedal on the floor before it, the gauge and the nozzle on it. */
export const PUMP_BENCH = { top: 0.25, pedal: [-0.15, 0.022, 0.176], gauge: [-0.17, 0.324, -0.012], gaugeTilt: -0.3, duck: [0.05, 0.25, 0.02], nozzle: [0.05, 0.287, -0.034] };
/** The blender's table: the jug, its lid and switch, and what there is to put in. */
export const BLEND = { top: 0.225, jug: [-0.1, 0.0], floor: 0.297, height: 0.112, r: [0.03, 0.041], lid: 0.415, knob: [-0.1, 0.253, 0.047], shelf: 0.335,
  jars: { shell: [0.0, 0.335, -0.066], star: [0.068, 0.335, -0.066], gem: [0.136, 0.335, -0.066], fruit: [0.098, 0.225, 0.042] } };
/** What rests on what in there, for the shade where they touch (renderer.js): [x, y, z, half its width, half its depth, how far it is
 * rounded out from that], and with a rounding under 0 what stands over the place and keeps the light from it. The house's lengths. */
export const RESTS = Object.entries({
  tan: [...[-1, 1].flatMap((i) => [-1, 1].flatMap((k) => [[i * 0.130, 0, k * 0.080, 0.022, 0.028, 0.003], [TAN.stool[0] + i * 0.118, 0, TAN.stool[1] + k * 0.043, 0, 0, 0.008]])), [0, 0, 0, 0.19, 0.12, -1], [TAN.stool[0], 0, TAN.stool[1], 0.12, 0.04, -1]],
  valves: [VALVES.red[0], VALVES.glass.x].map((x) => [x, 0, 0.085, 0, 0, 0.037]),
  pump: [[PUMP_BENCH.gauge[0], 0.25, -0.024, 0.068, 0.036, 0.003], [0.195, 0.25, -0.092, 0.060, 0.029, 0.003], [0.205, 0.25, 0.070, 0.042, 0.030, 0.006], [PUMP_BENCH.pedal[0], 0, 0.226, 0.047, 0.072, 0.004],
    ...[-1, 1].flatMap((i) => [-1, 1].map((k) => [i * 0.245, 0, k * 0.120, 0.018, 0.018, 0.003])), [0, 0, 0, 0.26, 0.14, -1], [0.100, 0.070, 0, 0.098, 0.073, 0.003], [-0.135, 0.070, -0.035, 0.064, 0.059, 0.002], [0, 0.070, 0, 0.25, 0.13, -1]],
  blend: [[...BLEND.jug, 0.050], [0.098, 0.042, 0.026], [-0.022, -0.070, 0.012], [0.018, -0.070, 0.012], [0.054, -0.070, 0.012], [0.150, -0.070, 0.012], [-0.058, 0.090, 0.012], [0.170, 0.088, 0.010]].map(([x, z, r]) => [x, BLEND.top, z, 0, 0, r])
    .concat([-0.040, 0.176].map((x) => [x, BLEND.top, -0.080, 0.005, 0.023, 0.002]), [0.0, 0.068, 0.136].map((x) => [x, BLEND.shelf, -0.066, 0, 0, 0.025]), [[0.068, BLEND.top, -0.066, 0.11, 0.028, -1], [-0.075, 0.066, 0, 0.074, 0.064, 0.002], [0.060, 0.066, 0.010, 0, 0, 0.027], [0.130, 0.066, 0.015, 0, 0, 0.025], [0, 0.066, 0, 0.18, 0.10, -1], [0, 0, 0, 0.18, 0.10, -1]],
      [-1, 1].flatMap((i) => [-1, 1].map((k) => [i * 0.1745, 0, k * 0.087, 0.015, 0.015, 0.003]))),
}).flatMap(([name, list]) => {
  const { at, yaw } = HOUSE.stations[name], c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));   // (they stand square to the walls)
  return list.map(([x, y, z, w, d, r]) => [at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z, c ? w : d, c ? d : w, r]);
});
/** The timer's hand: seconds to its turn about the dial, 0 up and to the left, 10 up and to the right. */
export const DIAL_MAX = 10, dialTurn = (s) => (0.75 - 1.5 * s / DIAL_MAX) * Math.PI;
/** A gauge's hand, from empty (0) to full (1). */
export const gaugeTurn = (k) => (0.72 - 1.44 * k) * Math.PI;
/** Where the tan is right on the dial (seconds), and the pump's needle on its gauge. */
export const TANNED = [3.5, 7], PUMPED = [0.62, 0.82];
