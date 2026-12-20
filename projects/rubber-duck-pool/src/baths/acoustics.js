import { hall, clinic, lido, spa, main, playPool, bath, wetStart, clamp } from './plan.js';
import { RECORDINGS, TRIM, levelOf } from '../pool/sound.js';

const WATERS = [
  {
    id: 'puddle',
    half: main.half,
    end: main.end,
    start: wetStart,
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
};
const WADE = {
  gain: 0.16,
  curve: 1.35,
  highpass: 220,
  cutoffMin: 520,
  cutoffMax: 1620,
  rateMin: 0.95,
  rateMax: 1.12,
  offset: 0.62,
  attack: 0.09,
  tail: 0.24,
  filterAttack: 0.12,
  filterTail: 0.26,
  rateTc: 0.18,
  loopFade: 0.8,
};
export const RECORDING_KEYS = ['lapping', ...new Set(Object.values(SHOTS).flatMap((s) => s.clips))];
const MASTER = 0.55,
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

// Equal-power overlap-add across the trimmed interior keeps wrap samples consecutive and RMS steady.
function seamlessLoop(ctx, buffer, trimSec, fadeSec) {
  const sr = buffer.sampleRate,
    total = buffer.length,
    trim = Math.min(Math.round(trimSec * sr), Math.floor(total / 4)),
    active = total - 2 * trim,
    fade = Math.min(Math.round(fadeSec * sr), Math.floor(active / 4)),
    len = active - fade;
  if (fade < 2 || len <= fade) return buffer;
  const out = ctx.createBuffer(buffer.numberOfChannels, len, sr);
  const halfPi = Math.PI * 0.5;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch),
      dst = out.getChannelData(ch);
    for (let i = 0; i < fade; i++) {
      const a = (i / fade) * halfPi;
      dst[i] = src[trim + i] * Math.sin(a) + src[trim + len + i] * Math.cos(a);
    }
    dst.set(src.subarray(trim + fade, trim + len), fade);
  }
  return out;
}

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
  const cfg = Object.hasOwn(SHOTS, kind) ? SHOTS[kind] : null;
  if (!cfg) return null;
  const dist = Math.hypot(sx - lx, sz - lz),
    diff = Math.abs(inClinic(lx, lz) - inClinic(sx, sz));
  const wall = diff > 0.5 ? 0.05 + 0.95 * (1 - diff) : acrossClinic(lz, sz) ? 0.12 : 1;
  return { gain: (cfg.gain * wall) / (1 + (dist / cfg.ref) ** 1.8), pan: panTo(lx, lz, yaw, sx, sz) };
}

export function acoustics() {
  let ctx = null,
    master = null,
    echoSend = null,
    echoLp = null,
    beds = null,
    wade = null;
  let woken = false,
    muted = false,
    hidden = false,
    lx = 0,
    lz = 10,
    lyaw = 0,
    lwade = 0,
    mixX = NaN,
    mixZ = NaN,
    mixYaw = NaN,
    appliedWade = NaN;
  let lastSplashT = -Infinity,
    pending = null;
  const rec = new Map(),
    cursor = { splash: 0, duck: 0 },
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
    const t = ctx.currentTime;
    while (voices.length) cut(voices.shift(), t);
    if (wade) {
      wade.gain.gain.setTargetAtTime(0, t, tc);
      appliedWade = 0;
    }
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
  const syncWade = (t, snap) => {
    if (!wade || (!snap && lwade === appliedWade)) return;
    const rising = lwade > (Number.isFinite(appliedWade) ? appliedWade : 0);
    appliedWade = lwade;
    const gain = lwade > 0 ? WADE.gain * lwade ** WADE.curve * wade.level : 0;
    const cutoff = WADE.cutoffMin + (WADE.cutoffMax - WADE.cutoffMin) * lwade;
    const rate = WADE.rateMin + (WADE.rateMax - WADE.rateMin) * lwade;
    setP(wade.gain.gain, gain, t, rising ? WADE.attack : WADE.tail, snap);
    setP(wade.filter.frequency, cutoff, t, rising ? WADE.filterAttack : WADE.filterTail, snap);
    setP(wade.src.playbackRate, rate, t, WADE.rateTc, snap);
  };
  const audible = () => ctx && !hidden && !muted && ctx.state === 'running';
  const ready = (kind) => SHOTS[kind].clips.some((key) => rec.has(key));
  const trigger = (kind, sx, sz) => {
    if (!audible()) return false;
    const t = ctx.currentTime,
      { clips, gap } = SHOTS[kind];
    if (kind === 'splash' && t - lastSplashT < gap) return false;
    const off = clips.findIndex((_, i) => rec.has(clips[(cursor[kind] + i) % clips.length]));
    if (off < 0) return false;
    const next = (cursor[kind] + off) % clips.length,
      entry = rec.get(clips[next]);
    const m = shotMix(kind, lx, lz, lyaw, sx, sz),
      g = m.gain * entry.level;
    if (g < 0.002) return false;
    cursor[kind] = (next + 1) % clips.length;
    if (kind === 'splash') lastSplashT = t;
    if (voices.length >= MAX_VOICES) cut(voices.shift(), t);
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      panner = ctx.createStereoPanner();
    src.buffer = entry.buffer;
    gain.gain.value = g;
    panner.pan.value = m.pan;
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
    if (!pending || !audible()) return;
    if (performance.now() - pending.at > 600) {
      pending = null;
      return;
    }
    if (ready(pending.kind)) {
      const p = pending;
      pending = null;
      trigger(p.kind, p.x, p.z);
    }
  };
  const resume = () =>
    ctx.resume().then(() => {
      if (audible()) {
        const t = ctx.currentTime;
        mixRoom(t, false);
        syncWade(t, false);
      }
      flush();
    }, warn);
  const build = () => {
    if (!globalThis.AudioContext) return;
    try {
      ctx = new AudioContext();
    } catch (error) {
      warn(error);
      return;
    }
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
          const loopBuf = seamlessLoop(ctx, buffer, TRIM.lapping, WADE.loopFade),
            t = ctx.currentTime,
            m = roomMix(lx, lz, lyaw);
          beds = WATERS.map((w, i) => {
            const src = ctx.createBufferSource(),
              filter = ctx.createBiquadFilter(),
              pan = ctx.createStereoPanner(),
              gain = ctx.createGain();
            src.buffer = loopBuf;
            src.loop = true;
            src.playbackRate.value = w.rate;
            filter.type = 'lowpass';
            filter.Q.value = 0.6;
            filter.frequency.value = m.beds[i].cutoff;
            pan.pan.value = m.beds[i].pan;
            gain.gain.value = 0;
            src.connect(filter).connect(pan).connect(gain).connect(master);
            gain.connect(echoSend);
            src.start(t, loopBuf.duration * w.offset);
            return { filter, pan, gain, level };
          });
          const src = ctx.createBufferSource(),
            hp = ctx.createBiquadFilter(),
            filter = ctx.createBiquadFilter(),
            gain = ctx.createGain();
          src.buffer = loopBuf;
          src.loop = true;
          src.playbackRate.value = WADE.rateMin + (WADE.rateMax - WADE.rateMin) * lwade;
          hp.type = 'highpass';
          hp.frequency.value = WADE.highpass;
          hp.Q.value = 0.7;
          filter.type = 'lowpass';
          filter.frequency.value = WADE.cutoffMin + (WADE.cutoffMax - WADE.cutoffMin) * lwade;
          filter.Q.value = 0.6;
          gain.gain.value = 0;
          src.connect(hp).connect(filter).connect(gain).connect(master);
          gain.connect(echoSend);
          src.start(t, loopBuf.duration * WADE.offset);
          wade = { src, filter, gain, level };
          mixX = NaN;
          mixRoom(t, false);
          if (audible()) syncWade(t, false);
          else appliedWade = 0;
        })
        .catch(warn);
    }
  };
  return {
    wake() {
      const fresh = !woken;
      woken = true;
      if (fresh) build();
      if (!ctx || hidden || muted) return;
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
        const t = ctx.currentTime,
          s = ctx.state !== 'running';
        mixRoom(t, s);
        syncWade(t, s);
        if (s) resume();
        fade(MASTER, 0.08, s);
      }
      return muted;
    },
    frame({ x, z, yaw, wading = 0 }) {
      lx = x;
      lz = z;
      lyaw = yaw;
      const w = Number.isFinite(wading) ? clamp(wading, 0, 1) : 0;
      lwade = w < 0.001 ? 0 : w;
      if (!audible()) return;
      const t = ctx.currentTime;
      mixRoom(t, false);
      syncWade(t, false);
    },
    play(kind, x, z) {
      if (!ctx || hidden || muted || !Object.hasOwn(SHOTS, kind)) return;
      if (ctx.state !== 'running') {
        pending = { kind, x, z, at: performance.now() };
        return;
      }
      if (!trigger(kind, x, z) && !ready(kind))
        pending = { kind, x, z, at: performance.now() };
    },
    suspend(isHidden) {
      hidden = Boolean(isHidden);
      pending = null;
      if (!woken || !ctx) return;
      if (hidden) {
        silence(0.015);
        ctx.suspend().catch(warn);
      } else if (!muted) {
        const t = ctx.currentTime;
        mixRoom(t, true);
        if (wade) {
          setP(wade.gain.gain, 0, t, 0, true);
          appliedWade = 0;
          syncWade(t, false);
        }
        fade(MASTER, 0.12, true);
        if (ctx.state !== 'running') resume();
      }
    },
  };
}
