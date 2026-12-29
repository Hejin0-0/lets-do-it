import { P } from './layout.js';
import { isleH, isleSd, offshore } from './island.js';
import { PLACEMENTS, CROWNS } from './props.js';
import { daylight } from './daylight.js';

export const CRITTER_MAX = 96;
export const CRITTER = { gull: 6, butterfly: 7, firefly: 8, fish: 9 };
const TAU = Math.PI * 2;
const GULL_SIZE = .42, GULL_COL = [.86, .88, .9], FISH_COL = [.4, .65, .82], EMPTY = [];
const GULL_RINGS = [[0, 8, 2, .7], [-8.5, 1.5, 1.8, 1.8], [2, -8.8, 2, 1.6], [1, 1, 13, 12], [1, 1, 13, 12]];
const flowers = PLACEMENTS.filter(p => ['flowerbush', 'oleander', 'potflower'].includes(p.model) && p.at[2] > P.COLS + .5);
const colours = [[1, .22, .025], [1, .8, .08], [.08, .45, 1], [.9, .93, 1]];
const dry = (x, z) => isleSd(x, z) < -.4 && isleH(x, z) > P.SEA + .15 && P.mainD(x, z) > .3 && P.roundD(x, z) > .3;
const targetAlpha = (q, night) => q.shape === CRITTER.firefly ? P.ss(.08, .7, night) : 1 - P.ss(.08, .7, night);

/** rand: () -> [0, 1); all elapsed time comes from step. */
export function createCritters(rand) {
  const live = [], events = [];
  let time = 0, fish = null, wait = 4 + rand() * 6;
  function add(shape, size, col, x = 0, z = 0) {
    const q = { shape, size, col, x, y: isleH(x, z) + .4, z, ax: x, az: z, alpha: 0, turn: 0, flap: rand(), glow: 0,
      phase: rand() * TAU, rate: .8 + rand() * .4, bright: .2 + rand() * .3, dark: 1 + rand() * 3 };
    live.push(q); return q;
  }
  for (let i = 0; i < 5; i++) add(CRITTER.gull, GULL_SIZE, GULL_COL);
  for (let i = 0; i < 8; i++) {
    const p = flowers[Math.floor(rand() * flowers.length)];
    add(CRITTER.butterfly, .085, colours[i % colours.length], p.at[0], p.at[2]);
  }
  for (let i = 0; i < 30; i++) {
    let x = -3, z = 2;
    for (let attempt = 0; attempt < 200; attempt++) {
      const a = -4.3 + rand() * 11.5, b = 1.3 + rand() * 4.3;
      if ([0, 1, 2, 3, 4, 5, 6, 7].every(k => dry(a + .35 * Math.cos(k * TAU / 8), b + .35 * Math.sin(k * TAU / 8)))) {
        x = a; z = b; break;
      }
    }
    add(CRITTER.firefly, .05, [.8, 1, .12], x, z);
  }
  function launch() {
    const front = rand() < .65, along = -3 + rand() * 8, out = offshore(front, along) + .2;
    const angle = rand() * TAU, dx = .6 * Math.cos(angle), dz = .6 * Math.sin(angle);
    const x = front ? along : out, z = front ? out : along;
    // Check the whole splash corridor, not just its centre on the coast's noisy edge.
    for (let i = 0; i <= 12; i++) {
      const a = x + dx * i / 12, b = z + dz * i / 12;
      if (isleSd(a, b) < .35 || isleH(a, b) > P.SEA - .18) return;
    }
    fish = { x, z, dx, dz, age: 0, life: .7 };
    events.push({ type: 'fishJump', x, z });
  }
  function moveFirefly(q, t, dt) {
    q.x = q.ax + .2 * Math.sin(t * .4); q.z = q.az + .2 * Math.cos(t * .31);
    q.y = isleH(q.x, q.z) + .55 + .4 * Math.sin(t * .5);
    const blink = (time + q.phase) % (q.bright + q.dark);
    q.glow = blink < q.bright ? Math.sin(Math.PI * blink / q.bright) ** 2 : 0;
    q.flap = (q.flap + dt * q.rate * 5) % 1;
  }
  const ways = new Map();   // the gulls sent for items: where each was last drawn, and the way it went
  function heading({ id, p }) {
    const w = ways.get(id) ?? { x: p[0], z: p[2], way: 0 }, dx = p[0] - w.x, dz = p[2] - w.z;
    if (dx * dx + dz * dz > 1e-8) w.way = Math.atan2(dx, dz);
    w.x = p[0]; w.z = p[2]; ways.set(id, w); return w.way;
  }
  const api = {
    events,
    get count() { return live.length + (fish ? 1 : 0); },
    settle(hour) {
      const night = daylight(hour).night;
      for (const q of live) {
        q.alpha = targetAlpha(q, night);
        if (q.shape === CRITTER.firefly && q.alpha > 0) moveFirefly(q, time * q.rate + q.phase, 0);
      }
    },
    step(dt, hour) {
      if (!Number.isFinite(dt) || dt < 0 || !Number.isFinite(hour)) throw new RangeError('Expected finite hour and non-negative dt');
      time += dt;
      const night = daylight(hour).night, fade = Math.min(1, dt / 1.5);
      for (let i = 0; i < live.length; i++) {
        const q = live[i], t = time * q.rate + q.phase;
        const target = targetAlpha(q, night);
        q.alpha += P.clamp(target - q.alpha, -fade, fade);
        if (q.shape === CRITTER.gull) {
          const a = t * .08, ring = GULL_RINGS[i];   // three circle where the first view sees the sea, two range wide
          q.x = ring[0] + ring[2] * Math.cos(a);
          q.z = ring[1] + ring[3] * Math.sin(a);
          let y = P.SEA + 4.4 + 1.1 * Math.sin(t * .13);
          for (let k = 0; k < CROWNS.length; k++) {
            const c = CROWNS[k], r = c[2];
            y += Math.max(0, c[3] + .2 - y) * P.ss(r + 3, r + .2, Math.hypot(q.x - c[0], q.z - c[1]));   // up over a palm
          }
          q.y = y;
          q.turn = Math.atan2(-ring[2] * Math.sin(a), ring[3] * Math.cos(a));   // the way it goes
          q.glow = Math.min(.5, .24 * q.rate * ring[2] * ring[3] / Math.hypot(ring[2] * Math.sin(a), ring[3] * Math.cos(a)) ** 2);   // leaning in, the more the tighter it turns
          const beats = Math.sin(t * .4) > .4, on = q.flap + dt * q.rate * 1.7;
          q.flap = beats || (q.flap > 0 && on < 1) ? on % 1 : 0;   // a last beat to its end, and then it glides, the wings held out
        } else if (q.shape === CRITTER.butterfly) {
          const flying = P.ss(-.75, -.2, Math.sin(t * .35));
          const x = q.x, z = q.z;
          q.x = q.ax + flying * (.28 * Math.sin(t * 1.1) + .09 * Math.sin(t * 3.7));
          q.z = q.az + flying * (.28 * Math.cos(t * .9) + .09 * Math.sin(t * 2.9));
          q.y = isleH(q.x, q.z) + .3 + flying * (.25 + .2 * Math.sin(t * 2));
          if (dt > 0 && Math.hypot(q.x - x, q.z - z) > .02 * dt) {   // turning to the way it goes, not at once
            const to = Math.atan2(q.x - x, q.z - z) - q.turn;
            q.turn += Math.atan2(Math.sin(to), Math.cos(to)) * Math.min(1, dt * 7);
          }
          q.flap = (q.flap + dt * q.rate * (.3 + flying * 7)) % 1;
        } else if (q.alpha > 0) {
          moveFirefly(q, t, dt);
        }
      }
      let remaining = dt;
      while (remaining > 0) {
        const span = Math.min(remaining, fish ? fish.life - fish.age : wait);
        remaining -= span;
        if (fish) {
          fish.age += span;
          if (fish.age >= fish.life) {
            events.push({ type: 'fishSplash', x: fish.x + fish.dx, z: fish.z + fish.dz });
            fish = null; wait = (4 + rand() * 6) * (1 + 2 * night) - .7;
          }
        } else {
          wait -= span;
          if (wait <= 0) { launch(); if (!fish) wait = 1; }
        }
      }
    },
    /** base is a float offset, as in createFx.pack. Invisible residents retain their slots. gulls: more gulls to draw
     * as these are, [{ p: [x, y, z], flap, alpha }] (the world's summons.gulls, sent for items). */
    pack(buf, base, gulls = EMPTY) {
      let n = 0, o = base;
      for (let i = 0; i < live.length; i++) {
        const q = live[i], c = q.col;
        buf[o] = q.x; buf[o + 1] = q.y; buf[o + 2] = q.z; buf[o + 3] = q.size;
        buf[o + 4] = c[0]; buf[o + 5] = c[1]; buf[o + 6] = c[2]; buf[o + 7] = q.alpha;
        buf[o + 8] = q.shape; buf[o + 9] = q.turn; buf[o + 10] = q.flap; buf[o + 11] = q.glow;
        o += 12; n++;
      }
      const limit = Math.min(gulls.length, CRITTER_MAX - live.length - 1);
      for (let i = 0; i < limit; i++) {
        const g = gulls[i], p = g.p;
        buf[o] = p[0]; buf[o + 1] = p[1]; buf[o + 2] = p[2]; buf[o + 3] = GULL_SIZE;
        buf[o + 4] = GULL_COL[0]; buf[o + 5] = GULL_COL[1]; buf[o + 6] = GULL_COL[2]; buf[o + 7] = g.alpha;
        buf[o + 8] = CRITTER.gull; buf[o + 9] = heading(g); buf[o + 10] = g.flap; buf[o + 11] = 0;
        o += 12; n++;
      }
      if (fish) {
        const u = fish.age / fish.life;
        buf[o] = fish.x + fish.dx * u; buf[o + 1] = P.SEA + 1.2 * u * (1 - u); buf[o + 2] = fish.z + fish.dz * u; buf[o + 3] = .07;
        buf[o + 4] = FISH_COL[0]; buf[o + 5] = FISH_COL[1]; buf[o + 6] = FISH_COL[2]; buf[o + 7] = Math.min(1, u / .08, (1 - u) / .08);
        buf[o + 8] = CRITTER.fish; buf[o + 9] = Math.atan2(1.2 * (1 - 2 * u), .6); buf[o + 10] = (u * 4) % 1; buf[o + 11] = 0;
        n++;
      }
      return n;
    },
  };
  api.step(0, 12);
  return api;
}
