// The gull: a body turned from its bill to its fanned tail and two cambered wings, one mesh, its head at +z, the wings
// flat out along x, one unit from the middle to a wing's tip. The vertex shader (renderer.js, vsGull) bends the wings at
// the shoulder and the wrist; the feathers' colours are painted there too.
export const GULL = { BODY: 0, TOP: 1, UNDER: 2, BILL: 3, TAIL: 4 };
const mix = (a, b, t) => a + (b - a) * t;
// along the body from the bill back: z, half width, half height, middle height
const RINGS = [[0.735, 0.004, 0.005, 0.010], [0.72, 0.012, 0.016, 0.020], [0.68, 0.017, 0.021, 0.028], [0.63, 0.021, 0.025, 0.032], [0.615, 0.034, 0.036, 0.035], [0.58, 0.053, 0.053, 0.042], [0.53, 0.064, 0.065, 0.048], [0.47, 0.066, 0.068, 0.044], [0.40, 0.066, 0.068, 0.030],
  [0.31, 0.079, 0.080, 0.012], [0.20, 0.096, 0.096, 0], [0.06, 0.104, 0.102, -0.006], [-0.10, 0.096, 0.090, -0.004], [-0.25, 0.074, 0.066, 0.004], [-0.38, 0.055, 0.040, 0.012], [-0.48, 0.044, 0.020, 0.018], [-0.56, 0.034, 0.005, 0.020]];

/** -> { vert: nine floats a vertex (position, normal, then its part, how far out a wing 0..1, how far across it from the
 * leading edge 0..1), index } */
export function gullMesh() {
  const P = [], K = [], I = [];
  /** A sheet of nu by nv points; at(u, v) -> [x, y, z, part, out, across]; flip turns its faces over. */
  const sheet = (nu, nv, at, flip) => {
    const b = P.length;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = at(i / nu, j / nv); P.push(q.slice(0, 3)); K.push(q.slice(3)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j, c = a + nv + 1; if (flip) I.push(a, a + 1, c, c, a + 1, c + 1); else I.push(a, c, a + 1, c, c + 1, a + 1); }
  };
  sheet(RINGS.length - 1, 16, (u, v) => { const k = Math.round(u * (RINGS.length - 1)), [z, w, h, y] = RINGS[k], a = v * 2 * Math.PI; return [w * Math.sin(a), y + h * Math.cos(a), z, k < 4 ? GULL.BILL : GULL.BODY, 0, 0]; }, true);
  // a wing: narrow at the wrist, swept back to a point, its trailing edge scalloped by the flight feathers
  const wing = (side, top) => (u, v) => {
    const ax = 0.04 + 0.96 * u, w = Math.max(ax - 0.45, 0) / 0.55, mid = 0.10 + 0.22 * Math.min(ax, 0.45) - 0.42 * w * (0.45 + 0.55 * w);
    let half = mix(0.165, 0.118, Math.min(ax / 0.45, 1)) * (1 - 0.93 * w ** 1.7);
    half += 0.055 * Math.max(1 - ax / 0.2, 0) ** 1.5;   // broad where it grows from the back
    const nick = ax > 0.12 && ax < 0.97 ? (0.10 + 0.14 * ax) * (ax * 13 % 1) ** 2.2 * v ** 3 : 0, z = mid + half * (1 - (2 - nick) * v), k = half / 0.165;
    const camber = 0.075 * k * v ** 0.7 * (1 - v) * 2, thick = 0.030 * k * Math.sqrt(v) * (1 - v) * 2.2 + 0.0012;
    return [side * ax, 0.030 * (1 - Math.min(ax / 0.3, 1)) + camber + (top ? thick : -thick * 0.45), z, top ? GULL.TOP : GULL.UNDER, ax, v];
  };
  for (const side of [-1, 1]) for (const top of [true, false]) sheet(104, 8, wing(side, top), (side > 0) !== top);
  // the tail: a fan, a little hollow, rounded at its end
  for (const top of [true, false]) sheet(5, 14, (u, v) => { const a = (v - 0.5) * 2, z = -0.42 - u * (0.34 - 0.05 * a * a - 0.012 * Math.abs(Math.sin(a * Math.PI * 3))), w = mix(0.040, 0.135, u ** 0.9); return [a * w, 0.022 - 0.018 * a * a * u + (top ? 0.004 : -0.004) * (1 - u), z, GULL.TAIL, u, v]; }, top);
  const N = P.map(() => [0, 0, 0]);
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [P[I[i]], P[I[i + 1]], P[I[i + 2]]], u = b.map((v, k) => v - a[k]), v = c.map((q, k) => q - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) N[I[i + k]][q] += n[q];
  }
  // the body's seam: its first and last column are the same points
  for (let r = 0; r < RINGS.length; r++) { const a = r * 17, b = a + 16; for (let q = 0; q < 3; q++) N[a][q] = N[b][q] = N[a][q] + N[b][q]; }
  return { vert: new Float32Array(P.flatMap((p, i) => { const l = Math.hypot(...N[i]) || 1; return [...p, ...N[i].map((v) => v / l), ...K[i]]; })), index: new Uint32Array(I) };
}
