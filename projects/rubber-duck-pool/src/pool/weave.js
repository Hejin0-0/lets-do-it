// Meshes on their way to the page. A file of vertices (position float32 x3, then bytes) and uint32 indices gzips badly as it
// lies: two neighbours differ by little, but not in the same bytes. Woven, every number is the step from the one before it,
// its bytes apart from one another (all the low ones, then all the next): a third of the size. vite.config.js weaves at a
// build; the dev server and the tests read the files as they are.
const FINE = 65536;   // positions to 1/65536 of a unit (0.03 mm)

const length = ({ vertices, stride, indices }) => vertices * (stride - 3) + indices * 3;
/** Whether these bytes are woven, by their number. */
export const isWoven = (bin, shape) => bin.byteLength === length(shape);

/** bin (an ArrayBuffer) of { vertices, stride, indices } -> Uint8Array. A number and its steps fit 24 bits. */
export function weave(bin, shape) {
  const { vertices: nv, stride, indices: ni } = shape, D = new DataView(bin), B = new Uint8Array(bin), out = new Uint8Array(length(shape));
  let at = 0;
  const wide = (n, read) => {
    for (let i = 0, was = 0; i < n; i++) { const v = read(i), d = v - was, z = (d << 1) ^ (d >> 31); was = v; if (z >>> 24) throw new Error('weave: a step wider than 24 bits'); out[at + i] = z; out[at + n + i] = z >>> 8; out[at + 2 * n + i] = z >>> 16; }
    at += 3 * n;
  };
  for (let k = 0; k < 3; k++) wide(nv, (q) => Math.round(D.getFloat32(q * stride + 4 * k, true) * FINE));
  for (let k = 12; k < stride; k++) { for (let q = 0, was = 0; q < nv; q++) { const v = B[q * stride + k]; out[at++] = v - was; was = v; } }
  wide(ni, (i) => D.getUint32(nv * stride + 4 * i, true));
  return out;
}
/** What weave gave (an ArrayBuffer) -> the file it was given, its positions rounded. */
export function unweave(bin, { vertices: nv, stride, indices: ni }) {
  const W = new Uint8Array(bin), out = new ArrayBuffer(nv * stride + ni * 4), D = new DataView(out), B = new Uint8Array(out);
  let at = 0;
  const wide = (n, write) => {
    for (let i = 0, v = 0; i < n; i++) { const z = W[at + i] | (W[at + n + i] << 8) | (W[at + 2 * n + i] << 16); v += (z >>> 1) ^ -(z & 1); write(i, v); }
    at += 3 * n;
  };
  for (let k = 0; k < 3; k++) wide(nv, (q, v) => D.setFloat32(q * stride + 4 * k, v / FINE, true));
  for (let k = 12; k < stride; k++) for (let q = 0, v = 0; q < nv; q++) B[q * stride + k] = v = (v + W[at++]) & 255;
  const I = new Uint32Array(out, nv * stride, ni); wide(ni, (i, v) => { I[i] = v; });
  return out;
}

/** The bytes as fetched: inflated if they come gzipped. Read as gzip only when their number says they are not the file itself. */
export async function unpack(bin, shape) {
  const raw = (b) => b.byteLength === shape.vertices * shape.stride + shape.indices * 4;
  if (raw(bin)) return bin;
  const u = new Uint8Array(bin, 0, 2);
  if (u[0] === 0x1f && u[1] === 0x8b) bin = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return isWoven(bin, shape) ? unweave(bin, shape) : bin;
}
