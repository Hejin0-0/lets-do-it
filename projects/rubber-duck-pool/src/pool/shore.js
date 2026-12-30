// Where the sea meets what stands in it: every rock, post and step cut at the sea's level, and round those cuts how far
// each place on the water is from the nearest, as a picture from above. The sea's foam follows it (renderer.js fsOcean).
import { A } from '@lid/diorama/parts.js';
import { P } from './layout.js';
import { PLACEMENTS, poseOf } from './props.js';

/** The picture: its corner (x, z), its side in units, its side in texels, and the farthest it tells apart (units). */
export const SHORE = { x: -10.4, z: -10.2, w: 24, n: 1024, reach: 0.4 };

/** Triangles cut at a height: the segments (x0, z0, x1, z1) of what stands there, for placements that stay put and reach it. */
export function cutAt(y, { vert, index, runs }) {
  const out = [], w = new Float32Array(3 * 65536);
  PLACEMENTS.forEach((p, i) => {
    if (!p.at || p.follow) return;
    const M = poseOf(p), { at, r, lods: [[first, count]] } = runs[i], mid = A.apply(M, at);
    if (Math.abs(mid[1] - y) > r * p.scale || !count) return;
    let lo = Infinity, hi = 0;
    for (let k = first; k < first + count; k++) { lo = Math.min(lo, index[k]); hi = Math.max(hi, index[k]); }
    const W = 3 * (hi - lo + 1) > w.length ? new Float32Array(3 * (hi - lo + 1)) : w;
    for (let q = lo; q <= hi; q++) W.set(A.apply(M, [vert[q * 11], vert[q * 11 + 1], vert[q * 11 + 2]]), 3 * (q - lo));
    for (let k = first; k < first + count; k += 3) {
      const cut = [];
      for (let e = 0; e < 3; e++) {
        const a = 3 * (index[k + e] - lo), b = 3 * (index[k + (e + 1) % 3] - lo), ya = W[a + 1] - y, yb = W[b + 1] - y;
        if (ya < 0 !== yb < 0) { const t = ya / (ya - yb); cut.push(W[a] + t * (W[b] - W[a]), W[a + 2] + t * (W[b + 2] - W[a + 2])); }
      }
      if (cut.length === 4) out.push(cut);
    }
  });
  return out;
}

/** segments -> the picture, a byte a texel: 0 on a cut, 255 from SHORE.reach away. */
export function shoreField(segments) {
  const { x: X, z: Z, w, n, reach } = SHORE, k = n / w, R = reach * k, d2 = new Float32Array(n * n).fill(R * R);
  for (const s of segments) {
    const ax = (s[0] - X) * k - 0.5, az = (s[1] - Z) * k - 0.5, ex = (s[2] - s[0]) * k, ez = (s[3] - s[1]) * k, ee = ex * ex + ez * ez || 1;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, ax + ex) - R)), i1 = Math.min(n - 1, Math.floor(Math.max(ax, ax + ex) + R));
    const j0 = Math.max(0, Math.ceil(Math.min(az, az + ez) - R)), j1 = Math.min(n - 1, Math.floor(Math.max(az, az + ez) + R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i - ax, pz = j - az, t = P.clamp((px * ex + pz * ez) / ee, 0, 1), dx = px - t * ex, dz = pz - t * ez, d = dx * dx + dz * dz;
      if (d < d2[j * n + i]) d2[j * n + i] = d;
    }
  }
  return Uint8Array.from(d2, (d) => Math.round(255 * Math.sqrt(d) / R));
}
