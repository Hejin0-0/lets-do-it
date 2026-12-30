// A spray of evergreen leaves, drawn once: small leaves crowded along a twig and its shoots, four sprays to a picture.
// For each point the picture holds how the blade there leans (r, g: across and along the spray), its shade (b) and whether
// there is a leaf at all (a). The trees behind the walls carry thousands of these, so every leaf on them is a real one's size.
import * as THREE from 'three/webgpu';

const HALF = 512; // pixels a spray is wide

/** The twigs and leaves of one spray, in its own square: x -0.5..0.5, y 0..1, the stalk at (0, 0). */
function grow(rand) {
  const twigs = [], leaves = [];
  const shoot = (x, y, a, long, many, first) => {
    const pts = [[x, y]], bend = (rand() - 0.5) * 0.5, N = 10;
    for (let i = 1; i <= N; i++) { const b = a + bend * (i / N); x += (Math.sin(b) * long) / N; y += (Math.cos(b) * long) / N; pts.push([x, y]); }
    twigs.push(pts);
    for (let i = 0; i < many; i++) { // closer together toward the tip, where the last few make a rosette
      const t = 1 - (1 - first) * (1 - i / (many - 1)) ** 1.25, k = Math.min(N, t * N), j = Math.min(N - 1, Math.floor(k)), f = k - j, side = i % 2 ? 1 : -1;
      const px = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, py = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f, away = i === many - 1 ? (rand() - 0.5) * 0.3 : side * (1.15 - 0.55 * t + (rand() - 0.5) * 0.45);
      leaves.push({ x: px, y: py, a: a + bend * t + away, long: (0.135 + rand() * 0.055) * (0.72 + 0.36 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.6))), wide: 0.40 + rand() * 0.10, roll: (rand() - 0.5) * 1.3, dip: (rand() - 0.5) * 0.8, tone: 0.50 + rand() * 0.30 + (t > 0.85 ? 0.14 : 0), z: rand() + t * 0.6 });
    }
  };
  shoot((rand() - 0.5) * 0.03, 0.0, (rand() - 0.5) * 0.12, 0.80, 11, 0.12);
  const main = twigs[0];
  for (let i = 0; i < 6; i++) { const side = i % 2 ? 1 : -1, [x, y] = main[1 + Math.round(i * 1.25)]; shoot(x, y, side * (0.95 - i * 0.05 + (rand() - 0.5) * 0.25), 0.36 - Math.abs(i - 2) * 0.035, 7, 0.28); }
  return { twigs, leaves: leaves.sort((p, q) => p.z - q.z) };
}

/** The picture's bytes, `HALF * 2` pixels square. */
export function drawSprays(rand) {
  const W = HALF * 2, out = new Uint8Array(W * W * 4), near = new Float32Array(W * W).fill(9);
  for (let i = 0; i < W * W; i++) { out[i * 4] = out[i * 4 + 1] = 128; out[i * 4 + 2] = 150; }
  const put = (i, nx, ny, tone, a, d) => {
    const was = out[i * 4 + 3] / 255;
    if (a <= 0) { if (was < 0.02 && d < near[i]) { near[i] = d; a = 1; } else return; out[i * 4] = 128 + 127 * nx; out[i * 4 + 1] = 128 + 127 * ny; out[i * 4 + 2] = 255 * tone; return; } // the colour runs on past the edge, so no rim shows
    const mix = (k, v) => { out[i * 4 + k] = Math.min(255, Math.max(0, out[i * 4 + k] * (1 - a) + v * a)); };
    if (was < 0.02) { out[i * 4] = 128 + 127 * nx; out[i * 4 + 1] = 128 + 127 * ny; out[i * 4 + 2] = 255 * tone; } else { mix(0, 128 + 127 * nx); mix(1, 128 + 127 * ny); mix(2, 255 * tone); }
    out[i * 4 + 3] = 255 * Math.max(was, a);
  };
  for (let c = 0; c < 4; c++) {
    const cx = (c & 1) * HALF, cy = (c >> 1) * HALF, { twigs, leaves } = grow(rand);
    const over = (x0, x1, y0, y1, f) => { for (let py = Math.max(0, Math.floor(y0 * HALF)); py < Math.min(HALF, y1 * HALF); py++) for (let px = Math.max(0, Math.floor((x0 + 0.5) * HALF)); px < Math.min(HALF, (x1 + 0.5) * HALF); px++) f((px + 0.5) / HALF - 0.5, (py + 0.5) / HALF, (cy + py) * W + cx + px); };
    twigs.forEach((pts, k) => { for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1], [bx, by] = pts[j], r = (k ? 0.0042 : 0.0068) * (1.1 - 0.7 * (j / pts.length)), m = 0.02;
      over(Math.min(ax, bx) - m, Math.max(ax, bx) + m, Math.min(ay, by) - m, Math.max(ay, by) + m, (x, y, i) => {
        const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))), ox = x - ax - dx * t, oy = y - ay - dy * t, d = Math.hypot(ox, oy) - r;
        put(i, Math.max(-1, Math.min(1, (ox / r) * 0.7)), Math.max(-1, Math.min(1, (oy / r) * 0.7)), 0.16, Math.min(1, 0.5 - d * HALF), d);
      });
    } });
    for (const l of leaves) {
      const s = Math.sin(l.a), q = Math.cos(l.a), R = l.long * 1.1, ex = l.x + s * l.long, ey = l.y + q * l.long, M = l.long * 0.35;
      over(Math.min(l.x, ex) - M, Math.max(l.x, ex) + M, Math.min(l.y, ey) - M, Math.max(l.y, ey) + M, (x, y, i) => {
        const ox = x - l.x, oy = y - l.y, along = ox * s + oy * q, across = ox * q - oy * s, t = along / l.long, u = Math.min(1, Math.max(0, (t - 0.10) / 0.90));
        const w = (Math.sin(Math.PI * u ** 0.82) ** 0.85 * 0.5 * l.wide * (1 - 0.25 * u * u) + (t < 0.14 ? 0.018 : 0)) * l.long, d = Math.max(Math.abs(across) - w, (t - 1) * l.long * 0.5, -t * l.long);
        if (d > 0.022 || along > R) return;
        const a = Math.min(1, 0.5 - d * HALF);
        if (a <= 0 && out[i * 4 + 3] > 5) { out[i * 4 + 2] *= 0.62 + 0.38 * Math.min(1, d / 0.022) ** 0.6; return; } // it shades the leaf below
        const v = w > 1e-4 ? Math.max(-1, Math.min(1, across / w)) : 0, side = Math.abs(v), rib = Math.exp(-((across * HALF) ** 2) / 3.2), veins = Math.sin((t * 7.5 - side * 1.5) * Math.PI * 2);
        const lean = Math.sin(l.roll) * 0.62 + v * 0.42 + Math.sign(v) * 0.10 - rib * v, rise = Math.sin(l.dip) * 0.5 + (t - 0.45) * 0.75 + veins * 0.07 * side; // rolled, folded along the rib, its tip curling down
        put(i, Math.max(-1, Math.min(1, lean * q + rise * s)), Math.max(-1, Math.min(1, -lean * s + rise * q)), Math.min(1, l.tone * (0.92 + 0.10 * t + veins * 0.025 - side * 0.05) + rib * 0.16 - Math.exp(-t * 14) * 0.2), a, d);
      });
    }
  }
  return { data: out, size: W };
}

/** The picture as a texture. */
export function sprayTexture(rand) {
  const { data, size } = drawSprays(rand), t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
