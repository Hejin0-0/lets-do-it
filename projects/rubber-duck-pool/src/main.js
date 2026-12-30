// Rubber Duck Pool — the host: the WebGPU device and canvas, the frame loop, the test hook, and the card shown
// when there is no WebGPU. The pool itself (src/pool) is a module: mount(ctx) -> { unmount() }.
import './style.css';
import { Loop } from '@lid/loop';
import * as pool from './pool/index.js';
import { createSketch } from './pool/sketch.js';
import { createSettings } from './pool/settings.js';
import { parsePortalQuery } from './sanctuary/portal-link.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#gl'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
const stage = { el: { extra: $('#extra') }, reduced };
const controller = new AbortController(), loops = [];
controller.signal.addEventListener('abort', () => loops.forEach((l) => l.stop()));

function fail(why, e) {   // nothing is drawn rather than a lesser imitation
  if (controller.signal.aborted) return;
  controller.abort();
  stage.el.extra.hidden = true; $('#sketch')?.remove(); $('.sketch-duck')?.remove();
  $('#fallback-why').textContent = why;
  $('#fallback-reason').textContent = e ? e.message || String(e) : '';
  $('#fallback').hidden = false;
  canvas.style.visibility = 'hidden';
  if (e) console.error(e);
}

async function start() {
  document.title = pool.meta.name;
  stage.el.extra.innerHTML = pool.extra;
  if (!navigator.gpu) return fail('This browser does not offer WebGPU (navigator.gpu is missing).');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return fail('WebGPU is present, but no compatible GPU adapter was offered.');
  const device = await adapter.requestDevice();
  device.lost.then((info) => { if (info.reason !== 'destroyed') fail('The GPU device was lost.', new Error(info.message)); });
  const context = canvas.getContext('webgpu'), format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  if (controller.signal.aborted) return;
  const door = parsePortalQuery(globalThis.location?.search || ''), arrived = door.hour !== null;   // come through a door from another place: straight in, no title
  let gentle = false;
  try { gentle = createSettings(window.localStorage).get('move') === 'Gentle'; } catch { /* storage blocked: the default */ }
  const sketch = createSketch({ canvas: $('#sketch'), device, format, door: arrived, dark: arrived && (door.hour < 7 || door.hour > 17.5), calm: () => gentle || reduced.matches, signal: controller.signal });
  await pool.mount({
    arrived, progress: sketch.progress,
    canvas, gpu: { device, context, format }, signal: controller.signal, stage,
    /** Run tick(dt, t) every frame (dt clamped to 0.1 s). */
    frames(tick) {
      const l = new Loop((dt, t) => { try { tick(dt, t); } catch (e) { fail('Something went wrong while drawing a frame:', e); } }, () => {}, 0.1);
      if (controller.signal.aborted) return l;
      loops.push(l); l.start(); return l;
    },
    hook(api) {
      window.__pool = api;
      if (door.hour !== null) api.hour?.(door.hour);
      if (door.muted !== null) api.sound?.(!door.muted);
    },
  });
}
start().catch((e) => fail('Something went wrong while starting the renderer:', e));
