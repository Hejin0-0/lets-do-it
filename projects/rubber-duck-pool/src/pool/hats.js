// What the ducks wear: seven things and the flyer's propeller cap (tools/resort/hats.py), made about the middle of a head
// of radius R and drawn in the props' stuffs (renderer.js vsHat, fsProp), instanced, only for the ducks that wear them. Each
// design's own head (duck-shape.js) moves and grows them to fit. The propeller's blades are a model apart, to spin.
import { A } from '@lid/diorama/parts.js';
import { DESIGNS, HATS } from './ducks.js';
import { DUCK_SHAPE } from './duck-shape.js';
import { RESORT_SHAPES } from './resort-shapes.js';

const R = 0.0525, STEM = [0.20, 0.0705];   // hats.py's: the head, and how the cap leans back and how far up its stem the blades turn
const modelOf = (id) => RESORT_SHAPES.models[`hat_${id}`];
let next = 0;
const rangeOf = (id) => { const indexCount = modelOf(id).indices, firstIndex = next; next += indexCount; return { id, firstIndex, indexCount }; };
/** Where each of HATS, and the blades, lies in hatMesh's index. */
export const HAT_RANGES = HATS.map(({ id }) => (id === 'none' ? { id, firstIndex: 0, indexCount: 0 } : rangeOf(id))), BLADES = rangeOf('blades');
/** They and nothing else as one mesh, ten floats a vertex (props.js decodeProps), from the props' models as loaded. */
export function hatMesh(models) {
  const ms = [...HATS.slice(1), BLADES].map(({ id }) => models[`hat_${id}`]);
  const vert = new Float32Array(ms.reduce((n, m) => n + m.vertices, 0) * 10), index = new Uint32Array(next);
  let v = 0, i = 0;
  for (const m of ms) {
    vert.set(m.V.subarray(m.vertex * 10, (m.vertex + m.vertices) * 10), v * 10);
    for (let k = 0; k < m.indices; k++) index[i++] = m.I[m.index + k] + v;
    v += m.vertices;
  }
  return { vert, index };
}
const HEADS = DESIGNS.map(({ id }) => { const [x, y, r] = DUCK_SHAPE.designs[id].head; return A.mul(A.t(x, y, 0), A.s(r / R)); });
/** Where the hat of a duck of design `colour` goes whose body is at m, and the blades on the cap there, turned by spin. */
export const headTransform = (m, colour) => A.mul(m, HEADS[colour]);
export const bladeTransform = (h, spin = 0) => A.mul(h, A.rz(STEM[0]), A.t(0, STEM[1], 0), A.ry(spin));
