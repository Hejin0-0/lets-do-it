// The ducks' runtime assets (public/flock, made by npm run assets:ducks): every design's own mesh, its solid parts and its
// see-through ones apart, and its two pictures (ducks.js DESIGNS' order: colour and metal, then normal and roughness)
// as one texture array with mipmaps. Fetched next to the page, so the build works under any path (/p/rubber-duck-pool/).
import { DUCK_SHAPE } from './duck-shape.js';
import { DESIGNS } from './ducks.js';
import { loadLayers } from './layers.js';
import { unpack } from './weave.js';

/** device, size (of the pictures) -> { solid, clear: { vert: Uint8Array, index: Uint32Array }, texture: GPUTexture (2d-array) } */
export async function loadDuckAssets(device, size = 1024) {
  const get = async () => { const r = await fetch(new URL('flock/flock.bin', document.baseURI)); if (!r.ok) throw new Error(`flock/flock.bin: ${r.status}`); return r.arrayBuffer(); };
  const { stride, vertices: [v0, v1], indices: [i0, i1] } = DUCK_SHAPE, at = (v0 + v1) * stride;
  const [sent, texture] = await Promise.all([get(), loadLayers(device, DESIGNS.flatMap((d) => [`flock/${d.id}.webp`, `flock/${d.id}-skin.webp`]), [size, size], 'rgba8unorm', { straight: true })]);
  const bin = await unpack(sent, { vertices: v0 + v1, stride, indices: i0 + i1 });
  if (bin.byteLength !== at + (i0 + i1) * 4) throw new Error('flock/flock.bin does not match duck-shape.js: run npm run assets:ducks');
  return { texture, solid: { vert: new Uint8Array(bin, 0, v0 * stride), index: new Uint32Array(bin, at, i0) },
    clear: { vert: new Uint8Array(bin, v0 * stride, v1 * stride), index: new Uint32Array(bin, at + i0 * 4, i1) } };
}
