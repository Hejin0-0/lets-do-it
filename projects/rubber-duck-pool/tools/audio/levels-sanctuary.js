// The second map's sound measured as levels.js measures the first's: the scene at its viewpoints, then each cue, voice and
// chord 3 m off (its loudest twentieth of a second and its peak, dB, the scene silent).
//   node packages/dev-kit/probe.mjs --serve <dist> --path sanctuary.html --webgpu --wait 9000 --eval "$(cat projects/rubber-duck-pool/tools/audio/levels-sanctuary.js)"
(async () => {
  const { createAmbientAudio, CUES, RECORDINGS } = window.__sanctuary.sound, SR = 44100, dec = new Map();
  const file = (url, cx) => { if (!dec.has(url)) dec.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => cx.decodeAudioData(b))); return dec.get(url); };
  const BED = new Set(['lapping', 'sea', 'surf', 'birds', 'crickets', 'brook', 'spout', 'hearth', 'rain'].map((k) => RECORDINGS[k]));
  const db = (x) => +(20 * Math.log10(x + 1e-9)).toFixed(1), each = (b, t0, t1, f) => { for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = Math.floor(t0 * SR); i < Math.min(x.length, t1 * SR); i++) f(x[i]); } };
  const rms = (b, t0, t1) => { let s = 0, n = 0; each(b, t0, t1, (v) => { s += v * v; n++; }); return Math.sqrt(s / n); }, peak = (b) => { let m = 0; each(b, 0, 99, (v) => { m = Math.max(m, Math.abs(v)); }); return m; };
  async function render(sec, eye, to, { beds = true, act, light = {} } = {}) {
    const ctx = new OfflineAudioContext(2, SR * sec, SR); Object.defineProperty(ctx, 'state', { value: 'running' }); const none = ctx.createBuffer(1, SR, SR), a = createAmbientAudio({ make: () => ctx, load: (u, cx) => (!beds && BED.has(u) ? Promise.resolve(none) : file(u, cx)) });
    a.ensure(); await a.ready;
    const v = (p) => ({ x: p[0], y: p[1], z: p[2] }), d = to.map((q, i) => q - eye[i]), l = Math.hypot(...d);
    a.listen(v(eye), v(d.map((q) => q / l)), light); act?.(a);
    const b = await ctx.startRendering(); a.dispose(); return b;
  }
  const beds = {}, out = {}, EYE = [3, 1.6, 2], AT = [3, 0, -0.6];
  await Promise.all(VIEWS().map(async ([n, eye, to, light]) => { const b = await render(8, eye, to, { light }); beds[n] = [db(rms(b, 4, 8)), db(peak(b))]; }));
  function VIEWS() { return [['hero day', [-9, 9, 22], [0, 0, 2], {}], ['hero night', [-9, 9, 22], [0, 0, 2], { night: 1 }], ['hero rain', [-9, 9, 22], [0, 0, 2], { rain: 1 }], ['pool', EYE, AT, {}], ['by the fire', [-7, -0.8, 16], [-8.6, -1.8, 14.2], { night: 1 }], ['grotto', [1.5, -1, 15], [0.2, -2.2, 13], {}], ['slide', [1, 0, 9], [-0.3, -1.2, 8], {}]]; }
  const p = { x: AT[0], y: AT[1], z: AT[2] }, one = async (n, act, eye = EYE, to = AT) => { const b = await render(5, eye, to, { beds: false, act }); let m = 0; for (let t = 0; t < 4.9; t += 0.05) m = Math.max(m, rms(b, t, t + 0.05)); out[n] = [db(m), db(peak(b))]; };
  const kinds = Object.keys(CUES); await Promise.all([0, 1, 2, 3].map(async () => { for (let k; (k = kinds.shift());) await one(k, (a) => a.playCue(k, ['splash', 'yuzu', 'slide', 'waterjet'].includes(k) ? p : null)); }));
  await one('voice', (a) => a.duckVoice('classic', 'x', p, 'voice')); await one('squeak', (a) => a.duckVoice('classic', 'x', p));
  await one('guitar', (a) => a.strumGuitarChord(), [-7, -0.8, 16], [-8.6, -1.8, 14.2]); await one('radio', (a) => a.toggleRadio());
  return JSON.stringify({ beds, out });
})()
