import { DESIGNS } from './designs.js';

export const PHOTO_FILTERS = Object.freeze([
  { id: 'original',    saturation: 1.10, warmth:  0.00, vignette: 0.16, contrast: 1.04, tint: [1.00, 1.00, 1.00] },
  { id: 'sunlit',      saturation: 1.24, warmth:  0.12, vignette: 0.19, contrast: 1.04, tint: [1.05, 1.03, 0.96] },
  { id: 'jade',        saturation: 1.14, warmth: -0.04, vignette: 0.22, contrast: 1.05, tint: [0.97, 1.04, 1.02] },
  { id: 'neon',        saturation: 1.32, warmth: -0.14, vignette: 0.26, contrast: 1.09, tint: [0.92, 1.05, 1.16] },
  { id: 'archive1968', saturation: 0.74, warmth:  0.24, vignette: 0.32, contrast: 1.04, tint: [1.11, 1.01, 0.85] },
]);

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function createDuckTowerController() {
  let stack = [];
  let remainingSec = 0;
  let totalFormed = 0;

  function formStack(duckIds = [], durationSec = 22.0) {
    const unique = [];
    for (let i = 0; i < duckIds.length && unique.length < 3; i++) {
      const id = duckIds[i];
      if (id && !unique.includes(id)) unique.push(id);
    }
    if (unique.length < 2) return { ok: false, stack: [] };
    stack = unique;
    remainingSec = Math.max(4.0, durationSec);
    totalFormed += 1;
    return { ok: true, stack: [...stack], durationSec: remainingSec };
  }

  function disband() {
    const prev = [...stack];
    stack = [];
    remainingSec = 0;
    return prev;
  }

  function step(dt) {
    if (!stack.length || !(dt > 0)) return { active: false, expired: false };
    remainingSec = Math.max(0, remainingSec - dt);
    if (remainingSec <= 0) {
      const released = disband();
      return { active: false, expired: true, released };
    }
    return { active: true, expired: false, remainingSec };
  }

  function sampleOffsets(time = 0) {
    if (stack.length < 2) return [];
    const out = [];
    const sway1 = Math.sin(time * 3.1) * 0.045;
    const sway2 = Math.sin(time * 3.1 - 0.72) * 0.095;
    if (stack[1]) {
      out.push({
        id: stack[1],
        tier: 1,
        dy: 0.32,
        dx: sway1,
        dz: Math.cos(time * 2.4) * 0.025,
        roll: -sway1 * 3.2,
        pitch: Math.cos(time * 2.7) * 0.08,
        yawOffset: Math.sin(time * 1.4) * 0.22,
        scale: 0.88,
      });
    }
    if (stack[2]) {
      out.push({
        id: stack[2],
        tier: 2,
        dy: 0.59,
        dx: sway2,
        dz: Math.cos(time * 2.4 - 0.65) * 0.048,
        roll: -sway2 * 3.8,
        pitch: Math.cos(time * 2.7 - 0.6) * 0.13,
        yawOffset: Math.sin(time * 1.9 + 1.1) * 0.38,
        scale: 0.74,
      });
    }
    return out;
  }

  return {
    formStack,
    disband,
    step,
    sampleOffsets,
    isActive: () => stack.length >= 2,
    getBaseId: () => stack[0] || null,
    getState: () => ({
      active: stack.length >= 2,
      stack: [...stack],
      remainingSec: +remainingSec.toFixed(1),
      totalFormed,
    }),
  };
}

export function createLanternFestivalSim({ seed = 1968, count = 24 } = {}) {
  const rng = createRng(seed);
  const lanterns = [];
  let launches = 0;

  function launch(startTime = 0) {
    lanterns.length = 0;
    launches += 1;
    for (let i = 0; i < count; i++) {
      // let go over the sea, off the end of the pier, each in a place of its own
      const x0 = -13 + 5.4 * ((i % 6) + 0.75 * rng());
      const z0 = 28.5 + 4.6 * (Math.floor(i / 6) + 0.75 * rng());
      const y0 = -3.75 + rng() * 0.3;
      lanterns.push({
        index: i,
        x: x0,
        y: y0,
        z: z0,
        x0,
        z0,
        vy: 0.58 + rng() * 0.36,
        swayAmp: 0.35 + rng() * 0.55,
        swayFreq: 0.45 + rng() * 0.42,
        phase: rng() * Math.PI * 2,
        delay: ((i * 7) % count) * 0.16 + rng() * 0.3,
        age: 0,
        life: 24.0 + rng() * 8.0,
        scale: 0.84 + rng() * 0.34,
        opacity: 0,
        startTime,
      });
    }
    return { ok: true, count: lanterns.length, launches };
  }

  function step(dt, time = 0) {
    if (!lanterns.length || !(dt > 0)) return false;
    let alive = 0;
    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      l.age += dt;
      const activeAge = l.age - l.delay;
      if (activeAge <= 0) {
        l.opacity = 0;
        alive += 1;
        continue;
      }
      if (activeAge >= l.life) {
        l.opacity = 0;
        continue;
      }
      alive += 1;
      l.y += l.vy * dt;
      const drift = Math.sin(time * l.swayFreq + l.phase) * l.swayAmp;
      const driftZ = Math.cos(time * (l.swayFreq * 0.82) + l.phase * 1.3) * l.swayAmp * 0.75;
      l.x = l.x0 + drift + activeAge * 0.08;
      l.z = l.z0 + driftZ - activeAge * 0.05;
      const fadeIn = Math.min(1, activeAge / 1.1);
      const fadeOut = Math.min(1, (l.life - activeAge) / 3.5);
      l.opacity = fadeIn * fadeOut;
    }
    if (alive === 0) {
      lanterns.length = 0;
      return false;
    }
    return true;
  }

  return {
    launch,
    step,
    isActive: () => lanterns.length > 0,
    getLanterns: () => lanterns,
    getState: () => ({
      active: lanterns.length > 0,
      count: lanterns.length,
      launches,
    }),
  };
}

export function createGeyserSim() {
  const active = [];
  let totalEruptions = 0;

  /** `wait`: seconds before it breaks the surface. */
  function erupt(x = 2.2, z = -1.6, ducks = [], radius = 2.8, duration = 2.4, wait = 0) {
    totalEruptions += 1;
    const launchedIds = [];
    for (let i = 0; i < ducks.length; i++) {
      const d = ducks[i];
      if (!d || (d.stage !== 'upper_pool' && d.stage !== 'grotto')) continue;
      if (Math.hypot(d.x - x, d.z - z) <= radius) {
        launchedIds.push(d.id);
      }
    }
    active.push({ x, z, age: -wait, duration, radius, intensity: wait ? 0 : 1.0 });
    while (active.length > 3) active.shift();
    return { ok: true, x, z, launchedIds, totalEruptions };
  }

  function step(dt) {
    if (!(dt > 0)) return active;
    for (let i = active.length - 1; i >= 0; i--) {
      const g = active[i];
      g.age += dt;
      if (g.age >= g.duration) {
        active.splice(i, 1);
      } else {
        const u = Math.max(0, g.age) / g.duration;
        g.intensity = Math.pow(Math.sin(u * Math.PI), 0.65);
      }
    }
    return active;
  }

  return {
    erupt,
    step,
    getActive: () => active,
    getState: () => ({ activeCount: active.length, totalEruptions }),
  };
}

const GACHA_TIERS = Object.freeze({
  mythic: { tier: 'mythic', bonusShells: 25, hexTop: '#ffd84a', hexGlow: '#ffe98a' },
  sr:     { tier: 'sr',     bonusShells: 15, hexTop: '#f472b6', hexGlow: '#fda4cf' },
  rare:   { tier: 'rare',   bonusShells: 10, hexTop: '#38bdf8', hexGlow: '#93e5ff' },
  common: { tier: 'common', bonusShells:  5, hexTop: '#34d399', hexGlow: '#99f6e4' },
});

export function rollGachaCapsule({ seed = 1968, rollIndex = 1, presentDesignIds = [] } = {}) {
  const rng = createRng((seed ^ Math.imul(rollIndex + 17, 2654435761)) >>> 0);
  const r = rng();
  const tierSpec = rollIndex === 1
    ? GACHA_TIERS.mythic
    : r > 0.86 ? GACHA_TIERS.mythic
    : r > 0.60 ? GACHA_TIERS.sr
    : r > 0.28 ? GACHA_TIERS.rare
    : GACHA_TIERS.common;

  const present = new Set(presentDesignIds);
  const missing = DESIGNS.filter((d) => !present.has(d.id));
  const pool = missing.length > 0 ? missing : DESIGNS.filter((d) => d.unexpected);
  const picked = pool[Math.floor(rng() * pool.length)] || DESIGNS[0];

  return {
    ...tierSpec,
    designId: picked.id,
    rollIndex,
  };
}
