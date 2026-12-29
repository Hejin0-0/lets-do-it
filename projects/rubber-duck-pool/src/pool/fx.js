// Sprites facing the camera (renderer.js's fx layer): the burst a tapped duck throws off (its design's fx: ducks.js),
// the spray where something lands in the water, a glint now and then off whatever is adrift at sea (so it can be found
// from the sea chair), and by night now and then a shooting star or a few fireworks out over the sea. Each flies,
// floats up or falls, spins, fades out. Page-side and only for show; what makes a noise (a rocket's launch, its burst)
// goes to events, for the sound.
import { srgbToLinear } from '@lid/diorama/math.js';
import { DESIGNS } from './ducks.js';
import { CRITTER_MAX } from './critters.js';
import { FLAMES } from './props.js';

// three vec4 a sprite: (position, size), (colour, alpha), (shape, turn, flap, glow). The last CRITTER_MAX slots are
// the creatures' (critters.js), packed after these.
export const FX_MAX = 1024, FX_FLOATS = 12;
const OWN = FX_MAX - CRITTER_MAX - FLAMES.length;
const SHAPES = { drop: 0, heart: 2, star: 3, petal: 4, bolt: 5, spark: 8, bubble: 10, soap: 10, mist: 11, bead: 12, crown: 13, flame: 14 };   // (up to 5: small glossy charms, lit as everything is)
const GLINT = [2.5, 4];
const SPRAY = srgbToLinear('#eaf8ff'), DROP = srgbToLinear('#bfe8f6'), FIRE = ['#ff5a6e', '#ffd25a', '#6ee0ff', '#b98cff', '#7dffa0', '#fff3e0'].map(srgbToLinear);

/** rand: () -> [0, 1). calm(): no fireworks or shooting stars (they flash). */
export function createFx(rand, calm = () => false) {
  const live = [], events = [], rockets = [], meteors = [];
  let nextShow = 40, nextMeteor = 12, queued = 0, nextRocket = 0, nextGlint = 0;
  const add = (q) => { if (live.length < OWN) live.push({ age: 0, turn: 0, spin: 0, glow: 0, alpha: 1, ...q }); };
  /** A bead of water flung from p: it stretches along its way and is gone where it meets the water (floor) again. */
  const bead = (p, v, size, floor, late = 0, plop = false) => add({ p, v: v.map((q) => q * 1.15), up: -1.45, age: -late, life: 1.4, size, shape: SHAPES.bead, col: [1, 1, 1], floor, plop });
  /** A glowing spark at p, still or drifting, gone in life seconds: the trail a rocket or a falling star leaves. */
  const ember = (p, size, col, life, v = [0, 0, 0]) => add({ p: p.slice(), v, up: -0.05, life, size, shape: SHAPES.spark, col, glow: 1 });
  function launch() {   // a rocket from the sea off the island's west shore (in the sky of the first view), up to where it bursts
    const at = [-10 + 3 * rand(), 3.5 + 2 * rand(), 5 * rand()];
    rockets.push({ p: [at[0] + (rand() - 0.5), 0.8, at[2]], to: at, t: 0, T: 1.1 + 0.4 * rand(), col: FIRE[Math.floor(rand() * FIRE.length)] });
    events.push({ type: 'launch', x: at[0], y: 0.8, z: at[2] });
  }
  function burst(r) {
    const n = 50 + Math.floor(rand() * 30), col2 = FIRE[Math.floor(rand() * FIRE.length)];
    for (let i = 0; i < n; i++) {
      const u = 2 * rand() - 1, a = rand() * Math.PI * 2, s = 2.4 + 0.6 * rand(), c = Math.sqrt(1 - u * u);
      add({ p: r.to.slice(), v: [c * Math.cos(a) * s, u * s, c * Math.sin(a) * s], up: -0.25, drag: 1.6, life: 1.3 + 0.7 * rand(), size: 0.07 + 0.03 * rand(), shape: SHAPES.spark, col: i % 3 ? r.col : col2, glow: 1, trail: 0 });
    }
    events.push({ type: 'burst', x: r.to[0], y: r.to[1], z: r.to[2] });
  }
  return {
    get count() { return live.length; },
    events,
    /** A burst of design colour's shapes from the duck at p. */
    burst(p, colour) {
      const f = DESIGNS[colour].fx, cols = f.colours.map(srgbToLinear);
      for (let i = 0; i < f.n; i++) {
        const a = rand() * Math.PI * 2, s = 0.35 + rand() * 0.45;
        add({ p: [p[0], p[1] + 0.14, p[2]], v: [Math.cos(a) * s, 0.8 + rand() * 0.9, Math.sin(a) * s], up: f.up, life: 1.1 + rand() * 0.8,
          size: 0.022 + rand() * 0.018, ...(f.shape === 'heart' || f.shape === 'drop' ? { turn: (rand() - 0.5) * 0.6, spin: 0 } : { turn: rand() * 6.28, spin: (rand() - 0.5) * 7 }), shape: SHAPES[f.shape], col: cols[i % cols.length],
          ...(f.shape === 'spark' ? { glow: 1 } : f.shape === 'bubble' ? { pops: true, sway: 0.05, flap: rand() } : {}) });   // hearts and drops stay upright
      }
    },
    /** Where something lands in the water at p (speed: how hard it came down): a sheet of water thrown up in a crown, drops
     * torn off its rim, and as the hole closes a column out of the middle, whose own drops fall back in. */
    splash(p, speed) {
      const k = Math.min(2.2, speed), q = Math.sqrt(k), y = p[1];
      if (k > 0.7) add({ p: p.slice(), v: [0, 0, 0], up: 0, life: 0.30 + 0.05 * q, size: 1, crown: [0.082 + 0.018 * q, 0.070 * q], flap: rand(), shape: SHAPES.crown, col: [0, 0, 0] });
      for (let i = 0, n = 10 + Math.round(26 * k); i < n; i++) {   // most of them small
        const a = rand() * Math.PI * 2, late = 0.10 * rand(), r = 0.085 + 0.5 * late, s = (0.26 + 0.62 * rand()) * q;
        bead([p[0] + Math.cos(a) * r, y + 0.02 + 0.3 * late, p[2] + Math.sin(a) * r], [Math.cos(a) * s, (0.55 + 0.95 * rand()) * q, Math.sin(a) * s], 0.0022 + 0.0078 * rand() ** 3, y, late);
      }
      if (k > 1) for (let i = 0; i < 7; i++) bead([p[0], y, p[2]], [(rand() - 0.5) * 0.10, (1.25 - 0.13 * i) * q, (rand() - 0.5) * 0.10], (0.0125 - 0.0012 * i) * Math.min(1.2, q), y, 0.15 + 0.012 * i, i === 0);
    },
    /** A puff off p (house.js, world.js): soap bubbles that wander up and off, smoke, steam, a squirt of air, or the water a duck on
     * the slide throws up before it (along: its way, as fast as it goes). */
    puff({ kind, at, n = 1, big = 1, along = [0, 0] }) {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, s = rand(), out = [Math.cos(a) * s, Math.sin(a) * s];
        if (kind === 'soap') add({ p: [at[0] + out[0] * 0.05, at[1] + 0.02, at[2] + out[1] * 0.05], v: [out[0] * 0.25, 0.2 + 0.2 * rand(), out[1] * 0.25], up: 0.10 + 0.16 * rand(), sway: 0.05 + 0.08 * rand(), life: 4 + 5 * rand(), size: (0.024 + 0.10 * rand() ** 2.4) * big, turn: 0, flap: rand(), pops: true, shape: SHAPES.soap, col: [1, 1, 1], alpha: 1 });
        else if (kind === 'bow') { const side = i % 2 ? 0.30 : -0.30, k = 0.5 + 0.7 * s; bead([at[0] - along[1] * side * 0.15, at[1], at[2] + along[0] * side * 0.15], [along[0] * 0.9 - along[1] * side * k, 0.35 + 0.45 * s, along[1] * 0.9 + along[0] * side * k], 0.004 + 0.005 * rand(), at[1] - 0.02); }
        else if (kind === 'air') add({ p: at.slice(), v: [out[0] * 0.5, 0.1 + 0.3 * rand(), out[1] * 0.5], up: 0.05, life: 0.35 + 0.25 * rand(), size: 0.030, swell: 2.2, flap: rand(), shape: SHAPES.mist, col: [0.95, 0.96, 0.97], alpha: 0.5 });
        else add({ p: [at[0] + out[0] * 0.03, at[1] + 0.02, at[2] + out[1] * 0.03], v: [out[0] * 0.08, 0.10, out[1] * 0.08], up: 0.16 + 0.12 * rand(), sway: 0.03, life: 1.3 + 1.0 * rand(), size: 0.040 + 0.030 * rand(), swell: 2.2, flap: rand(), shape: SHAPES.mist, col: kind === 'smoke' ? [0.34, 0.31, 0.31] : [0.93, 0.95, 0.96], alpha: kind === 'smoke' ? 0.62 : 0.55 });
      }
    },
    /** A glint off each of points (the tops of what is adrift at sea) every GLINT seconds or so. */
    glints(dt, points) {
      if (!points.length || (nextGlint -= dt) > 0) return;
      nextGlint = GLINT[0] + rand() * (GLINT[1] - GLINT[0]);
      for (const p of points) add({ p: p.slice(), v: [0, 0, 0], up: 0, life: 0.9, size: 0.14, turn: rand() * 0.8, spin: 0.6, shape: SHAPES.star, col: SPRAY, glow: 1 });
    },
    /** The night's shows (night: 0 by day, 1 after dark): a shooting star now and then, a few fireworks every minute or two. */
    show(dt, night) {
      if (calm() || night < 0.7) { queued = 0; return; }
      if ((nextMeteor -= dt) < 0) {   // far up and away, falling slantwise
        const a = rand() * Math.PI * 2, d = 240 + 60 * rand(), dir = rand() < 0.5 ? 1 : -1;
        meteors.push({ p: [Math.cos(a) * d, 110 + 50 * rand(), Math.sin(a) * d], v: [-Math.sin(a) * 260 * dir, -90, Math.cos(a) * 260 * dir], t: 0.5 + 0.4 * rand() });
        nextMeteor = 15 + 25 * rand();
      }
      if ((nextShow -= dt) < 0) { queued = 3 + Math.floor(rand() * 4); nextShow = 60 + 60 * rand(); }
      if (queued && (nextRocket -= dt) < 0) { launch(); queued--; nextRocket = 0.8 + 1.4 * rand(); }
    },
    /** Now, whatever the hour: 'fireworks' (a show) or 'meteor' (one falling star soon). */
    cue(kind) { if (kind === 'fireworks') { queued = 4; nextRocket = 0; } else nextMeteor = 0; },
    reset() {
      live.length = 0; events.length = 0; rockets.length = 0; meteors.length = 0;
      nextShow = 40; nextMeteor = 12; queued = 0; nextRocket = 0; nextGlint = 0;
    },
    step(dt) {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i], k = Math.min(1, (r.t += dt) / r.T), e = 1 - (1 - k) * (1 - k);   // slowing as it climbs
        const p = [r.p[0] + (r.to[0] - r.p[0]) * e, r.p[1] + (r.to[1] - r.p[1]) * e, r.p[2] + (r.to[2] - r.p[2]) * e];
        ember(p, 0.035, SPRAY, 0.35);
        if (k >= 1) { burst(r); rockets.splice(i, 1); }
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        for (let k = 0; k < 3; k++) m.p[k] += m.v[k] * dt;
        ember(m.p, 1.6, SPRAY, 0.3);
        if ((m.t -= dt) < 0) meteors.splice(i, 1);
      }
      for (let i = live.length - 1; i >= 0; i--) {
        const q = live[i];
        if ((q.age += dt) > q.life) { live.splice(i, 1); continue; }
        if (q.age < 0 || q.crown) continue;
        if (q.up < 0) { q.v[1] -= 9.8 * 0.45 * -q.up * dt; for (const k of [0, 2]) q.v[k] *= 1 - dt * 0.8; }   // falling, like drops
        else { const e = Math.min(1, dt * 2.5); q.v[0] -= q.v[0] * e; q.v[2] -= q.v[2] * e; q.v[1] += (q.up - q.v[1]) * e; }   // slowing to a float
        if (q.drag) for (let k = 0; k < 3; k++) q.v[k] *= Math.max(0, 1 - dt * q.drag);   // sparks: the air stops them
        if (q.trail !== undefined && (q.trail -= dt) < 0 && q.age < q.life * 0.7) { q.trail = 1 / 40; ember(q.p, q.size * 0.6, q.col, 0.28); }   // each leaves a fading streak
        for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt;
        if (q.sway) { q.p[0] += q.sway * Math.sin(q.age * 1.7 + q.flap * 6) * dt; q.p[2] += q.sway * Math.cos(q.age * 1.3 + q.flap * 9) * dt; }
        if (q.floor !== undefined) { if (q.p[1] < q.floor) { if (q.plop) events.push({ type: 'plop', x: q.p[0], y: q.floor, z: q.p[2] }); live.splice(i, 1); continue; } q.turn = Math.atan2(q.v[0], q.v[2]); q.flap = Math.atan2(q.v[1], Math.hypot(q.v[0], q.v[2])); }
        q.turn += q.spin * dt;
      }
    },
    /** Write the sprites into buf from base (floats); returns how many. */
    pack(buf, base) {
      live.forEach((q, i) => {
        const t = q.age / q.life, grow = q.glow ? 1 : Math.min(1, Math.max(0, q.age) / (q.shape === SHAPES.bead ? 0.03 : 0.12)), o = base + FX_FLOATS * i;
        if (q.crown) { buf.set([...q.p, 1, q.crown[0] * (0.75 + 0.85 * Math.sqrt(t)), q.crown[1] * 1.6 * Math.sin(Math.PI * t ** 0.7) + 1e-3, t, Math.min(1, (1 - t) * 2.5), q.shape, 0, q.flap, 0], o); return; }   // how wide, how tall, how far along
        buf.set([q.p[0], q.p[1], q.p[2], q.size * grow * (q.pops ? 1 + 0.35 * Math.max(0, (t - 0.985) / 0.015) : q.swell ? 1 + q.swell * t : q.shape < 6 ? Math.min(1, (1 - t) / 0.3) : 1 - 0.3 * t), q.col[0], q.col[1], q.col[2], q.alpha * Math.min(1, (q.shape < 6 ? 9 : 1 - t) / (q.pops ? 0.015 : q.swell ? 0.9 : 0.4)), q.shape, q.turn, q.flap ?? 0, q.glow], o);   // a soap bubble keeps its size, and is gone at once; a charm grows small and is gone
      });
      FLAMES.forEach(([x, y, z, h], i) => buf.set([x, y + h / 2, z, h / 2, 1, 1, 1, 1, SHAPES.flame, 0, i * 0.37 + 0.1, 0], base + FX_FLOATS * (live.length + i)));
      return live.length + FLAMES.length;
    },
  };
}
