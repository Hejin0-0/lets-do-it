export const hall = { half: 10, end: -15, start: 15, height: 8.25 };
export const clinic = { half: 4.8, end: -29, start: -20, height: 3.85 };
export const lido = { half: 11, end: -62, start: -34, height: 7.65 };
export const spa = { half: 9, end: -91, start: -69, height: 8.8 };
export const rooms = [hall, clinic, lido, spa];
export const passage = 1.4;
export const reception = 0.84;
export const ceramic = { pitch: 0.151, x: 0.02, y: 0.012 };
export const main = { half: 6, end: -11, start: 11, rails: [-6.6, 7.3], level: -2.26 };
export const playPool = { half: 6.5, end: -58, start: -38, rails: [-42, -54], level: -0.12 };
export const bath = { half: 4, end: -86, start: -73, rails: [-75, -84], level: -0.12 };
export const fountain = { z: -88.23, radius: 1.507 };
export const bedLevel = -1.87;
export const clerestory = { width: 12.32, halfWidth: 5.42, paneLength: 8.25 };
export const pools = [main, playPool, bath];
export const risers = { count: 6, width: 3.2, depth: 0.36, height: 0.175 };
export const shallow = -risers.count * risers.height;
export const bottom = -2.55;
export const slope = { high: 4, low: -6.5 };
export const wetStart = slope.low + (main.level - bottom) * (slope.high - slope.low) / (shallow - bottom);
export const blocks = [-4.5, -1.5, 1.5, 4.5];
export const passageEnd = hall.start + 9.6;
export const exits = [
  { x: 3.4, name: '01   ISLAND', href: './index.html' },
  { x: -3.4, name: '02   SANCTUARY', href: './sanctuary.html?lang=en' },
];

export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const poolAt = (z) => pools.find((p) => z > p.end && z < p.start);
export const inPool = ({ x, z }) => Math.abs(x) < (poolAt(z)?.half ?? 0);

export function basin(z) {
  const t = clamp((slope.high - z) / (slope.high - slope.low), 0, 1);
  return shallow + t * (bottom - shallow);
}

export function floorAt({ x, z }) {
  const p = poolAt(z);
  if (!p || Math.abs(x) >= p.half) return 0;
  if (p !== main) return p.level - 1.25;
  const stair = Math.ceil((main.start - z) / risers.depth);
  if (Math.abs(x) < risers.width / 2 && stair <= risers.count) return -stair * risers.height;
  return basin(z);
}

export function ladderRide(start, side, z, t) {
  const { half } = poolAt(z);
  const down = Math.abs(start.x) > half;
  const target = side * (half + (down ? -0.84 : 0.92));
  const deck = down ? start.x : target;
  const water = down ? target : start.x;
  const k = down ? t : 1 - t;
  const dx = side * (half - 0.45);
  const progress = clamp(k * 2.5, 0, 1);
  const x = deck + (dx - deck) * progress + (water - dx) * clamp(5 * k - 4, 0, 1);
  const y = floorAt({ x: water, z }) * clamp((k - 0.28) / 0.72, 0, 1) + (k === 1 ? 0 : 0.15 * Math.sin(k * Math.PI));
  return { x, y, z: start.z + (z - start.z) * Math.min(t * 3, 1) };
}

export function ascent(points) {
  const legs = points.slice(1).map((p, i) => {
    const a = points[i];
    const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z;
    return { a, dx, dy, dz, length: Math.hypot(dx, dy, dz) };
  });
  const length = legs.reduce((sum, leg) => sum + leg.length, 0);
  return (t) => {
    let remaining = t * length;
    for (const leg of legs) {
      if (remaining < leg.length) {
        const k = remaining / leg.length;
        return { x: leg.a.x + k * leg.dx, y: leg.a.y + k * leg.dy, z: leg.a.z + k * leg.dz };
      }
      remaining -= leg.length;
    }
    const { x, y, z } = points.at(-1);
    return { x, y, z };
  };
}

export function stairRide(start, side) {
  const deck = { x: side * (risers.width / 2 - 0.54), y: 0, z: main.start + 0.87 };
  const wet = { ...deck, z: main.start - risers.depth * risers.count - 0.62, y: shallow };
  const up = start.z < main.start - risers.depth * risers.count / 2;
  const route = up ? [wet, deck] : [deck, wet];
  const way = [start];
  if (side * start.x > risers.width / 2) way.push({ ...route[0], x: start.x });
  const travel = ascent([...way, ...route]);
  return (t) => {
    const p = travel(t);
    p.y = floorAt(p);
    return p;
  };
}

const radius = 0.23;
const footprint = (x, z, w, d) => ({ x, z, w: w / 2 + radius, d: d / 2 + radius });
export function footprints(objects) {
  const solids = [];
  for (const { root, solid, leaf } of objects) {
    if (leaf) {
      const { panel, width } = leaf;
      panel.updateWorldMatrix(true, false);
      const m = panel.matrixWorld.elements;
      // Three short spans follow a swinging door more closely than its diagonal bounding box.
      for (const i of [-1, 0, 1]) {
        const w = width / 3;
        solids.push(footprint(m[12] + i * w * m[0], m[14] + i * w * m[2],
          Math.abs(m[0]) * w + 0.102, Math.abs(m[2]) * w + 0.102));
      }
    } else if (solid) {
      root.updateWorldMatrix(true, false);
      const m = root.matrixWorld.elements;
      solids.push(footprint(m[12], m[14], ...solid));
    }
  }
  return solids;
}
const galleryTrim = 0.5;
const fixtures = [
  footprint(0, spa.end + galleryTrim / 2, spa.half * 2, galleryTrim),
  ...[-1, 1].map(side => footprint(side * (spa.half + passage) / 2, spa.start - galleryTrim / 2,
    spa.half - passage, galleryTrim)),
  ...blocks.map((x) => footprint(x, main.end - 0.43, 0.78, 0.8)),
  ...[-1, 1].map((s) => footprint(s * risers.width / 2, 10.2, 0.07, 2.8)),
  footprint(-4.56, -25.82, 0.2, 1.42),
  footprint(-5.72, -12.68, 1.65, 1.76),
  footprint(8.12, -51.98, 3.3, 4.7),
];

export function ladderSides(pool) {
  return pool === playPool ? [-1] : [-1, 1];
}

for (const pool of pools) {
  for (const side of ladderSides(pool)) {
    for (const z of pool.rails) fixtures.push(footprint(side * pool.half, z, 0.93, 0.78));
  }
}

function blocked(blocks, from, x, z) {
  return blocks.some((b) => {
    const margin = Math.min(b.w - Math.abs(b.x - x), b.d - Math.abs(b.z - z));
    if (margin <= 0) return false;
    // A swinging door or a trolley can move into a stationary visitor's space.
    return margin >= Math.min(b.w - Math.abs(b.x - from.x), b.d - Math.abs(b.z - from.z));
  });
}

function withinWalls(x, z, inset) {
  if (z > hall.start - 0.47) return z <= passageEnd + 0.21 && exits.some(e => Math.abs(e.x - x) <= 1 - inset);
  if (z < spa.end + inset || Math.hypot(x, z - fountain.z) < fountain.radius + inset) return false;
  if (Math.abs(z - (hall.end - 1.02)) < 0.34) return Math.abs(x) <= 0.89 - inset;
  if (Math.abs(z - clinic.start) < 0.53) return Math.abs(x) <= reception - inset;
  const room = rooms.find((r) => z < r.start - 0.38 && z > r.end + 0.38);
  return Math.abs(x) <= (room ? room.half - 0.25 : passage) - inset;
}

export function freeSpace(x, z, r, solids) {
  const hit = b => Math.abs(x - b.x) < b.w - radius + r && Math.abs(z - b.z) < b.d - radius + r;
  return withinWalls(x, z, r) && !fixtures.some(hit) && !solids.some(hit);
}

function clearDeck(from, x, z, solids) {
  if (!withinWalls(x, z, radius)) return false;
  if (blocked(fixtures, from, x, z) || blocked(solids, from, x, z)) return false;
  if (Math.abs(x) < risers.width / 2 && z >= main.start - risers.depth * risers.count) return true;
  return !pools.some((p) => {
    const edge = Math.max(Math.abs(x) - p.half, z - p.start, p.end - z);
    return Math.abs(edge) < radius;
  });
}

function allowed(p, x, z, solids) {
  const water = poolAt(p.z);
  if (water && water !== main && Math.abs(p.x) < water.half) {
    return Math.abs(x) < water.half - radius && z > water.end + radius && z < water.start - radius;
  }
  return clearDeck(p, x, z, solids) && Math.abs(floorAt(p) - floorAt({ x, z })) <= 0.2;
}

export function move(p, dx, dz, solids = []) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
  const q = { x: p.x, z: p.z };
  for (let i = 0; i < steps; i++) {
    const x = q.x + dx / steps;
    if (dx && allowed(q, x, q.z, solids)) q.x = x;
    const z = q.z + dz / steps;
    if (dz && allowed(q, q.x, z, solids)) q.z = z;
  }
  return q;
}

export function doorCrossed(from, to) {
  if (from.z < passageEnd && to.z >= passageEnd) return exits.find((door) => Math.abs(door.x - to.x) <= 1 - radius)?.href;
}
