// The light that comes round corners: a grid of points over the island, baked by tracing paths from each (tools/resort/light.mjs).
// A point holds how much of the sky it sees and which way (the mean and three slopes), and how much of the sun's light the things
// round it throw at it, red, green and blue, as it follows from where the sun stands (again a mean and three slopes): so one
// baked file serves every hour. The shade under the arcade is dark because no sky is seen there, the walk's red floor warms the
// wall above it, and the lawn greens a white post's foot.
export const LIGHT = Object.freeze({ lo: [-6.6, 0.7, -7.0], step: 0.2, n: [84, 18, 77] });
const { lo, step, n: N } = LIGHT, f = (v) => v.toFixed(4), v3 = (a) => `vec3f(${a.map(f).join(', ')})`;
export const LIGHT_BYTES = N[0] * N[1] * N[2] * 4 * 8;

/** The baked file as the picture the shaders read: the four kinds of numbers one behind another along z. */
export async function loadLight(device) {
  const r = await fetch(new URL('props/light.bin', document.baseURI));
  if (!r.ok) throw new Error(`props/light.bin: ${r.status}`);
  let bin = await r.arrayBuffer();
  if (bin.byteLength !== LIGHT_BYTES) bin = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();   // a build sends it gzipped (vite.config.js)
  const size = [N[0], N[1], N[2] * 4], texture = device.createTexture({ size, dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, bin, { bytesPerRow: N[0] * 8, rowsPerImage: N[1] }, size);
  return texture;
}

/** WGSL: lightHere(wp, n) looks the grid up a step off the surface and keeps what it finds for skySeen(d), the share of the sky
 * about a direction, and thrown(n), the light thrown at a face, which the backdrop's ambient and env use. */
export const LIGHT_WGSL = /* wgsl */ `
var<private> SKY_SEEN: vec4f = vec4f(1.0, 0.0, 0.0, 0.0);
var<private> THROWN: vec3f = vec3f(0.0);
fn lightGrid(q: vec3f, k: f32) -> vec4f { return textureSampleLevel(volTex, linS, vec3f(q.xy, (q.z + k) * 0.25), 0.0); }
fn lookUpLight(p: vec3f, n: vec3f) {
  let size = ${v3(N.map((c) => c * step))};
  let raw = (p + n * ${f(step * 0.6)} - ${v3(lo.map((v) => v - step / 2))}) / size;
  let half = ${v3(N.map((c) => 0.5 / c))};
  let e = min(min(raw.x, 1.0 - raw.x) * size.x, min(raw.z, 1.0 - raw.z) * size.z);
  let k = smoothstep(0.0, 1.2, e) * smoothstep(0.0, 0.6, (1.0 - raw.y) * size.y);
  if (k <= 0.0) { return; }
  let q = clamp(raw, half, vec3f(1.0) - half);
  let s = vec4f(1.0, U.sunL.xyz);
  SKY_SEEN = mix(vec4f(1.0, 0.0, 0.0, 0.0), lightGrid(q, 0.0), k);
  let once = max(vec3f(dot(lightGrid(q, 1.0), s), dot(lightGrid(q, 2.0), s), dot(lightGrid(q, 3.0), s)), vec3f(0.0)) * k;
  THROWN = mix(vec3f(dot(once, vec3f(0.2126, 0.7152, 0.0722))), once, 0.6) * 1.75;   // thrown on from wall to wall it grows and loses its colour
}
fn skySeen(d: vec3f) -> f32 { return clamp(SKY_SEEN.x + dot(SKY_SEEN.yzw, d) * 0.6667, 0.0, 1.0); }
fn thrown(n: vec3f) -> vec3f {
  let shut = 1.0 - SKY_SEEN.x;
  return THROWN * clamp((1.0 - skySeen(n)) / max(shut, 0.08), 0.0, 2.0);
}
`;
