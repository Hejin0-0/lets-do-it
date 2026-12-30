// While the pool loads it is drawn: a pencil finds the view one is about to have, a line at a time as the parts come in;
// colour floods the paper; and the paper opens onto the place itself, which stands exactly where it was drawn. The
// pictures (public/sketch) are the game's own opening views turned into pencil and watercolour (tools/book/paint.js).
// It has a canvas of its own over the pool's, on the same GPU device, and is taken away once the paper has opened.
import { frameView } from '@lid/diorama/view.js';
import { overview, shapeOf } from './title.js';

const WGSL = /* wgsl */`
struct U { R: vec2f, pic: vec2f, off: vec2f, pool: vec2f, pencil: f32, wash: f32, open: f32 };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var S: sampler;
@group(0) @binding(2) var P: texture_2d<f32>;
@group(0) @binding(3) var C: texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
fn h(q: vec2f) -> f32 { var p = fract(q * vec2f(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
fn n(p: vec2f) -> f32 { let i = floor(p); let g = fract(p); let f = g * g * (3.0 - 2.0 * g);
  return mix(mix(h(i), h(i + vec2f(1.0, 0.0)), f.x), mix(h(i + vec2f(0.0, 1.0)), h(i + vec2f(1.0, 1.0)), f.x), f.y); }
fn fbm(p: vec2f) -> f32 { return 0.5 * n(p) + 0.27 * n(p * 2.1) + 0.15 * n(p * 4.3) + 0.08 * n(p * 8.7); }
/** Wet paint spreading over the paper, t 0 to 1: above 0 where it has come, by how far. */
fn wet(p: vec2f, t: f32, from_: vec2f, seed: f32) -> f32 { let w = p / min(u.R.x, u.R.y); return t * 0.98 + 0.04 + 0.5 * smoothstep(0.8, 1.0, t) - fbm(w * 2.6 + seed) * 0.52 - fbm(w * 11.0 + seed) * 0.10 - 0.62 * length((p / u.R - from_) * vec2f(1.0, 0.8)); }
@fragment fn fs(@builtin(position) q: vec4f) -> @location(0) vec4f {
  let p = q.xy; let w = p / min(u.R.x, u.R.y);
  // the picture pic.y windows high, its middle off (window heights) from the window's; paper beyond
  let size = vec2f(u.pic.x, 1.0) * u.R.y * u.pic.y; let uv = (p - 0.5 * u.R - u.off * u.R.y) / size + 0.5;
  let rim = min(select(1.0, min(uv.x, 1.0 - uv.x) * u.pic.x, size.x < u.R.x - 1.0), select(1.0, min(uv.y, 1.0 - uv.y), size.y < u.R.y - 1.0));
  let on = smoothstep(0.004, 0.05, rim + (fbm(w * 14.0) - 0.5) * 0.05);
  let paper = vec3f(0.968, 0.953, 0.913) * (1.0 - 0.035 * n(w * 330.0) - 0.02 * n(w * 190.0) - 0.02 * fbm(w * 5.0));
  let line = mix(vec3f(1.0), textureSampleLevel(P, S, uv, 0.0).rgb, on); let paint = mix(vec3f(1.0), textureSampleLevel(C, S, uv, 0.0).rgb, on);
  // the pencil: strokes come up along their own slant, the middle first
  let slant = n(vec2f(dot(w, vec2f(0.8, 0.6)) * 150.0, dot(w, vec2f(-0.6, 0.8)) * 3.0)) * 0.30;
  let drawn = smoothstep(0.0, 0.10, u.pencil * 0.95 + 0.04 + 0.5 * smoothstep(0.8, 1.0, u.pencil) - fbm(w * 2.2 + 7.0) * 0.55 - slant - 0.30 * length(p / u.R - vec2f(0.42, 0.55)));
  var c = paper * mix(vec3f(1.0), line, drawn);
  // the colour: a wet edge with the pigment gathered in it, the paper darkened a little ahead of it
  let pool = ((u.pool - 0.5) * size + u.off * u.R.y) / u.R + 0.5;   // the colour starts in the water, and the paper opens there
  let d = wet(p, u.wash, pool, 3.0); let a = smoothstep(-0.004, 0.012, d);
  let e = exp(-abs(d - 0.012) * 46.0) * step(0.0, d) * (1.0 - u.wash * u.wash);
  c = mix(c * (1.0 - 0.07 * smoothstep(-0.10, 0.0, d) * (1.0 - a)), paper * pow(paint, vec3f(1.0 + 0.45 * e)) * (1.0 - 0.05 * e), a);
  // the place itself, the same way: the paint dissolves and it is there
  let o = wet(p, u.open, pool, 11.0); let gone = smoothstep(-0.012, 0.022, o);
  return vec4f(c, 1.0) * (1.0 - gone * step(0.0001, u.open));
}`;

/** How high (window heights) and how far from the middle a picture of this shape (its width over its height) lies, so that
 * it falls where the camera will stand in the window: the title's stands back in a squarer one (titleLook), the overview's
 * (door) is fitted to each (frameView). -> [height, [x, y]] */
export function pictureIn(shape, was, door) {
  if (!door) return [shape >= 1 ? 1 / Math.max(1, 1.55 / shape) : 1, [0, 0]];
  const a = frameView(overview(was), 1000 * was, 1000), b = frameView(overview(was), 1000 * shape, 1000), k = a.dist / b.dist;
  const mid = (f, r) => [f.shift[0] * r / 2, -f.shift[1] / 2], [x, y] = mid(a, was), [X, Y] = mid(b, shape);   // where the point looked at falls
  return [k, [X - x * k, Y - y * k]];
}
/** Where the pool's water lies in each picture (across, down). */
const WATER = { wide: [0.51, 0.29], tall: [0.33, 0.31], 'door-wide': [0.40, 0.34], 'door-tall': [0.51, 0.50] };
const PENCIL = 1.5, WASH = 1.2, OPEN = 1.2;   // seconds, at the least
/** canvas: the paper's; door: arriving through a door (straight to the overview) rather than on the title; dark: the clock
 * says night there, so the pencil opens straight onto it (the watercolour is of the day); calm(): reduced motion, no
 * drawing or flooding, only the finished pencil picture and then the place. A press or a key hurries it.
 * -> { progress(k): how much of the pool is in, 1 all of it and its first frame drawn; stop() } */
export function createSketch({ canvas, device, format, door = false, dark = false, calm, signal }) {
  const rect = () => [canvas.clientWidth, canvas.clientHeight], [w0, h0] = rect(), name = (door ? 'door-' : '') + shapeOf(w0 / h0), duck = canvas.parentNode?.querySelector('.sketch-duck');
  const ctx = canvas.getContext('webgpu'); ctx.configure({ device, format, alphaMode: 'premultiplied' });
  const module = device.createShaderModule({ code: WGSL }), pipe = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] } });
  const ubo = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), S = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const blank = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: blank }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]);
  const pic = { pencil: null, wash: null }, u = new Float32Array(12), owned = [blank];
  let bind = null, aspect = 1, came = 0, hurry = false, last = null, p = 0, c = 0, o = 0, over = false;
  let fits = 0, size = 1, off = [0, 0];
  const wire = () => { bind = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: S }, { binding: 2, resource: (pic.pencil || blank).createView() }, { binding: 3, resource: (pic.wash || blank).createView() }] }); };
  const fetchPic = async (k) => {
    const im = await createImageBitmap(await (await fetch(new URL(`sketch/${name}-${k}.webp`, document.baseURI), { signal })).blob()); if (over) return;
    const t = device.createTexture({ size: [im.width, im.height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    device.queue.copyExternalImageToTexture({ source: im }, { texture: t }, [im.width, im.height]); aspect = im.width / im.height; owned.push(t); pic[k] = t; wire();
  };
  const missing = {}, get = (k) => fetchPic(k).catch(() => { missing[k] = true; });   // a picture that does not come is not waited for: the paper opens without it
  get('pencil').then(() => (dark ? (missing.wash = true) : get('wash')));
  wire();
  function stop() {
    if (over) return;
    over = true; canvas.remove(); duck?.remove(); ctx.unconfigure(); ubo.destroy(); for (const t of owned) t.destroy();
    for (const t of ['pointerdown', 'keydown']) window.removeEventListener(t, press, true);
  }
  function press(e) {   // the player's first touch hurries the drawing; it is not a press on what is still under the paper
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || /^(Tab|Shift|F\d+)$/.test(e.key))) return;
    hurry = true; e.stopImmediatePropagation();
  }
  function frame(now) {
    if (over) return;
    const dt = Math.min(0.05, last === null ? 0 : (now - last) / 1000) * (hurry ? 4 : 1); last = now;
    if (pic.pencil || missing.pencil) duck?.classList.add('off');
    if (pic.pencil || missing.pencil) p = calm() ? 1 : Math.min(p + dt / PENCIL, 0.25 + 0.75 * came);
    const drawn = p >= 1 && came >= 1;
    if (drawn && calm()) return stop();
    if (drawn && pic.wash) c = Math.min(1, c + dt / WASH);
    if (drawn && (missing.wash || c >= 0.94)) o = Math.min(1, o + dt / OPEN);
    if (o >= 1) return stop();
    const dpr = Math.min(2, devicePixelRatio), [w, h] = rect().map((v) => Math.max(1, Math.round(v * dpr)));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (fits !== w / h + aspect) { fits = w / h + aspect; [size, off] = pictureIn(w / h, aspect, door); }
    u.set([w, h, aspect, size, ...off, ...WATER[name], p, c, o]); device.queue.writeBuffer(ubo, 0, u);
    const enc = device.createCommandEncoder(), pass = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
    pass.setPipeline(pipe); pass.setBindGroup(0, bind); pass.draw(3); pass.end(); device.queue.submit([enc.finish()]);
    canvas.style.background = 'none';   // the paper is drawn now, and will open
    requestAnimationFrame(frame);
  }
  for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, press, { capture: true, signal });
  signal.addEventListener('abort', stop); requestAnimationFrame(frame);
  return { progress(k) { came = Math.max(came, k); }, stop };
}
