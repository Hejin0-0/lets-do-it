// Hydro Sanctuary duck physics: free 2D rigid-body floating on the two open basins (Upper Pool, Lower Grotto) and
// the closed hydro loop's rails (slide, intake channel, siphon lift, return tube) from circulation.js in between.
// Seeded and stepped by the caller (seed, dt, time), so the same run replays exactly.
//
// Open water is simulated in Blender plan coordinates (bx, by); poses go out in Three.js (x = bx, y = bz, z = -by).
import { sampleSanctuaryCircuit, CIRCUIT_STAGES, CIRCUIT_LAP_SECONDS } from './circulation.js';

const TAU = Math.PI * 2;
const G = 9.81;
const R = 0.22;
const MAX_SUBSTEP = 1 / 60 + 1e-9;
const MAX_SUBSTEPS = 8;
const BLEND = 6;   // 1/s: how soon a duck gone from water to rail, or back, is on its new way: from where it is and at the speed it has
const COUNTED_IMPULSE = 0.02;
// Overlap removed per substep: two ducks dropped onto one spot (a launch onto a duck at the tube mouth) slide apart
// over a few frames instead of jumping 0.2 m in one.
const SEPARATION_RATE = 0.35;
const SEPARATION_MOST = 1.8;   // m/s of it: a duck let go on another moves it aside, never throws it
const RECENT_COLLISIONS = 16;

// circulation.js keeps these private: UPPER_Z and GROTTO_Z, the still-water heights its rails start and end on.
const UPPER_WATER_Y = -0.145;
const GROTTO_WATER_Y = -2.22;

const stageU = (name) => CIRCUIT_STAGES.find((s) => s.name === name);
const LIP_U = 0.35, LIP_END = 0.405, HOP_IN = 2.1;   // where the slide's copper lip begins on the circuit, how far down it a hand reaches, and how fast a duck goes up over the pool's edge onto it (m/s)
const SLIDE_U0 = stageU('slide').u0;
const SLIDE_U1 = stageU('slide').u1;
const LIFT_U0 = stageU('intake_channel').u0;
const DUCK_LENGTH = 0.47, RAIL_SLOWING = 0.35;   // on a rail one behind never comes nearer than its own length, and slows down over this much before it

const UPPER_BOX = { x0: -5.8, x1: 9.8, y0: -2.9, y1: 6.2 };
const GROTTO = { cx: 0.20, cy: -13.20, r: 3.55 };
const WEIR = { bx: -0.82, by: -2.55, half: 0.55, edge: -2.40 };   // where the slide opens in the pool's south edge, half its width, and how near the edge a duck goes over
const INTAKE = { bx: 3.2, by: -13.20, halfWidth: 0.5 };

export const UPPER_FLOATS = [
  { bx: 3.6, by: 2.2, r: 1.30 },   // flamingo
  { bx: 9.2, by: 4.1, r: 1.15 },   // palm island
  { bx: -1.8, by: 4.4, r: 0.75 },  // swim ring
  { bx: 1.6, by: -1.6, r: 0.75 },  // swim ring
  { bx: 7.6, by: -1.5, r: 0.55 },  // beach ball
];
export const GROTTO_FLOATS = [{ bx: 0.2, by: -13.2, r: 1.45 }];

// The current lane the circuit's upper_pool rail follows, from the return-tube mouth to the slide weir lip.
const UPPER_LANE = [[7.40, 1.55], [7.05, 2.55], [5.65, 4.85], [1.30, 4.85], [-0.15, 2.25], [-0.32, -0.45], [-0.78, -2.45]];

const MODES = {
  circuit: { laneSpeed: 0.62, lanePull: 0.55, weirPull: 0.0, wander: 0.10 },
  roam: { laneSpeed: 0.22, lanePull: 0.08, weirPull: 0.30, wander: 0.22 },
};

const DRAG = 1.4;
const MAGNET_RANGE = 1.8;
const MAGNET_PULL = 0.6;
const CROWN_RANGE = 1.4;
const CROWN_PULL = 0.12;

const t = (mass, speedScale, buoyancy, trait) => ({ mass, speedScale, buoyancy, trait });
/** Per design: mass (kg-ish, against collisions and currents), speedScale (how hard it rides currents and slides),
 * buoyancy (bob amplitude) and the emergent trait it brings to the water. */
export const DUCK_TRAITS = {
  '01-classic': t(1.0, 1.0, 1.0, 'standard'),
  '02-mint': t(0.95, 1.0, 1.05, 'standard'),
  '03-cherry': t(0.9, 1.05, 1.1, 'bouncy'),
  '04-daisy': t(0.95, 1.0, 1.05, 'standard'),
  '05-lightning': t(0.9, 1.22, 0.95, 'fast'),
  '06-cow': t(1.35, 0.92, 0.85, 'standard'),
  '07-heart': t(0.95, 1.0, 1.05, 'standard'),
  '08-stars': t(1.0, 1.0, 1.0, 'nocturnal'),
  '09-tiger': t(1.1, 1.22, 0.95, 'fast'),
  '10-lavender': t(0.95, 1.0, 1.05, 'standard'),
  '11-crown': t(1.15, 0.95, 0.95, 'crown'),
  '12-prism': t(1.0, 1.0, 1.0, 'standard'),
  '13-teapot': t(1.3, 0.9, 0.85, 'hearth'),
  '14-terrarium': t(1.25, 0.9, 0.9, 'standard'),
  '15-citrus': t(0.9, 1.05, 1.15, 'bouncy'),
  '16-cloud': t(0.8, 1.22, 1.2, 'fast'),
  '17-bookbinder': t(1.1, 0.95, 0.95, 'standard'),
  '18-ramen': t(1.2, 0.95, 0.9, 'hearth'),
  '19-moon': t(0.85, 1.0, 1.15, 'nocturnal'),
  '20-radio': t(1.2, 0.95, 0.9, 'standard'),
  '21-magnet': t(1.25, 0.95, 0.9, 'magnet'),
  '22-snow-globe': t(1.3, 0.9, 0.85, 'nocturnal'),
  '23-mosaic': t(1.1, 1.0, 0.95, 'standard'),
  '24-lantern': t(1.0, 1.0, 1.0, 'nocturnal'),
  golden_smore: t(1.05, 1.0, 1.0, 'hearth'),
  charred_ember: t(1.15, 0.95, 0.95, 'hearth'),
  custom: t(1.0, 1.0, 1.0, 'standard'),
};
const RESTITUTION = { bouncy: 0.95 };
const BASE_RESTITUTION = 0.8;
const WALL_RESTITUTION = 0.45;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
const wrapU = (u) => ((u % 1) + 1) % 1;
const stageOfU = (u) => (CIRCUIT_STAGES.find((s) => u >= s.u0 && u < s.u1) || CIRCUIT_STAGES[CIRCUIT_STAGES.length - 1]).name;
const isFreeStage = (name) => name === 'upper_pool' || name === 'grotto';

/** Nearest point on the upper current lane to (px, py), with the lane's direction there. */
function nearestOnLane(px, py, out) {
  let best = Infinity;
  for (let i = 0; i < UPPER_LANE.length - 1; i++) {
    const [ax, ay] = UPPER_LANE[i];
    const [bx, by] = UPPER_LANE[i + 1];
    const sx = bx - ax, sy = by - ay;
    const len2 = sx * sx + sy * sy;
    const k = Math.max(0, Math.min(1, ((px - ax) * sx + (py - ay) * sy) / len2));
    const qx = ax + sx * k, qy = ay + sy * k;
    const d2 = (px - qx) ** 2 + (py - qy) ** 2;
    if (d2 < best) {
      best = d2;
      const len = Math.sqrt(len2);
      out.qx = qx; out.qy = qy; out.tx = sx / len; out.ty = sy / len;
    }
  }
  return out;
}

const atMouth = (a) => Math.abs(a.bx - WEIR.bx) < WEIR.half;
const byLip = (a) => Math.hypot(a.bx - WEIR.bx, a.by + 3.0) < 1.35;

/**
 * Create the sanctuary's duck simulation.
 * mode 'circuit': ducks follow the current lane to the slide weir; 'roam': they wander the Upper Pool and only drift
 * toward the weir. Either way every duck that reaches the weir rides the whole loop back.
 */
export function createSanctuaryPhysics({ seed = 4201, mode = 'circuit' } = {}) {
  if (!MODES[mode]) throw new Error(`Unknown mode '${mode}'. Use 'circuit' or 'roam'.`);
  const rng = mulberry32(seed);
  const tune = MODES[mode];
  const agents = [];
  const outs = [];
  const events = [];
  const vortices = [];
  const lane = { qx: 0, qy: 0, tx: 0, ty: 0 };
  const stats = { collisionCount: 0, slideEntries: 0, splashCount: 0, lapsCompleted: 0, skimCount: 0, recentCollisions: [] };

  function placeFree(a, stage, bx, by, vbx, vby) {
    a.stage = stage; a.bx = bx; a.by = by; a.vbx = vbx; a.vby = vby; a.tStage = 0;
  }

  function placeRail(a, u) {
    a.stage = 'rail'; a.u = u; a.tStage = 0;
  }

  function addDuck({ id, designId = '01-classic', name = '', hex = '#ffd84a', hat = 0, initialStage, u, x, z } = {}) {
    if (id === undefined || id === null) throw new Error('addDuck needs an id.');
    if (agents.some((a) => a.id === id)) throw new Error(`Duck '${id}' is already in the water. removeDuck it first.`);
    const traits = DUCK_TRAITS[designId] || DUCK_TRAITS.custom;
    const a = {
      id, designId, name, hex, hat, ...traits,
      restitution: RESTITUTION[traits.trait] ?? BASE_RESTITUTION,
      stage: 'upper_pool', u: 0, bx: 0, by: 0, vbx: 0, vby: 0, tStage: 0,
      heading: 0, hopY: 0, hopV: 0, squish: 0, crownBy: null, held: false,
      skimBounces: 0, steerBx: 0, steerBy: 0,
      wander: rng() * TAU, phase: rng() * TAU, lapCount: 0,
      blendPending: false, hasOut: false, off: [0, 0, 0, 0, 0, 0], way: [0, 0, 0, 0, 0, 0], v: [0, 0, 0],
      out: {
        id, designId, name, hex, hat, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, scale: 1,
        stage: 'upper_pool', hopY: 0, squish: 0, trait: traits.trait, emitSteam: traits.trait === 'hearth', glowStrength: 0, lapCount: 0,
      },
    };
    const freeStage = initialStage === 'upper_pool' || initialStage === 'grotto' || initialStage === undefined;
    if (freeStage && Number.isFinite(x) && Number.isFinite(z)) {
      const inGrotto = initialStage === 'grotto' || (initialStage === undefined && Math.hypot(x - GROTTO.cx, -z - GROTTO.cy) < GROTTO.r);
      placeFree(a, inGrotto ? 'grotto' : 'upper_pool', x, -z, 0, 0);
    } else {
      const range = initialStage ? stageU(initialStage) : stageU('upper_pool');
      if (!range) throw new Error(`Unknown stage '${initialStage}'. Use one of ${CIRCUIT_STAGES.map((s) => s.name).join(', ')}.`);
      const uu = Number.isFinite(u) ? wrapU(u) : range.u0 + rng() * (range.u1 - range.u0);
      const stage = stageOfU(uu);
      if (isFreeStage(stage)) {
        const p = sampleSanctuaryCircuit(uu, 0, 0);
        placeFree(a, stage, p.x, -p.z, 0, 0);
        a.heading = p.yaw;
      } else {
        placeRail(a, uu);
      }
    }
    agents.push(a);
    outs.push(a.out);
    writePose(a, 0, 0, 0);
    return a.out;
  }

  function removeDuck(id) {
    const i = agents.findIndex((a) => a.id === id);
    if (i < 0) return false;
    agents.splice(i, 1);
    outs.splice(i, 1);
    return true;
  }

  function applyImpulse(id, vx, vz, hop = 0.25) {
    const a = agents.find((d) => d.id === id);
    if (!a || a.stage === 'rail') return false;
    a.vbx += vx / a.mass;
    a.vby -= vz / a.mass;
    if (hop > 0 && a.hopY <= 1e-3) a.hopV = Math.max(a.hopV, Math.sqrt(2 * G * hop));
    a.squish = Math.max(a.squish, 0.18);
    return true;
  }

  function radialWave(bx, by, radius, strength) {
    let n = 0;
    for (const a of agents) {
      if (a.stage === 'rail') continue;
      const dx = a.bx - bx, dy = a.by - by;
      const d = Math.hypot(dx, dy);
      if (d >= radius) continue;
      const nx = d > 1e-6 ? dx / d : 0, ny = d > 1e-6 ? dy / d : 0;   // the duck that made it bobs where it is
      const f = strength * (1 - d / radius);
      a.vbx += (nx * f) / a.mass;
      a.vby += (ny * f) / a.mass;
      if (a.hopY <= 1e-3) a.hopV = Math.max(a.hopV, f * 0.6);
      n++;
    }
    return n;
  }

  const applyRadialWave = (x, z, radius, strength) => radialWave(x, -z, radius, strength);

  function addVortex(x, z, strength = 2.4, radius = 3.2, duration = 4.5) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    vortices.push({
      bx: x,
      by: -z,
      strength: Math.max(-5, Math.min(5, strength)),
      radius: Math.max(0.8, Math.min(6.0, radius)),
      age: 0,
      duration: Math.max(0.4, Math.min(10, duration)),
    });
    if (vortices.length > 6) vortices.shift();
    return true;
  }

  function steerDuck(id, fx, fz) {
    const a = agents.find((d) => d.id === id);
    if (!a || a.stage === 'rail' || a.held) return false;
    a.steerBx += Math.max(-1.5, Math.min(1.5, Number(fx) || 0));
    a.steerBy += Math.max(-1.5, Math.min(1.5, -(Number(fz) || 0)));
    return true;
  }

  function applyConeBlast(x, z, yaw, range = 2.8, halfAngleRad = 0.65, strength = 2.4) {
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const cosLimit = Math.cos(halfAngleRad);
    const hitIds = [];
    for (const a of agents) {
      if (a.stage === 'rail' || a.held) continue;
      const ax = a.bx;
      const az = -a.by;
      const dx = ax - x;
      const dz = az - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08 || dist > range) continue;
      const dotFwd = (dx * dirX + dz * dirZ) / dist;
      if (dotFwd < cosLimit) continue;
      const falloff = 1 - dist / range;
      const f = (strength * (0.45 + 0.55 * falloff)) / a.mass;
      a.vbx += (dx / dist) * f;
      a.vby -= (dz / dist) * f;
      if (a.hopY <= 1e-3) a.hopV = Math.max(a.hopV, 0.8 + falloff * 0.9);
      a.squish = Math.max(a.squish, 0.22);
      hitIds.push(a.id);
    }
    return hitIds;
  }

  function grabDuck(id) {
    const a = agents.find((d) => d.id === id);
    if (!a || a.stage === 'rail') return false;
    a.held = true;
    a.sent = false;
    a.vbx = 0;
    a.vby = 0;
    a.hopY = 0.34;
    a.hopV = 0;
    a.squish = 0.16;
    return true;
  }

  function moveGrabbedDuck(id, x, z) {
    const a = agents.find((d) => d.id === id);
    if (!a || !a.held) return false;
    const bx = Number.isFinite(x) ? x : a.bx;
    const by = Number.isFinite(z) ? -z : a.by;
    const dx = bx - a.bx;
    const dz = (-by) - (-a.by);
    if (Math.hypot(dx, dz) > 0.01) {
      a.heading = Math.atan2(dx, dz);
    }
    a.bx = bx;
    a.by = by;
    if (a.stage === 'upper_pool') {
      if (!byLip(a)) constrain(a);
    } else {
      constrain(a);
    }
    a.vbx = 0;
    a.vby = 0;
    a.hopY = 0.34;
    return true;
  }

  function releaseGrabbedDuck(id, vx = 0, vz = 0) {
    const a = agents.find((d) => d.id === id);
    if (!a || !a.held) return { ok: false, launchedSlide: false, x: 0, z: 0 };
    a.held = false;
    if (a.stage === 'upper_pool' && byLip(a)) {   // by the slide's lip or over the slide: down it goes from there, at once or when the way is clear
      let u = LIP_U;
      while (u < LIP_END && sampleSanctuaryCircuit(u, 0, 0).z < -a.by) u += 0.005;
      const waits = !clearAt(u);
      a.hopV = 0;
      a.squish = 0.22;
      a.sent = a.blendPending = true;
      if (waits) constrain(a);
      else sendDown(a, u);
      return { ok: true, launchedSlide: true, waits, x: a.bx, z: -a.by };
    }
    constrain(a);
    const spd = Math.hypot(vx, vz);
    const cap = spd > 4.5 ? 4.5 / spd : 1.0;
    a.vbx = (Number.isFinite(vx) ? vx : 0) * cap;
    a.vby = -(Number.isFinite(vz) ? vz : 0) * cap;
    if (spd > 0.12) a.heading = Math.atan2(a.vbx, -a.vby);
    const skimCount = spd > 3.3 ? 3 : spd > 2.2 ? 2 : 0;
    a.skimBounces = skimCount;
    a.hopV = skimCount > 0 ? Math.max(0.85, Math.min(1.6, spd * 0.34)) : -0.35;
    a.squish = 0.24;
    radialWave(a.bx, a.by, 1.35, 0.65);
    return { ok: true, launchedSlide: false, x: a.bx, z: -a.by, skimCount };
  }

  function cancelGrab(id) {
    const a = agents.find((d) => d.id === id);
    if (!a || !a.held) return false;
    a.held = false;
    constrain(a);
    a.vbx = 0;
    a.vby = 0;
    a.hopY = 0.04;
    a.hopV = 0;
    return true;
  }

  function steerAround(a, floats, cx, cy, acc) {
    for (const o of floats) {
      const dx = a.bx - o.bx, dy = a.by - o.by;
      const d = Math.hypot(dx, dy) || 1e-6;
      const rr = o.r + R;
      if (d > rr + 0.9) continue;
      const nx = dx / d, ny = dy / d;
      const s = Math.min(1.5, 1 - (d - rr) / 0.9);
      let tx = -ny, ty = nx;
      if (tx * cx + ty * cy < 0) { tx = -tx; ty = -ty; }
      acc.x += nx * 1.6 * s * s + tx * 0.8 * s;
      acc.y += ny * 1.6 * s * s + ty * 0.8 * s;
    }
  }

  const acc = { x: 0, y: 0 };

  function waterForces(a, h) {
    acc.x = 0; acc.y = 0;
    let cx, cy;
    if (a.stage === 'upper_pool') {
      nearestOnLane(a.bx, a.by, lane);
      let px = (lane.qx - a.bx) * tune.lanePull, py = (lane.qy - a.by) * tune.lanePull;
      const pl = Math.hypot(px, py);
      if (pl > 0.5) { px *= 0.5 / pl; py *= 0.5 / pl; }
      cx = (lane.tx * tune.laneSpeed + px) * a.speedScale;
      cy = (lane.ty * tune.laneSpeed + py) * a.speedScale;
      if (tune.weirPull > 0) {
        const wx = WEIR.bx - a.bx, wy = WEIR.by - a.by;
        const wd = Math.hypot(wx, wy) || 1e-6;
        const k = tune.weirPull * Math.max(0.15, 1 - wd / 6);
        cx += (wx / wd) * k; cy += (wy / wd) * k;
      }
      const wallZone = 0.5;
      const lx = a.bx - (UPPER_BOX.x0 + R), hx = UPPER_BOX.x1 - R - a.bx;
      const ly = a.by - (UPPER_BOX.y0 + R), hy = UPPER_BOX.y1 - R - a.by;
      if (lx < wallZone) acc.x += 1.2 * (1 - lx / wallZone);
      if (hx < wallZone) acc.x -= 1.2 * (1 - hx / wallZone);
      if (ly < wallZone && !atMouth(a)) acc.y += 1.2 * (1 - ly / wallZone);
      if (hy < wallZone) acc.y -= 1.2 * (1 - hy / wallZone);
      steerAround(a, UPPER_FLOATS, cx, cy, acc);
    } else {
      // The grotto's whirlpool turns clockwise (the circuit's grotto rail runs to decreasing angle) and slowly
      // widens each duck's orbit until it reaches the East Intake.
      const rx = a.bx - GROTTO.cx, ry = a.by - GROTTO.cy;
      const r = Math.hypot(rx, ry) || 1e-6;
      const targetR = 2.0 + 1.4 * Math.min(1, a.tStage / 14);
      const swirl = 1.25 * a.speedScale;
      const radial = (targetR - r) * 1.5;
      cx = (ry / r) * swirl + (rx / r) * radial;
      cy = (-rx / r) * swirl + (ry / r) * radial;
      steerAround(a, GROTTO_FLOATS, cx, cy, acc);
    }
    a.wander += (rng() - 0.5) * 3 * h;
    acc.x += Math.cos(a.wander) * tune.wander + ((cx - a.vbx) * DRAG) / a.mass + a.steerBx;
    acc.y += Math.sin(a.wander) * tune.wander + ((cy - a.vby) * DRAG) / a.mass + a.steerBy;
    if (vortices.length > 0) {
      for (let i = 0; i < vortices.length; i++) {
        const v = vortices[i];
        const dx = a.bx - v.bx;
        const dy = a.by - v.by;
        const d = Math.hypot(dx, dy);
        if (d >= v.radius || d < 0.08) continue;
        const decay = 1 - v.age / v.duration;
        const fall = (1 - d / v.radius) * decay;
        const tx = -dy / d;
        const ty = dx / d;
        const swirl = (v.strength * fall) / a.mass;
        acc.x += tx * swirl - (dx / d) * Math.abs(swirl) * 0.28;
        acc.y += ty * swirl - (dy / d) * Math.abs(swirl) * 0.28;
      }
    }
  }

  function traitForces(h) {
    for (const a of agents) a.crownBy = null;
    for (const m of agents) {
      if (m.stage === 'rail' || (m.trait !== 'magnet' && m.trait !== 'crown')) continue;
      const range = m.trait === 'magnet' ? MAGNET_RANGE : CROWN_RANGE;
      const pull = m.trait === 'magnet' ? MAGNET_PULL : CROWN_PULL;
      for (const a of agents) {
        if (a === m || a.stage !== m.stage || a.held) continue;
        const dx = m.bx - a.bx, dy = m.by - a.by;
        const d = Math.hypot(dx, dy);
        if (d >= range || d < 1e-6) continue;
        const f = pull * (1 - d / range) * h;
        a.vbx += (dx / d) * f;
        a.vby += (dy / d) * f;
        if (m.trait === 'crown') a.crownBy = m;
      }
    }
  }

  /** On its way out of a pool or into one, at the slide's lip or its foot or in the channel's mouth: the others go round it, it goes on. */
  const atEdge = (a) => a.stage === 'rail' && (a.u < SLIDE_U0 || (a.u > SLIDE_U1 - 0.012 && a.u < SLIDE_U1) || (a.u >= LIFT_U0 && a.u < LIFT_U0 + 0.02));

  function collide(h, t) {
    for (const a of agents) if (atEdge(a)) { a.bx = a.out.x; a.by = -a.out.z; a.vbx = a.vby = 0; }
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.held || (a.stage === 'rail' && !atEdge(a))) continue;
      for (let j = i + 1; j < agents.length; j++) {
        const b = agents[j];
        if (b.held || (b.stage === 'rail' && !atEdge(b))) continue;
        let dx = b.bx - a.bx, dy = b.by - a.by;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-9) { dx /= d; dy /= d; } else { dx = 1; dy = 0; }
        const overlap = Math.min((2 * R - d) * SEPARATION_RATE, SEPARATION_MOST * h);
        const ma = atEdge(a) ? 1e6 : a.mass, mb = atEdge(b) ? 1e6 : b.mass, msum = ma + mb;
        a.bx -= dx * overlap * (mb / msum); a.by -= dy * overlap * (mb / msum);
        b.bx += dx * overlap * (ma / msum); b.by += dy * overlap * (ma / msum);
        const vn = (b.vbx - a.vbx) * dx + (b.vby - a.vby) * dy;
        if (vn >= 0) continue;
        const e = (a.restitution + b.restitution) * 0.5;
        const J = (-(1 + e) * vn) / (1 / ma + 1 / mb);
        a.vbx -= (J * dx) / ma; a.vby -= (J * dy) / ma;
        b.vbx += (J * dx) / mb; b.vby += (J * dy) / mb;
        if (J < COUNTED_IMPULSE) continue;
        for (const q of [a, b]) {
          q.squish = Math.max(q.squish, Math.min(0.3, J * 0.4));
          if (q.trait === 'bouncy' && q.hopY <= 1e-3) q.hopV = Math.max(q.hopV, Math.min(2.2, J * 3));
        }
        stats.collisionCount++;
        const ev = { type: 'collision', a: a.id, b: b.id, impulse: J, x: (a.bx + b.bx) * 0.5, z: -(a.by + b.by) * 0.5, time: t };
        events.push(ev);
        stats.recentCollisions.push(ev);
        if (stats.recentCollisions.length > RECENT_COLLISIONS) stats.recentCollisions.shift();
      }
    }
  }

  function pushOut(a, floats) {
    for (const o of floats) {
      const dx = a.bx - o.bx, dy = a.by - o.by;
      const d = Math.hypot(dx, dy);
      const rr = o.r + R;
      if (d >= rr) continue;
      const nx = d > 1e-9 ? dx / d : 1, ny = d > 1e-9 ? dy / d : 0;
      a.bx = o.bx + nx * rr; a.by = o.by + ny * rr;
      const vn = a.vbx * nx + a.vby * ny;
      if (vn < 0) { a.vbx -= (1 + WALL_RESTITUTION) * vn * nx; a.vby -= (1 + WALL_RESTITUTION) * vn * ny; }
    }
  }

  function constrain(a) {
    if (a.stage === 'upper_pool') {
      pushOut(a, UPPER_FLOATS);
      if (a.bx < UPPER_BOX.x0 + R) { a.bx = UPPER_BOX.x0 + R; if (a.vbx < 0) a.vbx *= -WALL_RESTITUTION; }
      if (a.bx > UPPER_BOX.x1 - R) { a.bx = UPPER_BOX.x1 - R; if (a.vbx > 0) a.vbx *= -WALL_RESTITUTION; }
      if (a.by < UPPER_BOX.y0 + R) { a.by = UPPER_BOX.y0 + R; if (a.vby < 0) a.vby *= -WALL_RESTITUTION; }
      if (a.by > UPPER_BOX.y1 - R) { a.by = UPPER_BOX.y1 - R; if (a.vby > 0) a.vby *= -WALL_RESTITUTION; }
    } else {
      pushOut(a, GROTTO_FLOATS);
      const rx = a.bx - GROTTO.cx, ry = a.by - GROTTO.cy;
      const r = Math.hypot(rx, ry);
      const lim = GROTTO.r - R;
      if (r > lim) {
        const nx = rx / r, ny = ry / r;
        a.bx = GROTTO.cx + nx * lim; a.by = GROTTO.cy + ny * lim;
        const vn = a.vbx * nx + a.vby * ny;
        if (vn > 0) { a.vbx -= (1 + WALL_RESTITUTION) * vn * nx; a.vby -= (1 + WALL_RESTITUTION) * vn * ny; }
      }
    }
  }

  /** How much of its own pace a duck at u on a rail (the slide; the channel, the lift and the tube) keeps behind the one before
   * it: 1 with the way clear, 0 a duck's length off. */
  function railPace(u) {
    const p = sampleSanctuaryCircuit(u, 0, 0), end = u < SLIDE_U1 ? SLIDE_U1 : 1;
    let pace = 1;
    for (const b of agents) {
      if (b.stage !== 'rail' || b.u <= u || b.u >= end) continue;
      const q = sampleSanctuaryCircuit(b.u, 0, 0);
      pace = Math.min(pace, Math.max(0, (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) - DUCK_LENGTH) / RAIL_SLOWING));
    }
    return pace;
  }

  /** Whether there is room for one more on the rails at u. */
  const clearAt = (u) => {
    const p = sampleSanctuaryCircuit(u, 0, 0);
    return agents.every((b) => { if (b.stage !== 'rail') return true; const q = sampleSanctuaryCircuit(b.u, 0, 0); return Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > DUCK_LENGTH + 0.4 * RAIL_SLOWING; });
  };

  /** Onto the slide, from wherever near its lip the duck is: up over the pool's edge in a hop, or down out of the hand. */
  function sendDown(a, u = LIP_U) {
    placeRail(a, u);
    if (a.hopY <= 1e-3) a.hopV = HOP_IN;
    a.sent = false;
    a.blendPending = true;
    stats.slideEntries++;
  }

  function railVelocity(u, speedScale) {
    const du = 0.003, to = u >= LIFT_U0 && u < LIFT_U0 + du ? LIFT_U0 + du : u;   // (never back over the channel's start: there the round pool turns)
    const p = sampleSanctuaryCircuit(to, 0, 0);
    const q = sampleSanctuaryCircuit(to - du, 0, 0);
    const dt = (du * CIRCUIT_LAP_SECONDS) / speedScale;
    return { x: p.x, y: p.y, z: p.z, vx: (p.x - q.x) / dt, vy: (p.y - q.y) / dt, vz: (p.z - q.z) / dt };
  }

  function transitions(t) {
    for (const a of agents) {
      if (a.held) continue;
      if (a.sent && !byLip(a)) { a.sent = false; events.push({ type: 'strayed', id: a.id, time: t }); }   // washed away while it waited
      if (a.stage === 'upper_pool' && (a.sent || (a.by < WEIR.edge && atMouth(a))) && clearAt(LIP_U)) {
        sendDown(a);
        events.push({ type: 'slide', id: a.id, x: a.bx, z: -a.by, time: t });
      } else if (a.stage === 'grotto' && a.bx > INTAKE.bx && Math.abs(a.by - INTAKE.by) < INTAKE.halfWidth && clearAt(LIFT_U0)) {
        placeRail(a, LIFT_U0);
        a.blendPending = true;
      }
    }
  }

  function advanceRails(h, t, slideSpeedMult = 1.0) {
    for (const a of agents) {
      if (a.stage !== 'rail') continue;
      const before = a.u;
      const onSlide = before >= SLIDE_U0 && before < SLIDE_U1;
      const mult = (onSlide ? slideSpeedMult : 1.0) * railPace(a.u);
      a.u += (h * a.speedScale * mult) / CIRCUIT_LAP_SECONDS;
      if (before < SLIDE_U1 && a.u >= SLIDE_U1) {
        const v = railVelocity(SLIDE_U1 - 1e-6, a.speedScale);
        placeFree(a, 'grotto', v.x, -v.z, v.vx, -v.vz);
        a.heading = Math.atan2(v.vx, v.vz);
        a.squish = 0.3;
        a.blendPending = true;
        stats.splashCount++;
        radialWave(a.bx, a.by, 1.0, 0.6);
        events.push({ type: 'splash', id: a.id, x: v.x, z: v.z, strength: Math.hypot(v.vx, v.vz), time: t });
      } else if (a.u >= 1) {
        const v = railVelocity(1 - 1e-6, a.speedScale);
        placeFree(a, 'upper_pool', v.x, -v.z, v.vx, -v.vz);
        a.heading = Math.atan2(v.vx, v.vz);
        a.hopY = Math.max(0, v.y - UPPER_WATER_Y);
        a.hopV = v.vy;
        a.blendPending = true;
        a.lapCount++;
        stats.lapsCompleted++;
        stats.splashCount++;
        radialWave(a.bx, a.by, 1.3, 0.9);
        events.push({ type: 'launch', id: a.id, x: v.x, z: v.z, strength: Math.hypot(v.vx, v.vz), time: t });
      }
    }
  }

  function substep(h, t, slideSpeedMult = 1.0) {
    for (let i = vortices.length - 1; i >= 0; i--) {
      vortices[i].age += h;
      if (vortices[i].age >= vortices[i].duration) vortices.splice(i, 1);
    }
    traitForces(h);
    for (const a of agents) {
      if (a.stage === 'rail' || a.held) continue;
      waterForces(a, h);
      a.vbx += acc.x * h;
      a.vby += acc.y * h;
      a.bx += a.vbx * h;
      a.by += a.vby * h;
      a.tStage += h;
    }
    collide(h, t);
    for (const a of agents) if (a.stage !== 'rail' && !a.held) constrain(a);
    transitions(t);
    advanceRails(h, t, slideSpeedMult);
    for (const a of agents) {
      if (!a.held && (a.hopY > 0 || a.hopV > 0)) {
        a.hopV -= G * h;
        a.hopY += a.hopV * h;
        if (a.hopY <= 0) {
          const impactV = a.hopV;
          if (impactV < -0.4) a.squish = Math.max(a.squish, Math.min(0.35, -impactV * 0.1));
          a.hopY = 0;
          if (a.skimBounces > 0 && a.stage !== 'rail' && Math.hypot(a.vbx, a.vby) > 0.7) {
            a.skimBounces -= 1;
            stats.skimCount++;
            a.hopV = Math.max(0.65, Math.min(1.5, Math.abs(impactV) * 0.58 + 0.35));
            radialWave(a.bx, a.by, 1.15, 0.55);
            events.push({ type: 'skim', id: a.id, x: a.bx, z: -a.by, remaining: a.skimBounces, time: t });
          } else {
            a.skimBounces = 0;
            a.hopV = 0;
          }
        }
      }
      a.squish *= Math.exp(-h * 7);
    }
  }

  function writePose(a, dt, time, night) {
    const o = a.out;
    let x, y, z, yaw, pitch, roll, stage;
    if (a.stage === 'rail') {
      const p = sampleSanctuaryCircuit(a.u, time, a.phase);
      x = p.x; y = p.y + a.hopY; z = p.z; yaw = p.yaw; pitch = p.pitch; roll = p.roll;
      stage = a.u < SLIDE_U0 ? 'slide' : stageOfU(wrapU(a.u));   // (its lip is the slide too)
      a.heading = yaw;
    } else {
      const waterY = a.stage === 'upper_pool' ? UPPER_WATER_Y : GROTTO_WATER_Y;
      const vx = a.vbx, vz = -a.vby;
      let target = Math.hypot(vx, vz) > 0.05 ? Math.atan2(vx, vz) : a.heading;
      let crownBob = 0;
      if (a.crownBy) {
        target = Math.atan2(a.crownBy.bx - a.bx, -(a.crownBy.by - a.by));
        crownBob = 0.02 * Math.sin(time * 5 + a.phase);
      }
      const turn = wrapAngle(target - a.heading);
      const maxTurn = 4 * dt;
      a.heading = wrapAngle(a.heading + Math.max(-maxTurn, Math.min(maxTurn, turn)));
      x = a.bx; z = -a.by;
      y = waterY + Math.sin(time * 2.2 + x * 0.6 + z * 0.5 + a.phase) * 0.026 * a.buoyancy + a.hopY + crownBob;
      yaw = a.heading;
      pitch = Math.cos(time * 2.1 + a.phase) * 0.045 - a.squish * 0.3;
      roll = Math.sin(time * 1.8 + a.phase) * 0.055;
      stage = a.stage;
    }
    const { off, way } = a;
    if (a.blendPending && a.hasOut) {
      const to = a.stage === 'rail' ? railVelocity(a.u, a.speedScale) : { vx: a.vbx, vy: 0, vz: -a.vby };
      off[0] = o.x - x; off[1] = o.y - y; off[2] = o.z - z;
      off[3] = wrapAngle(o.yaw - yaw); off[4] = o.pitch - pitch; off[5] = o.roll - roll;
      way[0] = a.v[0] - to.vx; way[1] = a.v[1] - to.vy - a.hopV; way[2] = a.v[2] - to.vz; way[3] = way[4] = way[5] = 0;
    }
    a.blendPending = false;
    const e = Math.exp(-BLEND * dt);
    for (let i = 0; i < 6; i++) { const s = (way[i] + BLEND * off[i]) * dt; off[i] = (off[i] + s) * e; way[i] = (way[i] - BLEND * s) * e; }
    x += off[0]; y += off[1]; z += off[2]; yaw += off[3]; pitch += off[4]; roll += off[5];

    const { v } = a;
    if (a.hasOut && dt > 0) { v[0] = (x - o.x) / dt; v[1] = (y - o.y) / dt; v[2] = (z - o.z) / dt; }
    if (a.stage === 'rail') {
      o.vx = v[0];
      o.vz = v[2];
    } else {
      o.vx = a.vbx;
      o.vz = -a.vby;
    }
    o.x = x; o.y = y; o.z = z; o.yaw = yaw; o.pitch = pitch; o.roll = roll;
    o.stage = stage;
    o.hopY = a.hopY;
    o.squish = a.squish;
    o.glowStrength = a.trait === 'nocturnal' ? night : 0;
    o.lapCount = a.lapCount;
    a.hasOut = true;
  }

  /**
   * Advance by dt seconds to `time` (the clock the bob and sway read). Returns this step's events, reused next step:
   * { type: 'collision', a, b, impulse, x, z } | { type: 'splash' | 'launch', id, x, z, strength } |
   * { type: 'slide', id, x, z }.
   */
  function step(dt, time, { night = 0, slideSpeedMult = 1.0 } = {}) {
    events.length = 0;
    if (!(dt > 0)) return events;
    const n = Math.min(MAX_SUBSTEPS, Math.ceil(dt / MAX_SUBSTEP));
    const h = dt / n;
    for (let i = 1; i <= n; i++) substep(h, time - dt + h * i, slideSpeedMult);
    for (const a of agents) {
      a.steerBx = 0;
      a.steerBy = 0;
      writePose(a, dt, time, night);
    }
    return events;
  }

  return {
    addDuck,
    removeDuck,
    applyImpulse,
    applyRadialWave,
    addVortex,
    steerDuck,
    applyConeBlast,
    grabDuck,
    moveGrabbedDuck,
    releaseGrabbedDuck,
    cancelGrab,
    step,
    /** The ducks' poses, live: step() updates these objects in place. */
    getDucks: () => outs,
    getStats: () => ({ ...stats, ducks: agents.length, activeVortices: vortices.length, recentCollisions: stats.recentCollisions.slice() }),
  };
}
