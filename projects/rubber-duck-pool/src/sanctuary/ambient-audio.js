// The sanctuary's sound, all of it recorded: the first map's water, sea and voices (src/pool/sound.js RECORDINGS) and
// the small sounds of things touched (src/pool/foley.js), in one mix, each heard from where it happens, the listener at
// the camera. The mixer's channels: the onsen's water (the pool's lapping, the slide's run, the grotto's pour), the
// hearth's fire, the rain while it rains, and the radio. The sea round the island is fuller the farther out the camera
// stands; birds by day, crickets by night, a gull now and then. The radio's chords and the campfire guitar are two
// recorded notes of a nylon guitar, played at the pitches asked for.
import { RECORDINGS as POOL_REC, BEDS, MIX, TRIM, VOICE_REC, headOf, levelOf } from '../pool/sound.js';
import { FOLEY, LEAD, ROUND } from '../pool/foley.js';
import { DESIGNS } from './designs.js';

const DEFAULT_LEVELS = Object.freeze({
  water: 0.42,
  hearth: 0.34,
  rain: 0.22,
  radio: 0.0,
});
/** What a cue plays: one of its recordings, by chance, at its place in the mix (as, where that is another's; by: dB from there). */
export const CUES = {
  splash: { names: ['splash', 'splash2'], as: 'splash' }, slide: { names: ['slide'] }, yuzu: { names: ['splash2'], as: 'plop', by: 6 }, plop: { names: ['splash2'], as: 'plop', by: 3 }, log: { names: ['lidShut'], by: 6 }, waterjet: { names: ['tube'], by: -3 },
  page: { names: ['page'] }, scratch: { names: ['pencil'] }, stamp: { names: ['stamp'] }, valve: { names: ['squeal'] }, terminal: { names: ['key0'], by: 1 }, camera: { names: ['camera'] },
  cast: { names: ['cast'] }, reel: { names: ['reel'] }, bite: { names: ['bell'] }, catch: { names: ['fish'] },
  arrival: { names: ['chime1'] }, chime: { names: ['bell'], by: -3 }, windchime: { names: ['chime0', 'chime2'] }, stare: { names: ['bowl'] }, burp: { names: ['burp'], by: 5 },
};
const GULLS = ['gull0', 'gull1', 'gull2'], STRINGS = [['string0', 146.8], ['string1', 293.7]];
/** The recordings played here. */
export const RECORDINGS = Object.fromEntries(['lapping', 'sea', 'surf', 'slide', 'slideSplash', 'tube', 'splash', 'splash2', ...Object.values(VOICE_REC),
  'birds', 'crickets', 'brook', 'spout', 'hearth', 'rain', ...GULLS, ...STRINGS.map((q) => q[0]), ...Object.values(CUES).flatMap((c) => c.names)].map((k) => [k, FOLEY[k] ?? POOL_REC[k]]));
/** The circuit's events (physics.js step) the first map hears too: a duck carried onto the slide, landing in the grotto
 * off it, coming out of the siphon into the upper pool; y: the water's height there. */
const EVENT_REC = {
  slide: { name: 'slide', y: -0.145 },
  splash: { name: 'slideSplash', y: -2.22 },
  launch: { name: 'tube', y: -0.145 },
};
/** Where the waters and the fire are heard from: the upper pool's middle (physics.js UPPER_BOX), halfway down the slide,
 * the grotto under its end, the hearth (hearth.js HEARTH). */
const POOL_AT = { x: 2.0, y: -0.145, z: -1.65 }, SLIDE_AT = { x: -0.3, y: -1.2, z: 8 }, GROTTO_AT = { x: 0.2, y: -2.2, z: 13 }, FIRE_AT = { x: -8.6, y: -1.8, z: 14.2 };
/** As on the first map: the ambience's and the effects' levels, the output, at most VOICES effects at once and FORE of
 * them the player's own (newest win, taking a circuit sound's place if full); GAP: a circuit event of the same kind
 * sooner than this after the last is not heard again. */
const LEVEL = { amb: 0.5, sfx: 0.8 }, OUT = 0.6, VOICES = 6, FORE = 3, GAP = 0.12;
const DESIGN_AT = new Map(DESIGNS.map((d, i) => [d.id, i]));

/** How far a point is outside the island (negative inside): its two terraces as boxes, as the sea's shader draws the
 * shore (ocean-backdrop.js islandFootprintDist). */
function islandDist(x, z) {
  const box = (cx, cz, hx, hz) => {
    const qx = Math.abs(x - cx) - hx, qz = Math.abs(z - cz) - hz, ox = Math.max(qx, 0), oz = Math.max(qz, 0);
    return Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(qx, qz), 0);
  };
  return Math.min(box(-0.5, -2.8, 18.6, 10.6), box(0, 13.4, 15.2, 6.4));
}
/** The sea's level for a camera standing at (x, z): as on the first map, under a third of it well inside, all of it
 * once out over the water. */
export const seaLevel = (x, z) => 0.3 + 0.7 * Math.min(1, Math.max(0, (islandDist(x, z) + 8) / 14));

const LOFI_CHORDS = [
  [261.63, 329.63, 392.00, 493.88], // Cmaj7
  [220.00, 261.63, 329.63, 392.00], // Am7
  [174.61, 220.00, 261.63, 329.63], // Fmaj7
  [196.00, 246.94, 293.66, 349.23], // G7
];

const defaultMake = () => {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  return AC ? new AC() : null;
};
const fetchDecode = (url, ctx) => fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b));
const hashOf = (id) => [...String(id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);

/** levels: the mixer's starting channels; make: () -> an AudioContext or null; load: (url, ctx) -> a promise of the
 * decoded AudioBuffer. `ready` settles once the recordings are in (one that fails to load is left out).
 * rand: the caller's random numbers, 0 up to 1. */
export function createAmbientAudio({ levels: initialLevels = {}, make = defaultMake, load = fetchDecode, rand = () => 0.5 } = {}) {
  const levels = { ...DEFAULT_LEVELS, ...initialLevels };
  let muted = false;
  let hidden = false;
  let ctx = null;
  let masterGain = null;
  let bus = null;
  let sea = null, air = null, nextGull = 0, raining = 0;
  let started = false;
  let ready = Promise.resolve();
  let radioTimer = null;
  let chordStep = 0;
  const gains = {};
  const nodesToStop = [];
  const rec = new Map();   // a recording's name -> { buffer, level: its gain to the one loudness, head: where in it the sound begins }
  const bg = [], fg = [];   // what plays: the circuit's, the player's
  const lastHeard = {};

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  }

  function applyGains() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(muted ? 0.0 : OUT, now, 0.08);
    for (const k of ['water', 'hearth']) if (gains[k]) gains[k].gain.setTargetAtTime(levels[k] / DEFAULT_LEVELS[k], now, 0.12);
    if (gains.rain) gains.rain.gain.setTargetAtTime(levels.rain / DEFAULT_LEVELS.rain * raining, now, 0.4);
    if (gains.radio) gains.radio.gain.setTargetAtTime(levels.radio, now, 0.14);
  }

  function gainTo(v, dest) {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(dest);
    return g;
  }

  /** A point in the scene ({ x, y, z }) a sound comes from, as on the first map. */
  function place(p, dest, ref = 2.5, roll = 1, model = 'inverse') {
    const n = ctx.createPanner();
    n.panningModel = 'equalpower'; n.distanceModel = model; n.refDistance = ref; n.rolloffFactor = roll;
    n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z;
    n.connect(dest);
    return n;
  }

  const mixed = (name, as = name) => 10 ** (MIX[as] / 20) * rec.get(name).level;

  function loop(name, dest) {
    const r = rec.get(name), s = ctx.createBufferSource(), long = r.buffer.duration, trim = ROUND[name] ? LEAD : Math.min(TRIM[name] ?? 0, long / 4), end = Math.min(long, ROUND[name] ? LEAD + ROUND[name] : long - trim);
    s.buffer = r.buffer; s.loop = true; s.loopStart = trim; s.loopEnd = end;
    s.connect(gainTo(mixed(name), dest));
    s.start(ctx.currentTime, trim + rand() * (end - trim));
    nodesToStop.push(s);
  }

  function cut(v, t) {   // fade out fast before stopping, so making room never clicks
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.linearRampToValueAtTime(0, t + 0.02);
    try { v.s.stop(t + 0.025); } catch (_) {}
  }

  /** Nothing plays: muted, or paused after it ran (out of sight, or interrupted). A paused clock stands still, and all
   * that was scheduled on it would sound at once on waking, so it is dropped, as on the first map; one not yet run (its
   * clock at 0) keeps the waking touch's sound. */
  const quiet = () => muted || (ctx.state !== 'running' && ctx.currentTime > 0);

  /** A recording once, from `at` (or from everywhere), `as` its place in the mix. fore: the player's own doing, which is
   * always heard (VOICES, FORE); a circuit sound waits for room. */
  function play(name, at, as = name, fore = false, ref = 2.5, by = 0) {
    if (!rec.has(name) || quiet()) return false;
    const t = ctx.currentTime;
    if (fore) {
      if (fg.length >= FORE) cut(fg.shift(), t);
      else if (bg.length + fg.length >= VOICES) cut(bg.shift(), t);
    } else if (bg.length + fg.length >= VOICES) return false;
    const dest = at ? place(at, bus.sfx, ref) : bus.sfx;
    const s = ctx.createBufferSource(), g = gainTo(mixed(name, as) * 10 ** (by / 20), dest);
    const list = fore ? fg : bg, v = { s, g };
    s.buffer = rec.get(name).buffer;
    s.connect(g);
    s.start(t, rec.get(name).head);
    list.push(v);
    s.onended = () => {
      const i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1);
      if (at) dest.disconnect();
    };
    return true;
  }

  /** Strings plucked one after another at these pitches (Hz), each the recorded note nearest below or above it, bent to it. */
  function pluck(freqs, dest, level, apart) {
    freqs.forEach((f, i) => {
      const [name, own] = STRINGS[f > 215 ? 1 : 0], r = rec.get(name);
      if (!r) return;
      const s = ctx.createBufferSource(), t = ctx.currentTime + i * apart;
      s.buffer = r.buffer; s.playbackRate.value = f / own;
      s.connect(gainTo(mixed(name) * level * (0.85 + 0.3 * rand()), dest)); s.start(t, r.head);
    });
  }
  function playLofiChord() {
    if (!ctx || ctx.state !== 'running' || !gains.radio || muted || levels.radio <= 0.01) return;
    const notes = LOFI_CHORDS[chordStep % LOFI_CHORDS.length];
    chordStep += 1;
    pluck([notes[0] / 2, ...notes], gains.radio, 0.7, 0.045);
  }

  function ensure() {
    if (!ctx) {
      ctx = make();
      if (!ctx) return false;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -3; limit.knee.value = 3; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.25;
      limit.connect(ctx.destination);
      masterGain = gainTo(0.0, limit);
      bus = { amb: gainTo(LEVEL.amb, masterGain), sfx: gainTo(LEVEL.sfx, masterGain) };

      // the recordings: each bed starts on its own as soon as it is decoded, so one stalled download never silences
      // the others
      gains.water = gainTo(1, bus.amb);
      const calm = ctx.createWaveShaper(); calm.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.20 * Math.tanh((i / 512 - 1) / 0.20)); calm.connect(bus.amb);   // the fire's cracks, rounded off: as recorded they start one out of the chair
      gains.hearth = gainTo(1, calm); gains.rain = gainTo(0, bus.amb);
      sea = gainTo(0.4, bus.amb); air = { birds: gainTo(0, bus.amb), crickets: gainTo(0, bus.amb) };
      const mine = ctx;
      ready = Promise.all(Object.entries(RECORDINGS).map(([k, url]) => load(url, mine).then((buffer) => {
        if (ctx !== mine) return;
        rec.set(k, { buffer, level: levelOf(k, buffer), head: BEDS.has(k) ? 0 : headOf(buffer) });
        if (k === 'lapping') loop(k, place(POOL_AT, gains.water, 4, 0.8));
        else if (k === 'sea' || k === 'surf') loop(k, sea);
        else if (k === 'brook') loop(k, place(SLIDE_AT, gains.water, 2.6, 1.6, 'exponential'));
        else if (k === 'spout') loop(k, place(GROTTO_AT, gains.water, 3, 1.6, 'exponential'));
        else if (k === 'hearth') loop(k, place(FIRE_AT, gains.hearth, 2.6, 1.5, 'exponential'));
        else if (k === 'rain') loop(k, gains.rain);
        else if (k === 'birds' || k === 'crickets') for (const side of [-0.7, 0.7]) { const p = ctx.createStereoPanner(); p.pan.value = side; p.connect(air[k]); loop(k, p); }
      }, () => {})));

      // the radio: chords on a nylon guitar, through a small warm speaker
      const radioLp = ctx.createBiquadFilter();
      radioLp.type = 'lowpass';
      radioLp.frequency.value = 1350;
      radioLp.connect(masterGain);
      gains.radio = gainTo(0, radioLp);
      radioTimer = globalThis.setInterval(playLofiChord, 2600);

      started = true;
    }

    // a gesture wakes a context the browser paused (suspended, or interrupted on a phone), as on the first map
    if (!hidden && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
      ctx.resume?.().catch(() => {});
    }
    applyGains();
    return true;
  }

  /** The page out of sight: the sound pauses, and plays on when it is back, as on the first map. */
  function setHidden(h) {
    hidden = Boolean(h);
    if (!ctx) return;
    if (hidden) ctx.suspend?.()?.catch?.(() => {});
    else ensure();
  }

  function setChannel(name, value) {
    if (!(name in levels)) return;
    levels[name] = clamp01(value);
    if (levels[name] > 0.01 && !started) {
      ensure();
    } else {
      applyGains();
    }
    if (name === 'radio' && levels.radio > 0.01) {
      playLofiChord();
    }
  }

  function toggleRadio() {
    const next = levels.radio > 0.01 ? 0.0 : 0.62;
    setChannel('radio', next);
    return next > 0.01;
  }

  function setMasterMuted(nextMuted) {
    muted = Boolean(nextMuted);
    applyGains();
  }

  function getState() {
    return {
      started,
      muted,
      radioOn: levels.radio > 0.01,
      channels: { ...levels },
    };
  }

  /** The listener at the camera's eye ({ x, y, z }), facing along `forward`; the sea fuller the farther out it stands.
   * night, rain: how much of each there is, 0 to 1. */
  function listen(eye, forward, { night = 0, rain = 0 } = {}) {
    if (!ctx || !sea) return;
    const t = ctx.currentTime, L = ctx.listener;
    L.positionX.setTargetAtTime(eye.x, t, 0.05); L.positionY.setTargetAtTime(eye.y, t, 0.05); L.positionZ.setTargetAtTime(eye.z, t, 0.05);
    L.forwardX.setTargetAtTime(forward.x, t, 0.05); L.forwardY.setTargetAtTime(forward.y, t, 0.05); L.forwardZ.setTargetAtTime(forward.z, t, 0.05);
    L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    sea.gain.setTargetAtTime(seaLevel(eye.x, eye.z), t, 0.5);
    const dry = 1 - 0.8 * rain;   // they keep under cover while it rains
    air.birds.gain.setTargetAtTime((1 - night) * dry, t, 1.5); air.crickets.gain.setTargetAtTime(night * dry, t, 1.5);
    if (Math.abs(rain - raining) > 0.01) { raining = rain; applyGains(); }
    if (night < 0.6 && t > nextGull) {   // one far off over the sea, now and then
      if (nextGull) { const a = rand() * 2 * Math.PI; play(GULLS[Math.floor(rand() * 3)], { x: Math.cos(a) * 40, y: 12, z: Math.sin(a) * 40 }, undefined, false, 14); }
      nextGull = t + 25 + rand() * 45;
    }
  }

  /** A circuit event from the physics, heard from where it happens; nothing before the sound has been started. */
  function hear(ev) {
    const r = EVENT_REC[ev.type];
    if (!r || !ctx || ctx.state !== 'running') return false;
    const t = ctx.currentTime;
    if (t - (lastHeard[ev.type] ?? -Infinity) < GAP) return false;
    lastHeard[ev.type] = t;
    return play(r.name, { x: ev.x, y: r.y, z: ev.z });
  }

  /** A duck's own voice from `at`, as on the first map: its design's recording, or for a duck of no design one picked by
   * its id. as: 'voice' when it is the duck the player touched, else 'squeak' (softer). */
  function duckVoice(designId, id, at, as = 'squeak') {
    if (!ctx) return false;
    const i = DESIGN_AT.get(designId);
    const name = (i !== undefined && VOICE_REC[DESIGNS[i].voice]) || `duck${(i ?? hashOf(id)) % 12}`;
    return play(name, at, as, true);
  }

  function dispose() {
    if (radioTimer !== null) {
      globalThis.clearInterval(radioTimer);
      radioTimer = null;
    }
    for (const n of nodesToStop) {
      try { n.stop(); } catch (_) {}
    }
    nodesToStop.length = 0;
    if (ctx) {
      ctx.close?.()?.catch?.(() => {});
      ctx = null;
    }
    masterGain = null; bus = null; sea = null; air = null; nextGull = 0; raining = 0;
    for (const k of Object.keys(gains)) delete gains[k];
    rec.clear(); bg.length = 0; fg.length = 0; ready = Promise.resolve();
    for (const k of Object.keys(lastHeard)) delete lastHeard[k];
    started = false;
  }

  function strumGuitarChord(freqs = [196.0, 246.94, 293.66, 392.0, 493.88]) {
    if (!ctx || !masterGain || quiet()) return false;
    pluck(freqs, place(FIRE_AT, bus.sfx, 6), 1, 0.032);
    return true;
  }

  /** A cue (CUES), from `at` ({ x, y, z }) when it has a place. */
  function playCue(kind = 'chime', at = null) {
    if (!ctx || !masterGain || quiet()) return false;
    const { names, as, by } = CUES[kind], name = names[Math.floor(rand() * names.length)];
    return play(name, at, as ?? name, true, undefined, by);
  }

  return {
    ensure,
    setChannel,
    toggleRadio,
    setMasterMuted,
    setHidden,
    strumGuitarChord,
    playCue,
    duckVoice,
    hear,
    listen,
    /** Settles once the recordings are loaded (after the first ensure()). */
    get ready() { return ready; },
    isMuted: () => muted,
    getState,
    dispose,
  };
}
