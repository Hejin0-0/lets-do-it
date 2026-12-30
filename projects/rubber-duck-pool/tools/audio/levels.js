// How loud each small sound (sound.js HEARD) and each voice of the water stands beside the scene, near where it is heard:
// rendered through the page's own engine. Per sound: its loudest twentieth of a second (dB), its peak, and dB over the scene.
//   node packages/dev-kit/probe.mjs --serve <dist> --webgpu --wait 5000 --eval "$(cat projects/rubber-duck-pool/tools/audio/levels.js)"
(async () => {
  const h = window.__pool, SR = 44100, HEARD = h.heard, dec = new Map();
  h.pause(true);
  const load = async (url, cx) => { if (!dec.has(url)) dec.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => cx.decodeAudioData(b))); return dec.get(url); };
  let a = 7; const seeded = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }; Math.random = seeded;
  async function render(sec, eye, at, events, scene = {}) {
    a = 7; const ctx = new OfflineAudioContext(2, SR * sec, SR), s = h.createSound(() => ctx, load), sc = { hour: 12, eye, at, ...scene };
    s.set(true); await s.ready; s.frame([], sc);
    for (let k = 1; k < sec * 10 - 1; k++) { const t = k / 10; ctx.suspend(t).then(() => { s.frame(events.filter((e) => Math.abs(e.t - t) < 0.049), sc); ctx.resume(); }); }
    const b = await ctx.startRendering(); s.close(); return b;
  }
  const db = (x) => +(20 * Math.log10(x + 1e-9)).toFixed(1);
  const rms = (b, t0, t1, q) => { let s = 0, n = 0; for (let c = 0; c < 2; c++) { const x = b.getChannelData(c), y = q?.getChannelData(c); for (let i = Math.floor(t0 * SR); i < Math.min(x.length, t1 * SR); i++) { const v = x[i] - (y ? y[i] : 0); s += v * v; n++; } } return Math.sqrt(s / n); };
  const loud = (b, q, t0, t1) => { let m = 0; for (let t = t0; t < t1 - 0.05; t += 0.05) m = Math.max(m, rms(b, t, t + 0.05, q)); return m; };
  const peak = (b, q) => { let m = 0; for (let c = 0; c < 2; c++) { const x = b.getChannelData(c), y = q?.getChannelData(c); for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - (y ? y[i] : 0))); } return m; };
  const FAR = [9, 9, 13], out = {}, AT = [0, 1.2, 0];
  const beds = {};
  for (const [name, eye, at, scene] of [['over day', FAR, AT, { hour: 12 }], ['over night', FAR, AT, { hour: 23 }], ['pool seat day', [-3.2, 1.9, -3.3], [0, 1, 0], { hour: 12 }], ['sea seat dusk', [-3.9, 1.6, 1.8], [-8, 1, 8], { hour: 19 }], ['slide', [1.7, 1.75, 2.3], [1.08, 1.26, 1.9], { hour: 12 }], ['house', [6.55, 1.75, -1.9], [6.55, 1.5, -3], { hour: 12 }], ['house tan', [6.55, 1.75, -1.9], [6.55, 1.5, -3], { hour: 12, run: { tan: true } }]]) { const b = await render(6, eye, at, [], scene); beds[name] = [db(rms(b, 2, 6)), db(peak(b))]; }
  const EYE = [0, 2.2, 3.4], quiet = new Map();
  const all = { voice: { type: 'voice', colour: 3 }, squeak: { type: 'squeak', colour: 3 }, splash: { type: 'splash', speed: 1.6 }, slideSplash: { type: 'splash', slide: true }, slide: { type: 'whee', slide: true }, gurgle: { type: 'gurgle' }, pop: { type: 'pop' }, plop: { type: 'plop' }, arrive: { type: 'arrive', colour: 3 } };
  for (const k of Object.keys(HEARD)) { const w = k.split(':')[1]; all[k] = k === 'soap' ? { type: 'puff', kind: 'soap', at: [0, 1.1, 1] } : w ? { type: 'house', what: w } : { type: k === 'takeoff' ? 'whee' : k, speed: 1 }; }
  for (const [k, e] of Object.entries(all)) {
    const H = HEARD[k], place = H?.at, ev = { ...e, t: 1 }; if (!place && !['sit', 'stand', 'bell', 'notch', 'bookOpen', 'bookShut', 'page', 'pencil', 'stamp', 'home', 'house:reply', 'soap'].includes(k)) Object.assign(ev, { x: 0, y: 1.1, z: 1 });
    const eye = place ? [place[0] + (place[2] < -1 && place[0] > 5 ? 0 : -1.2), place[1] + 0.35, place[2] + 0.9] : EYE, at = place ?? [0, 1.1, 1], key = eye.join();
    if (!quiet.has(key)) quiet.set(key, await render(4, eye, at, []));
    const q = quiet.get(key), b = await render(4, eye, at, [ev]);
    out[k] = [db(loud(b, q, 1, 4)), db(peak(b, q)), +(db(loud(b, q, 1, 4)) - db(rms(q, 1, 4))).toFixed(1)];
  }
  return JSON.stringify({ beds, out });
})()
