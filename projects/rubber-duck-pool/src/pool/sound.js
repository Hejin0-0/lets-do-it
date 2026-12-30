// Rubber Duck Pool — its sound, all of it recorded but the radio's tunes: the pool's water lapping, the sea's waves, the
// water a duck stirs on the slide, at the pump and out of the return tube, each duck design's own voice when it is tapped
// or picked up (the user's files in assets/04_audio), and the small sounds of everything one touches (foley.js, HEARD
// below). Every sound in the scene has its place, and the listener is the camera. The page starts the sound on the first
// touch or key; M turns it off and on (index.js).
import { STATIONS, pattern } from './radio.js';
import { daylight } from './daylight.js';
import { DESIGNS, VOICES as DUCK_VOICES } from './ducks.js';
import { FOLEY, FOLEY_MIX, LEAD, ROUND } from './foley.js';
import { HOUSE } from './house-plan.js';
import { JETTY } from './island.js';
import { P } from './layout.js';

const TUNES = STATIONS.map(pattern);
export const VOICE_REC = Object.fromEntries(DUCK_VOICES.map((v, i) => [v, `duck${i}`]));
const hz = (semi) => 261.63 * Math.pow(2, semi / 12);   // semitones from middle C
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The recordings, by what they are heard for; duck0 to duck11 in the order of ducks.js VOICES. Each
 * path is written out whole: the build bundles a file only for a plain string. */
export const RECORDINGS = {
  lapping: new URL('../../assets/04_audio/ambience/pool-lapping.mp3', import.meta.url).href,
  sea: new URL('../../assets/04_audio/ambience/sea-waves-02.mp3', import.meta.url).href,
  surf: new URL('../../assets/04_audio/ambience/sea-waves-01.mp3', import.meta.url).href,
  slide: new URL('../../assets/04_audio/sfx/water/water-04.mp3', import.meta.url).href,
  slideSplash: new URL('../../assets/04_audio/sfx/water/water-01.mp3', import.meta.url).href,
  pump: new URL('../../assets/04_audio/sfx/water/water-heavy-slosh.mp3', import.meta.url).href,
  tube: new URL('../../assets/04_audio/sfx/water/water-hand-splash.mp3', import.meta.url).href,
  splash: new URL('../../assets/04_audio/sfx/water/water-02.mp3', import.meta.url).href,
  splash2: new URL('../../assets/04_audio/sfx/water/water-03.mp3', import.meta.url).href,
  duck0: new URL('../../assets/04_audio/sfx/ducks/duck-01.mp3', import.meta.url).href,
  duck1: new URL('../../assets/04_audio/sfx/ducks/duck-02.mp3', import.meta.url).href,
  duck2: new URL('../../assets/04_audio/sfx/ducks/duck-03.mp3', import.meta.url).href,
  duck3: new URL('../../assets/04_audio/sfx/ducks/duck-04.mp3', import.meta.url).href,
  duck4: new URL('../../assets/04_audio/sfx/ducks/duck-05.mp3', import.meta.url).href,
  duck5: new URL('../../assets/04_audio/sfx/ducks/duck-06.mp3', import.meta.url).href,
  duck6: new URL('../../assets/04_audio/sfx/ducks/duck-07.mp3', import.meta.url).href,
  duck7: new URL('../../assets/04_audio/sfx/ducks/duck-08.mp3', import.meta.url).href,
  duck8: new URL('../../assets/04_audio/sfx/ducks/duck-09.mp3', import.meta.url).href,
  duck9: new URL('../../assets/04_audio/sfx/ducks/duck-10.mp3', import.meta.url).href,
  duck10: new URL('../../assets/04_audio/sfx/ducks/duck-11.mp3', import.meta.url).href,
  duck11: new URL('../../assets/04_audio/sfx/ducks/duck-12.mp3', import.meta.url).href,
};
const inside = (k, x = 0) => [HOUSE.at[0] + HOUSE.stations[k].at[0] + x, HOUSE.at[1] + 0.35, HOUSE.at[2] + HOUSE.stations[k].at[2]];
const TAN = inside('tan'), VALVES = inside('valves', 0.1), PUMP = inside('pump'), JUG = inside('blend'), DOOR = [HOUSE.at[0], HOUSE.at[1] + 0.4, HOUSE.at[2] + HOUSE.door.hinge[1]];
const SHELF = [HOUSE.at[0] + HOUSE.shelf.x, HOUSE.at[1] + HOUSE.shelf.y, HOUSE.at[2]], DOCK = [JETTY.x1 - 0.55, P.SEA, JETTY.z + 0.84];
/** What is heard when something happens, by its event ('house:' what happened in the pool house): its recordings (one of
 * them, by chance), and where unless the event says (else right by the listener); ref: how near it is at its full
 * loudness; by: dB on its mix; wait: seconds until it sounds; gap: at least this long between two; over: the speed it is
 * heard from, and louder the faster. */
export const HEARD = {
  knock: { of: ['bump0', 'bump1'], by: 7, over: 0.35, gap: 0.12 }, land: { of: ['land'], by: 5, over: 0.4, gap: 0.12 },
  hop: { of: ['drip0', 'drip1'], by: 7, gap: 0.1 }, leap: { of: ['drip1', 'drip0'], by: 3, gap: 0.1 },
  takeoff: { of: ['wings'] }, swanOut: { of: ['oar'], by: 1 }, swanIn: { of: ['oar'], by: 1 }, swanScoop: { of: ['drip0'], by: 3, gap: 0.3 },
  fishJump: { of: ['drip1'], by: 1, ref: 4 }, fishSplash: { of: ['fish'], ref: 4 },
  launch: { of: ['rocket'], ref: 6 }, burst: { of: ['boom0', 'boom1'], by: -3, ref: 9, far: true },
  turn: { of: ['glass'], by: 5 }, radio: { of: ['dial'], by: 2 }, coolerOpen: { of: ['lidOpen'] }, coolerShut: { of: ['lidShut'] },
  boatOut: { of: ['boat'], at: DOCK, ref: 4 }, stroke: { of: ['oar'], ref: 4 }, sendBack: { of: ['gull0', 'gull1'], at: P.DROP, ref: 5, by: 2 }, sentBack: { of: ['wings'], at: P.DROP, ref: 4 },
  rescued: { of: ['boat'], at: DOCK, ref: 4 }, collected: { of: ['boat'], at: DOCK, ref: 4 }, home: { of: ['bell'], wait: 0.5 },
  sit: { of: ['sit'] }, stand: { of: ['stand'] }, bell: { of: ['bell'], gap: 0.15 }, notch: { of: ['switch'], by: 5, gap: 0.07 },
  bookOpen: { of: ['bookOpen'], by: 2 }, bookShut: { of: ['bookShut'] }, page: { of: ['page'], by: 2, gap: 0.15 }, pencil: { of: ['pencil'], by: 5, gap: 1 }, stamp: { of: ['stamp'] },
  soap: { of: ['soap0', 'soap1', 'soap2'], by: 11, gap: 0.22, wait: 0.9 },
  'house:door': { of: ['creak'], at: DOOR }, 'house:wear': { of: ['cloth'], at: TAN }, 'house:notch': { of: ['switch'], at: TAN, gap: 0.05 },
  'house:tanning': { of: ['lidShut'], by: -6, at: TAN, wait: 0.35 }, 'house:ding': { of: ['ding'], by: -5, at: TAN }, 'house:hiss': { of: ['hiss'], by: -3 },
  'house:valve': { of: ['squeal'], at: VALVES, gap: 0.5 }, 'house:lever': { of: ['crank'], at: VALVES, gap: 0.2 },
  'house:soap': { of: ['bubbles'], at: VALVES }, 'house:boost': { of: ['bubbles'], at: VALVES }, 'house:whirl': { of: ['bubbles'], at: VALVES },
  'house:foot': { of: ['puff0', 'puff1'], at: PUMP }, 'house:flat': { of: ['deflate'], at: PUMP, by: -4 }, 'house:burst': { of: ['deflate'], at: PUMP, by: 3 }, 'house:bouncy': { of: ['boing'], at: PUMP },
  'house:shell': { of: ['clink'], at: JUG, wait: 0.42 }, 'house:star': { of: ['clink'], at: JUG, wait: 0.42 }, 'house:gem': { of: ['ice'], at: JUG, wait: 0.42 }, 'house:fruit': { of: ['fruit'], by: -4, at: JUG, wait: 0.42 },
  'house:blend': { of: ['blend'], by: -3, at: JUG }, 'house:dizzy': { of: ['boing'], by: -6, at: JUG }, 'house:potion': { of: ['fizz'], at: JUG }, 'house:glow': { of: ['pour'], by: -3, at: JUG }, 'house:emptied': { of: ['pour'], by: -3, at: JUG },
  'house:bottled': { of: ['cork'], at: SHELF, wait: 0.5 }, 'house:full': { of: ['clink'], at: SHELF }, 'house:adrift': { of: ['drip0'], at: DOCK, ref: 4, wait: 0.6 }, 'house:reply': { of: ['bell'] },
};
/** The far gulls and the loops (ambience, listen). */
const GULLS = ['gull0', 'gull1', 'gull2'], AIR = ['birds', 'crickets', 'brook', 'spout', 'hum', 'ticks'];
for (const k of new Set([...AIR, ...GULLS, ...Object.values(HEARD).flatMap((h) => h.of)])) RECORDINGS[k] = FOLEY[k];
/** The mix: each recording is first brought to one loudness (the RMS of its loudest third of a second; a bed's over all
 * of it), then played this many dB from there. The sanctuary plays the same recordings in the same mix. */
export const MIX = { lapping: -9, sea: -15, surf: -19, slide: -10, slideSplash: -4, pump: -6, tube: -6, splash: -8, plop: -11, voice: -9, squeak: -9, hello: -9, ...FOLEY_MIX };
/** VOICES: at most this many effects at once, so a crowd of them never clips; TAP_VOICES: at most this many tap voices
 * at once (newest win, taking a background slot if full); FADE: fast fade before stopping an evicted source; TAP: a
 * press let go this soon is a tap, as in the view (packages/diorama/view.js); SOFT: at most this many of the small
 * sounds, beside the others, so they never keep a splash or a voice from being heard; TRIM: the lapping fades in and out, so it loops inside that. */
export const BEDS = new Set(['lapping', 'sea', 'surf', ...Object.keys(ROUND)]);
const NORM = 0.1, VOICES = 6, TAP_VOICES = 3, SOFT = 5, FADE = 0.02, TAP = 0.3;
export const TRIM = { lapping: 2 };
// how long a duck's voice waits for its recording still downloading (the visit's first tap starts the download): said
// late by up to this, or not at all
const LATE = 1, HELLO = 1.1;
const fetchDecode = (url, ctx) => fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b));
function loudness(b, win) {
  const d = b.getChannelData(0), n = clamp(Math.round(win * b.sampleRate), 1, d.length || 1);
  let s = 0, best = 0;
  for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; if (i >= n) s -= d[i - n] * d[i - n]; if (i >= n - 1) best = Math.max(best, s); }
  return Math.sqrt(best / n);
}
/** Where a recording's sound begins (seconds): a hundredth of its peak is reached, and a breath before that. Some begin with
 * most of a second of nothing, and a duck pressed would answer that much late. */
export function headOf(b) {
  let peak = 0, first = b.length;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < b.numberOfChannels; c++) { const i = b.getChannelData(c).findIndex((v) => Math.abs(v) >= peak * 0.01); if (i >= 0) first = Math.min(first, i); }
  return first < b.length ? Math.max(0, first / b.sampleRate - 0.008) : 0;
}
/** A recording's gain to the one loudness. */
export const levelOf = (name, buffer) => NORM / (loudness(buffer, BEDS.has(name) ? buffer.duration : 0.33) || NORM);

// where the running water is (block-local): the round pool's whirl and the return tube's mouth; the slide's stream
// follows the slide, heard from its point nearest the listener
const POUR = P.TUBE.at(-1), RADIO = [P.RADIO[0], P.TER, P.RADIO[1]];
const SLIDE = Array.from({ length: 17 }, (_, i) => P.slide.at((P.slide.len * i) / 16));
const OPEN_AIR = 20000, indoors = (e) => Math.abs(e[0] - HOUSE.at[0]) < HOUSE.x && e[2] > HOUSE.at[2] + HOUSE.back && e[2] < HOUSE.at[2] + HOUSE.front && e[1] > HOUSE.at[1] && e[1] < HOUSE.at[1] + HOUSE.top + 0.3;
const LEVEL = { amb: 0.5, sfx: 0.8, radio: 4 };
/** Whether audio should play or resume: only after the first wake, when sound is wanted and the page is visible. */
export const shouldResumeAudio = ({ woken, soundWanted, hidden }) => !!(woken && soundWanted && !hidden);

/** Page audio wake and visibility gate: first gesture wakes when not going home; once woken, sound plays and later
 * gestures resume a suspended context whenever sound is wanted and the page is visible (including during Go home). */
export function createAudioGate(sound, { hidden = () => false, home = () => null, wanted = true } = {}) {
  let soundWanted = wanted, woken = false;
  const allow = () => shouldResumeAudio({ woken, soundWanted, hidden: hidden() });
  const sync = () => sound.set(allow());
  return {
    get wanted() { return soundWanted; },
    set(v) { soundWanted = !!v; woken = true; sync(); },
    wake() {
      if (!woken && !home()) { woken = true; sync(); }
      else if (allow()) sound.resume();
    },
    sync,
  };
}

/** make: () -> an AudioContext (or any BaseAudioContext, e.g. an OfflineAudioContext to render it), or null; load:
 * (url, ctx) -> a promise of the decoded AudioBuffer. `ready` settles once the recordings are in (one that fails to load
 * is left out). */
export function createSound(make = () => (globalThis.AudioContext ? new AudioContext() : null), load = fetchDecode) {
  let ctx = null, out = null, bus = null, white = null, on = false, ran = false;
  let volume = 1, veil = null, speaker = null, nextT = 0, stepN = 0, playing = 0, lastEye = [0, 12, 12], lastAt = [0, 1.2, 0];
  let beds = null, nextGull = 0, lastSplash = -1, bg = [], taps = [], small = [], held = new Map(), ready = Promise.resolve();
  const till = new Map();   // one of HEARD -> when it may be heard again
  const radioVoices = new Set();
  const rec = new Map();   // a recording's name -> { buffer, level: its gain to the one loudness, head: where in it the sound begins }

  function ensure() {
    if (ctx) return;
    ctx = make(); ran = false;
    if (!ctx) return;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 3; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.25;
    out = ctx.createGain(); out.gain.value = 0; chain(out, limit, ctx.destination);
    // the island's air and the radio come through the pool house's walls, once the listener is inside them: duller and softer (listen)
    veil = filter('lowpass', OPEN_AIR, 0.5); veil.connect(out);
    bus = Object.fromEntries(Object.entries(LEVEL).map(([k, v]) => [k, chain(gain(v), k === 'sfx' ? out : veil)]));
    // the pool's lapping from the big pool, heard over the whole island and fuller near it; the sea's two recordings of
    // waves, under one level that follows the camera (ambience)
    // running water where it runs, heard from near it: down the slide (its point nearest the listener), out of the tube's
    // mouth; the birds by day and the crickets by night; the tanning lamps and their timer while they are on
    beds = { sea: chain(gain(0.4), bus.amb), birds: chain(gain(0), bus.amb), crickets: chain(gain(0), bus.amb), tan: chain(gain(0), place(TAN, bus.sfx, 1, 1.4)),
      brook: place(SLIDE[8], bus.amb, 1.2, 1.7, 'exponential'), spout: place(POUR, bus.amb, 1, 1.7, 'exponential') };
    const mine = ctx;
    const loads = Object.entries(RECORDINGS).map(([k, url]) => load(url, mine).then((buffer) => {
      if (ctx !== mine) return;
      rec.set(k, { buffer, level: levelOf(k, buffer), head: BEDS.has(k) ? 0 : headOf(buffer) });
      // each bed starts on its own as soon as it is decoded, so one stalled download never silences the others
      if (k === 'lapping') loop(k, place([P.DROP[0], P.LU, P.DROP[2]], bus.amb, 4, 0.8));
      else if (k === 'sea' || k === 'surf') loop(k, beds.sea);
      else if (k === 'birds' || k === 'crickets') for (const side of [-0.7, 0.7]) loop(k, chain(panned(side), beds[k]));   // twice over, apart, so that it is all round
      else if (k === 'hum' || k === 'ticks') loop(k, beds.tan);
      else if (BEDS.has(k)) loop(k, beds[k]);
    }, () => {}));
    ready = Promise.all(loads);
  }

  // ----- building blocks -----
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  function noise(t, rate = 1, loop = true) {
    if (!white) {
      const sr = ctx.sampleRate;
      white = ctx.createBuffer(2, sr * 6, sr);
      for (let c = 0; c < 2; c++) { const d = white.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    }
    const s = ctx.createBufferSource(); s.buffer = white; s.loop = loop; s.playbackRate.value = rate;
    s.start(t, Math.random() * 5); return s;
  }
  function filter(type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  /** Connect the nodes in a row; the first (where the row is fed). */
  function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[0]; }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function panned(v) { const p = ctx.createStereoPanner(); p.pan.value = v; return p; }
  /** A point in the scene a sound comes from; ref: how near it is at its full loudness, roll: how fast it fades. */
  function place(p, dest, ref = 2, roll = 1.2, model = 'inverse') {
    const n = ctx.createPanner(); n.panningModel = 'equalpower'; n.distanceModel = model; n.refDistance = ref; n.rolloffFactor = roll;
    n.positionX.value = p[0]; n.positionY.value = p[1]; n.positionZ.value = p[2]; n.connect(dest); return n;
  }

  // ----- the beds (always running; their levels follow the scene) -----
  const db = (name, as = name) => 10 ** (MIX[as] / 20) * (rec.get(name)?.level ?? 0);   // a recording's gain at its place in the mix
  function loop(name, dest) {
    const r = rec.get(name);
    if (!r) return;
    const s = ctx.createBufferSource(), long = r.buffer.duration, trim = ROUND[name] ? LEAD : Math.min(TRIM[name] ?? 0, long / 4), end = Math.min(long, ROUND[name] ? LEAD + ROUND[name] : long - trim);
    s.buffer = r.buffer; s.loop = true; s.loopStart = trim; s.loopEnd = end;
    chain(s, gain(db(name)), dest); s.start(ctx.currentTime, trim + Math.random() * (end - trim));
  }
  function ambience(t, eye, night, run) {
    const day = 1 - night, d = Math.hypot(eye[0], eye[2]);
    beds.sea.gain.setTargetAtTime(0.3 + 0.7 * clamp((d - 4) / 14, 0, 1), t, 0.5);   // more of the sea the farther out the camera stands
    beds.birds.gain.setTargetAtTime(day, t, 1.5); beds.crickets.gain.setTargetAtTime(night, t, 1.5); beds.tan.gain.setTargetAtTime(run.tan ? 1 : 0, t, 0.06);
    if (day > 0.4 && t > nextGull) {   // one far off over the sea, now and then
      if (nextGull) { const a = Math.random() * 2 * Math.PI; play(t, GULLS[Math.floor(Math.random() * 3)], [Math.cos(a) * 20, 6, 6 + Math.sin(a) * 14], { ref: 8, soft: true }); }
      nextGull = t + 25 + Math.random() * 45;
    }
  }

  // ----- the radio: its stations through a little speaker -----
  function aimRadio(t, eye, at, snap = false) {
    if (!speaker) return;
    const dx = RADIO[0] - eye[0], dy = RADIO[1] - eye[1], dz = RADIO[2] - eye[2], d = Math.hypot(dx, dy, dz);
    const f = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], rl = Math.hypot(f[2], f[0]) || 1;
    // right = normalize(f x up); keep the near ear at 1.0 and attenuate only the far ear so side-on never exceeds pre-h12
    const pan = d ? clamp((-f[2] * dx + f[0] * dz) / (rl * d), -1, 1) : 0;
    const dist = 6 / (6 + 0.36 * Math.max(0, d - 6));
    const gL = 1 - 0.24 * Math.max(0, pan), gR = 1 - 0.24 * Math.max(0, -pan);
    for (const [p, v] of [[speaker.dist.gain, dist], [speaker.panL.gain, gL], [speaker.panR.gain, gR]]) {
      if (snap) p.value = v; else p.setTargetAtTime(v, t, 0.05);
    }
  }
  function speakerIn() {
    if (speaker) return speaker.in;
    const dist = gain(1), panL = gain(1), panR = gain(1), merge = ctx.createChannelMerger(2);
    const head = chain(filter('bandpass', 1300, 0.6), dist);
    dist.connect(panL); dist.connect(panR); panL.connect(merge, 0, 0); panR.connect(merge, 0, 1); merge.connect(bus.radio);
    speaker = { in: head, dist, panL, panR };
    aimRadio(ctx.currentTime, lastEye, lastAt, true);
    return head;
  }
  function trackRadio(s, g, start, end) {
    const v = { s, g, start, end };
    radioVoices.add(v);
    s.onended = () => { radioVoices.delete(v); g.disconnect(); };
  }
  function retireRadio(t) {
    for (const v of radioVoices) {
      if (v.end <= t) { v.g.disconnect(); continue; }
      if (v.start > t) { v.g.gain.cancelScheduledValues?.(t); v.g.gain.setValueAtTime(0, t); try { v.s.stop(t); } catch {} v.g.disconnect(); }
      else cut(v, t, v.end);
    }
    radioVoices.clear(); nextT = 0; stepN = 0;
  }
  function note(t, type, f, peak, dur) {
    const o = ctx.createOscillator(), g = gain(0), end = t + dur + 0.05;
    o.type = type; o.frequency.value = f; env(g, t, 0.008, peak, dur);
    chain(o, g, speakerIn()); o.start(t); o.stop(end); trackRadio(o, g, t, end);
  }
  function hat(t) {
    const s = noise(t, 1, false), g = gain(0), end = t + 0.08;
    env(g, t, 0.002, 0.03, 0.04);
    chain(s, filter('highpass', 6000), g, speakerIn()); s.stop(end); trackRadio(s, g, t, end);
  }
  function radio(t, station) {   // keep a quarter of a second of the station's tune scheduled ahead; a new station starts its first bar
    const st = STATIONS[station - 1], tn = TUNES[station - 1], step = 60 / st.bpm / 2;
    for (const v of radioVoices) if (v.end <= t) { radioVoices.delete(v); v.g.disconnect(); }
    if (playing !== station) { retireRadio(t); playing = station; nextT = t + 0.05; }
    if (nextT < t) nextT = t + 0.05;
    while (nextT < t + 0.25) {
      const i = stepN % 32, root = st.roots[Math.floor(i / 8)];
      if (i % st.bassEvery === 0) note(nextT, st.bass, hz(root - 12 + (i % 8 === 4 ? 7 : 0)), 0.16, step * st.bassEvery * 0.85);   // the bass: root, fifth
      if (tn[i] !== null) note(nextT, st.lead, hz(tn[i]), st.lead === 'sine' ? 0.14 : 0.09, step * 0.85);
      if (st.hat && i % 2 === 1) hat(nextT);
      nextT += step; stepN++;
    }
  }

  // ----- what happens in the water, and a duck's voice -----
  function cut(v, t, end = Infinity) {   // fade out fast before stopping so replacing a sound never clicks
    const g = v.g.gain, level = g.value;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else { g.cancelScheduledValues?.(t); g.setValueAtTime(level, t); }
    g.linearRampToValueAtTime(0, t + FADE);
    try { v.s.stop(Math.min(end, t + FADE + 0.005)); } catch {}
  }
  /** A recording once, from a point in the scene, `by` dB on its mix. Background stops at VOICES; a tap voice always
   * plays (up to TAP_VOICES at once), fading out the oldest tap or background sound to keep total playing <= VOICES. */
  function play(t, name, p, { by = 0, as = name, ref = 2.5, soft = false } = {}) {
    const r = rec.get(name), tap = as === 'voice';
    if (!r || (soft ? small.length >= SOFT : !tap && bg.length + taps.length >= VOICES)) return;
    if (tap) {
      if (taps.length >= TAP_VOICES) cut(taps.shift(), t);
      else if (bg.length + taps.length >= VOICES) cut(bg.shift(), t);
    }
    const s = ctx.createBufferSource(), g = gain(db(name, as) * 10 ** (by / 20)), n = place(p, bus.sfx, ref, 1);
    const list = soft ? small : tap ? taps : bg, entry = { s, g, n };
    list.push(entry); s.buffer = r.buffer; if (soft) s.playbackRate.value = 0.96 + 0.08 * Math.random(); chain(s, g, n); s.start(t, r.head);   // no two alike
    s.onended = () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); n.disconnect(); };
  }
  /** One of HEARD. */
  function heard(t, h, e, eye, at) {
    if (h.over && !(e.speed >= h.over) || t < (till.get(h) ?? 0)) return;
    till.set(h, t + (h.gap ?? 0.03));
    const f = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], l = Math.hypot(...f) || 1;
    const p = e.at ?? (Number.isFinite(e.x) ? [e.x, e.y ?? P.LL, e.z] : h.at ?? eye.map((v, k) => v + f[k] / l));
    const wait = (h.wait ?? 0) + (h.far ? Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) * 0.02 : 0);   // a burst far off is heard after it is seen
    play(t + wait, h.of[Math.floor(Math.random() * h.of.length)], p, { ref: h.ref ?? 2, by: (h.by ?? 0) + (h.over ? 20 * Math.log10(clamp(e.speed / 2, 0.3, 1)) : 0), soft: true });
  }
  // a duck's own voice: a tap says it; a pick-up or a hop says it softer, once it is no tap (a press let go within
  // TAP is one: the view picks it up as it is pressed and taps it as it is let go, and the tap's voice is the one heard)
  function hear(t, e) {
    if (e.type === 'squeak') held.set(e.id ?? e.colour, { at: t + TAP, e, as: 'squeak' });
    else if (e.type === 'voice') held.set(e.id ?? e.colour, { at: t, e, as: 'voice' });
    else if (e.type === 'arrive') held.set(e.id ?? e.colour, { at: t + HELLO, e, as: 'hello' });   // up from its splash, a new one says who it is
  }
  function happen(t, list, eye, at) {
    for (const e of list) {
      const p = [e.x, e.y ?? P.LL, e.z], small = HEARD[e.type === 'house' ? `house:${e.kind ?? e.what}` : e.type === 'puff' ? e.kind : e.type === 'whee' && !e.slide ? 'takeoff' : e.type];
      if (e.type === 'takeoff') continue;   // its 'whee' says where
      if (small) heard(t, small, e, eye, at);
      else if (e.type === 'whee') play(t, 'slide', SLIDE[8]);   // a duck taken onto the slide: the water runs down with it
      else if (e.type === 'gurgle') play(t, 'pump', [e.x, P.LL, e.z]);
      else if (e.type === 'pop') play(t, 'tube', p);
      else if (e.type === 'splash' && e.slide) play(t, 'slideSplash', p);
      else if (e.type === 'splash') {   // something landing in the water: louder the harder it lands; a faint one (a float settling) is not heard
        const s = e.speed ?? 1;
        if (s >= 0.5 && t - lastSplash > 0.12) { lastSplash = t; play(t, Math.random() < 0.5 ? 'splash' : 'splash2', p, { as: 'splash', by: 20 * Math.log10(clamp(s / 2, 0.3, 1)) }); }
      }
      else if (e.type === 'plop') play(t, 'splash2', p, { as: 'plop' });
      else hear(t, e);
    }
    for (const [k, h] of held) if (t >= h.at) {
      if (t - h.at > LATE) held.delete(k);   // its recording came too late to answer that touch (or never came)
      else if (rec.has(duckOf(h.e))) { held.delete(k); voice(t, h.e, h.as); }
    }
  }
  const duckOf = (e) => (Number.isInteger(e.colour) && VOICE_REC[DESIGNS[e.colour]?.voice]) || `duck${(Number.isInteger(e.colour) ? e.colour : Math.abs(e.id ?? 0)) % 12}`;
  function voice(t, e, as) { play(t, duckOf(e), [e.x, e.y ?? P.LL, e.z], { as }); }

  /** The listener at the camera's eye, facing what it looks at; the slide's stream from its point nearest the eye. */
  function listen(t, eye, at) {
    const L = ctx.listener, f = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], l = Math.hypot(...f) || 1;
    [L.positionX, L.positionY, L.positionZ].forEach((q, k) => q.setTargetAtTime(eye[k], t, 0.05));
    [L.forwardX, L.forwardY, L.forwardZ].forEach((q, k) => q.setTargetAtTime(f[k] / l, t, 0.05));
    L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    lastEye = eye; lastAt = at;
    veil.frequency.setTargetAtTime(indoors(eye) ? 620 : OPEN_AIR, t, 0.18);
    aimRadio(t, eye, at);
    let best = SLIDE[0], bd = Infinity;
    for (const q of SLIDE) { const d = Math.hypot(q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]); if (d < bd) { bd = d; best = q; } }
    [beds.brook.positionX, beds.brook.positionY, beds.brook.positionZ].forEach((q, k) => q.setTargetAtTime(best[k], t, 0.1));
  }

  return {
    get on() { return on; },
    /** Settles once the recordings are loaded (after the first set(true)). */
    get ready() { return ready; },
    set(v) {
      on = !!v;
      if (on) { ensure(); ctx?.resume?.().catch(() => {}); }   // (an offline context renders without resuming)
      if (out) out.gain.setTargetAtTime(on ? 0.6 * volume : 0, ctx.currentTime, 0.05);
      if (!on) { if (ctx) retireRadio(ctx.currentTime); playing = 0; held.clear(); }   // a pick-up still waiting to be said is not said late, when the sound comes back
    },
    /** How loud all of it is, 1 as it was mixed. */
    volume(v) { volume = v; if (out && on) out.gain.setTargetAtTime(0.6 * v, ctx.currentTime, 0.05); },
    /** Resumes an audio context suspended after a browser interruption while sound is on. */
    resume() {
      if (on && ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) { if (ran) held.clear(); ctx.resume?.().catch(() => {}); }   // one never run keeps the waking tap's voice: a frame may draw between the tap and its click
    },
    /** A frame: the world's events, the radio's station (0: off), the hour, the listener (block-local eye and target), and
     * what is running ({ tan: the tanning lamps }). */
    frame(list, { station = 0, hour = 12, eye = [0, 12, 12], at = [0, 1.2, 0], run = {} } = {}) {
      if (!on || !ctx) return;
      const t = ctx.currentTime;
      if (!('startRendering' in ctx) && ctx.state !== 'running') {   // a live context paused freezes currentTime; OfflineAudioContext renders while suspended
        if (playing) { retireRadio(t); playing = 0; }
        if (ran) held.clear(); else for (const e of list) hear(t, e);   // one not yet started (the waking touch's resume is on its way) keeps that touch's voice for when it runs and schedules nothing, which would all sound at once then; one the browser paused drops what was waiting
        return;
      }
      ran = true;
      listen(t, eye, at);
      ambience(t, eye, daylight(hour).night, run);
      if (station) radio(t, station); else if (playing) { retireRadio(t); playing = 0; }
      happen(t, list, eye, at);
    },
    close() {
      if (ctx?.state !== 'closed') ctx?.close?.();   // a rendered OfflineAudioContext is closed already; closing it again rejects
      ctx = null; out = null; bus = null; white = null; speaker = null; beds = null; rec.clear(); held.clear(); till.clear(); ready = Promise.resolve(); bg.length = 0; taps.length = 0; small.length = 0;
      radioVoices.clear(); on = false; playing = 0; nextT = 0; stepN = 0; nextGull = 0; lastSplash = -1;
      lastEye = [0, 12, 12]; lastAt = [0, 1.2, 0];
    },
  };
}
