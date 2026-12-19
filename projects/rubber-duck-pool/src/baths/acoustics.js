import { hall, clinic, lido, spa, main, playPool, bath, shallow, bottom, slope, clamp } from './plan.js';
import { RECORDINGS, TRIM, levelOf } from '../pool/sound.js';

const WET_EDGE = slope.high - ((main.level - shallow) / (bottom - shallow)) * (slope.high - slope.low);
const WATERS = [
  {
    id: 'puddle',
    half: main.half,
    end: main.end,
    start: WET_EDGE,
    gain: 0.043,
    ref: 2.5,
    cutoff: 1900,
    rate: 1.07,
    offset: 0.15,
  },
  { id: 'leisure', ...playPool, gain: 0.3, ref: 4.5, cutoff: 6400, rate: 1.0, offset: 0.45 },
  { id: 'green', ...bath, gain: 0.114, ref: 3.5, cutoff: 2200, rate: 0.91, offset: 0.78 },
];
const HALLS = [
  { ...hall, echo: 0.34, bright: 3200 },
  { ...lido, echo: 0.4, bright: 3800 },
  { ...spa, echo: 0.32, bright: 2100 },
];
const SHOTS = {
  splash: { gain: 0.63, ref: 4.0, gap: 0.06, clips: ['splash', 'splash2', 'slideSplash'] },
  duck: { gain: 0.71, ref: 4.5, gap: 0, clips: ['duck0', 'duck1', 'duck2', 'duck3', 'duck4', 'duck5'] },
  step: { gain: 0.32, ref: 2.5, gap: 0.24, clips: ['tube', 'splash2', 'slide'] },
};
export const RECORDING_KEYS = ['lapping', ...new Set(Object.values(SHOTS).flatMap((s) => s.clips))];
const MASTER = 0.55,
  STRIDE = 0.72,
  MAX_VOICES = 6;

const warn = (err) => console.warn('Baths audio failed', err);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const boxDist = (x, z, b) =>
  Math.hypot(Math.max(0, Math.abs(x) - b.half), z < b.end ? b.end - z : z > b.start ? z - b.start : 0);
const inClinic = (x, z) => 1 - smooth(0, 2.5, boxDist(x, z, clinic));
const acrossClinic = (a, b) => (a > clinic.start && b < clinic.end) || (a < clinic.end && b > clinic.start);
// yaw=0 looks to -Z, positive turns toward -X -> right vector is (+cos(yaw), -sin(yaw)).
const panTo = (lx, lz, yaw, sx, sz) => {
  const dx = sx - lx,
    dz = sz - lz,
    d = Math.hypot(dx, dz);
  return d < 1e-4 ? 0 : clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, -1, 1) * 0.85 * Math.min(1, d / 0.5);
};

export function roomMix(x, z, yaw = 0) {
  const inf = inClinic(x, z),
    seal = 1 - 0.95 * inf;
  let echo = 0.16,
    bright = 2400;
  for (const h of HALLS) {
    const w = 1 - smooth(0, 5, boxDist(x, z, h));
    echo += (h.echo - echo) * w;
    bright += (h.bright - bright) * w;
  }
  const beds = WATERS.map((w) => {
    const d = boxDist(x, z, w),
      cross = acrossClinic(z, (w.end + w.start) / 2) ? 0.12 : 1;
    return {
      id: w.id,
      gain: (w.gain * seal * cross) / (1 + (d / w.ref) ** 2.2),
      cutoff: Math.max(450, (w.cutoff * (1 - 0.82 * inf)) / (1 + d / 16)),
      pan: panTo(x, z, yaw, clamp(x, -w.half, w.half), clamp(z, w.end, w.start)) * 0.65,
    };
  });
  return { echo: echo * (1 - inf) + 0.015 * inf, bright: bright * (1 - inf) + 550 * inf, beds };
}

export function shotMix(kind, lx, lz, yaw, sx, sz) {
  const cfg = SHOTS[kind];
  if (!cfg) return null;
  const dist = Math.hypot(sx - lx, sz - lz),
    diff = Math.abs(inClinic(lx, lz) - inClinic(sx, sz));
  const wall = diff > 0.5 ? 0.05 + 0.95 * (1 - diff) : acrossClinic(lz, sz) ? 0.12 : 1;
  return { gain: (cfg.gain * wall) / (1 + (dist / cfg.ref) ** 1.8), pan: panTo(lx, lz, yaw, sx, sz) };
}

export function advanceStride(acc, wasWet, wet, dist, dt, gapOk) {
  if (!wet) return { acc: 0, wasWet: false, step: null };
  const next = (!wasWet && dist > 0.02 ? Math.max(acc, STRIDE * 0.65) : acc) + Math.min(Math.max(dist, 0), 1.5);
  if (dist <= 0 || next < STRIDE || !gapOk) return { acc: next, wasWet: true, step: null };
  const speed = dt > 0 ? clamp(dist / dt, 0.5, 4.5) : 1.5;
  return { acc: Math.min(next - STRIDE, STRIDE * 0.5), wasWet: true, step: 0.72 + 0.1 * clamp(speed, 0.5, 3.5) };
}
export function acoustics() {
  let ctx = null,
    master = null,
    echoSend = null,
    echoLp = null,
    beds = null;
  let woken = false,
    muted = false,
    hidden = false,
    lx = 0,
    lz = 10,
    lyaw = 0,
    mixX = NaN,
    mixZ = NaN,
    mixYaw = NaN;
  let wasWet = false,
    stepAcc = 0,
    stepSide = 1,
    lastStepT = -Infinity,
    lastSplashT = -Infinity,
    pending = null;
  const rec = new Map(),
    cursor = { splash: 0, step: 0, duck: 0 },
    voices = [];

  const setP = (p, v, t, tc, snap) =>
    snap ? (p.cancelScheduledValues(t), p.setValueAtTime(v, t)) : p.setTargetAtTime(v, t, tc);
  const fade = (v, tc, zero = false) => {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    if (zero) master.gain.setValueAtTime(0, t);
    master.gain.setTargetAtTime(v, t, tc);
  };
  const cut = (v, t) => {
    const g = v.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.02);
    v.src.stop(t + 0.025);
  };
  const silence = (tc) => {
    stepAcc = 0;
    while (voices.length) cut(voices.shift(), ctx.currentTime);
    fade(0, tc);
  };
  const mixRoom = (t, snap) => {
    if (!snap && lx === mixX && lz === mixZ && lyaw === mixYaw) return;
    mixX = lx;
    mixZ = lz;
    mixYaw = lyaw;
    const m = roomMix(lx, lz, lyaw);
    setP(echoSend.gain, m.echo, t, 0.12, snap);
    setP(echoLp.frequency, m.bright, t, 0.15, snap);
    beds?.forEach((b, i) => {
      setP(b.gain.gain, m.beds[i].gain * b.level, t, 0.14, snap);
      setP(b.filter.frequency, m.beds[i].cutoff, t, 0.16, snap);
      setP(b.pan.pan, m.beds[i].pan, t, 0.1, snap);
    });
  };
  const trigger = (kind, sx, sz, scale = 1, pan = null, rate = 1) => {
    if (!ctx || hidden || muted || ctx.state !== 'running') return false;
    const t = ctx.currentTime,
      { clips, gap } = SHOTS[kind];
    if (kind === 'splash' && t - lastSplashT < gap) return false;
    const off = clips.findIndex((_, i) => rec.has(clips[(cursor[kind] + i) % clips.length]));
    if (off < 0) return false;
    const next = (cursor[kind] + off) % clips.length,
      entry = rec.get(clips[next]);
    const m = shotMix(kind, lx, lz, lyaw, sx, sz),
      g = m.gain * scale * entry.level;
    if (g < 0.002) return false;
    cursor[kind] = (next + 1) % clips.length;
    if (kind === 'splash') lastSplashT = t;
    if (voices.length >= MAX_VOICES) cut(voices.shift(), t);
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      panner = ctx.createStereoPanner();
    src.buffer = entry.buffer;
    src.playbackRate.value = rate;
    gain.gain.value = g;
    panner.pan.value = pan ?? m.pan;
    src.connect(gain).connect(panner).connect(master);
    gain.connect(echoSend);
    const v = { src, gain };
    voices.push(v);
    src.onended = () => {
      const i = voices.indexOf(v);
      if (i >= 0) voices.splice(i, 1);
      gain.disconnect();
      panner.disconnect();
    };
    src.start(t);
    return true;
  };
  const flush = () => {
    if (!pending || hidden || muted || ctx.state !== 'running') return;
    if (performance.now() - pending.at > 600) {
      pending = null;
      return;
    }
    if (SHOTS[pending.kind].clips.some((k) => rec.has(k))) {
      const p = pending;
      pending = null;
      trigger(p.kind, p.x, p.z);
    }
  };
  const resume = () => ctx.resume().then(flush, warn);
  const build = () => {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    echoSend = ctx.createGain();
    echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    const delay = ctx.createDelay(0.5),
      fb = ctx.createGain();
    delay.delayTime.value = 0.11;
    fb.gain.value = 0.32;
    echoSend.connect(echoLp).connect(delay).connect(master);
    delay.connect(fb).connect(echoLp);
    mixRoom(ctx.currentTime, true);
    for (const key of RECORDING_KEYS) {
      fetch(RECORDINGS[key])
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${key}: ${r.status}`))))
        .then((ab) => ctx.decodeAudioData(ab))
        .then((buffer) => {
          const level = levelOf(key, buffer);
          rec.set(key, { buffer, level });
          if (key !== 'lapping') {
            flush();
            return;
          }
          const dur = buffer.duration,
            trim = Math.min(TRIM.lapping, dur / 4),
            t = ctx.currentTime;
          beds = WATERS.map((w) => {
            const src = ctx.createBufferSource(),
              filter = ctx.createBiquadFilter(),
              pan = ctx.createStereoPanner(),
              gain = ctx.createGain();
            src.buffer = buffer;
            src.loop = true;
            src.loopStart = trim;
            src.loopEnd = dur - trim;
            src.playbackRate.value = w.rate;
            filter.type = 'lowpass';
            filter.Q.value = 0.6;
            gain.gain.value = 0;
            src.connect(filter).connect(pan).connect(gain).connect(master);
            src.start(t, trim + Math.max(0.1, dur - 2 * trim) * w.offset);
            return { filter, pan, gain, level };
          });
          mixRoom(t, true);
        })
        .catch(warn);
    }
    return true;
  };
  return {
    wake() {
      const fresh = !ctx;
      woken = true;
      if ((fresh && !build()) || hidden || muted) return;
      if (ctx.state !== 'running') {
        resume();
        fade(MASTER, 0.08);
      } else if (fresh) fade(MASTER, 0.08);
    },
    mute() {
      if (!woken) return false;
      muted = !muted;
      pending = null;
      if (!ctx) return muted;
      if (muted) silence(0.03);
      else if (!hidden) {
        const s = ctx.state !== 'running';
        if (s) resume();
        fade(MASTER, 0.08, s);
      }
      return muted;
    },
    frame(state, dt) {
      lx = state.x;
      lz = state.z;
      lyaw = state.yaw;
      const wet = Boolean(state.wet),
        dist = state.distance > 0 ? state.distance : 0;
      if (!woken || !ctx || hidden || muted || ctx.state !== 'running') {
        stepAcc = 0;
        wasWet = wet;
        return;
      }
      const t = ctx.currentTime;
      mixRoom(t, false);
      const s = advanceStride(stepAcc, wasWet, wet, dist, dt, t - lastStepT >= SHOTS.step.gap);
      stepAcc = s.acc;
      wasWet = s.wasWet;
      if (s.step) {
        lastStepT = t;
        stepSide = -stepSide;
        trigger('step', lx, lz, s.step, stepSide * 0.14, 0.94 + (cursor.step % 3) * 0.06);
      }
    },
    play(kind, x, z) {
      if (!woken || !ctx || hidden || muted || (kind !== 'splash' && kind !== 'duck')) return;
      if (ctx.state !== 'running') {
        pending = { kind, x, z, at: performance.now() };
        return;
      }
      if (!trigger(kind, x, z) && !SHOTS[kind].clips.some((k) => rec.has(k)))
        pending = { kind, x, z, at: performance.now() };
    },
    suspend(isHidden) {
      hidden = Boolean(isHidden);
      pending = null;
      stepAcc = 0;
      if (!woken || !ctx) return;
      if (hidden) {
        silence(0.015);
        if (ctx.state === 'running') ctx.suspend().catch(warn);
      } else if (!muted) {
        lastStepT = ctx.currentTime;
        mixRoom(ctx.currentTime, true);
        fade(MASTER, 0.12, true);
        if (ctx.state !== 'running') resume();
      }
    },
  };
}
