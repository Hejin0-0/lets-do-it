// The title: "Rubber Duck Pool" written in the wet sand with a finger, seen from the water's edge. The first press or
// key sends a wave up the beach: it takes the letters with it, runs back and leaves the sand wet, and the player is in.
// This is the timing, the two cameras (a wide window's and a tall one's) and the letters' drawing; the sand and the
// water that covers it are drawn by the island's shader (renderer.js fsIsle).
import LeonSans from '../../vendor/leonsans/leonsans.js';

/** The patch of beach the letters' picture covers (x0, z0, x1, z1), and the picture's size. */
export const SAND = Object.freeze({ box: [-2.7, 6.1, 2.8, 7.7], size: [2048, 768] });
/** Where the letters lie: each line's middle (x, z), its width, and the line. */
const LINES = {
  wide: [{ text: 'Rubber Duck Pool', at: [-0.40, 6.88], w: 4.2 }],
  tall: [{ text: 'Rubber', at: [1.36, 6.5], w: 1.12 }, { text: 'Duck Pool', at: [1.71, 7.05], w: 1.82 }],
};
/** The signpost beside it: where it stands (x, z), and its arms from the top: the place each points to, how high, how wide,
 * which way (1 right), as modelled (tools/resort/buildings.py ARMS). */
export const SIGN = Object.freeze({ at: [2.62, 6.35], arms: [{ place: 'pool', y: 0.955, w: 0.70, way: 1 }, { place: 'sanctuary', y: 0.765, w: 0.92, way: -1 }, { place: 'afterhours', y: 0.575, w: 0.84, way: 1 }] });
const LOOK = {
  wide: { eye: [0.3, 3.7, 12.8], at: [0.3, 1.1, 4.6] },
  tall: { eye: [2.02, 5.4, 16.4], at: [2.02, 1.1, 4.6] },
};
export const shapeOf = (aspect) => (aspect >= 1 ? 'wide' : 'tall');
/** Where the title is seen from in a window of this shape: the one line needs 1.55 across for 1 up, so a squarer window stands back. */
export function titleLook(aspect) {
  const { eye, at } = LOOK[shapeOf(aspect)], k = aspect >= 1 ? Math.max(1, 1.55 / aspect) : 1;
  return { eye: eye.map((v, i) => at[i] + (v - at[i]) * k), at };
}
/** Where one stands without a title, in a wide window (the whole island, from its palms' crowns and its peak to the rocks and the boat) and in a
 * tall one (steeper, the courtyard and the beach before it from edge to edge): the camera's direction, the points fitted in
 * the window (the tall one's last, out at sea, sets the island in the middle of it), and how near and far it may go. */
export const OVERVIEW = Object.freeze({
  wide: { cam0: { az: 0.25, el: 0.54, target: [1.65, 1.8, 0.55] }, fitPoints: [[-7.4, 0.8, 7.0], [11.9, 1, 2.2], [6.6, 0.8, 9.4], [2.0, 5.0, -6.4], [-5.6, 5.4, -6.6]], minDist: 1.8, maxDist: 42, middle: true },
  tall: { cam0: { az: 0.2, el: 0.92, target: [0.6, 1.05, 1.2] }, fitPoints: [[-4.4, 1, -5], [4.6, 1, -5], [-3.6, 0.8, 7.6], [4.5, 1, 7.6], [0.6, 1, -17]], minDist: 1.8, maxDist: 42, middle: true },
});
export const overview = (aspect) => OVERVIEW[shapeOf(aspect)];
/** Whether a place is where a title is written: nothing is strewn there (props.js). */
export const written = (x, z) => Object.values(LINES).some((l) => l.some((q) => Math.abs(x - q.at[0]) < q.w / 2 + 0.16 && Math.abs(z - q.at[1]) < 0.4));

const UP = 1.5, STAY = 0.25, BACK = 2.1, DRY = 26;   // seconds: the wave runs up, stands, runs back; the sand dries
export const REACH = 2.1;   // how far up the beach it runs
const out3 = (t) => 1 - (1 - t) ** 2.2, inOut = (t) => t * t * (3 - 2 * t);
/** phase: 'up' (the title stands), 'wave' (it is being washed away) or 'gone'. */
export function createTitle({ skip = false } = {}) {
  const T = { phase: skip ? 'gone' : 'up', t: 0, dry: skip ? DRY : 0, free: skip };   // free: the camera is not held
  /** The title again, on smooth dry sand: a new day. */
  T.show = () => { T.phase = 'up'; T.t = T.dry = 0; T.free = false; };
  T.skip = () => { T.phase = 'gone'; T.dry = DRY; };
  T.go = (calm = false) => { if (T.phase !== 'up') return false; T.t = 0; T.phase = 'wave'; if (calm) T.skip(); return true; };
  T.step = (dt) => {
    if (T.phase === 'wave') { T.t += dt; if (T.t >= UP + STAY + BACK) { T.phase = 'gone'; T.dry = 0; } }
    else if (T.phase === 'gone') T.dry = Math.min(DRY, T.dry + dt);
  };
  /** When the camera leaves: as the wave starts back. */
  T.leaves = () => T.free || T.phase === 'gone' || T.t >= UP * 0.8;
  /** For the shader: [how far up the beach the water stands, how far up it has been, how wet it left the sand, how deep the letters are]. */
  T.wave = () => {
    if (T.phase === 'up') return [0, 0, 0, 1];
    if (T.phase === 'gone') return [0, REACH, 1 - inOut(T.dry / DRY), 0];
    const u = Math.min(1, T.t / UP), b = Math.min(1, Math.max(0, (T.t - UP - STAY) / BACK)), run = REACH * (b > 0 ? 1 - inOut(b) : out3(u));
    return [run, REACH * out3(u), 1, 1 - inOut(Math.min(1, Math.max(0, (T.t - UP * 0.7) / (UP * 0.3 + STAY))))];
  };
  return T;
}

/** One line's strokes blurred by r pixels: three passes of a running mean each way. */
function blur(src, W, H, r) {
  let a = Float32Array.from(src), b = new Float32Array(W * H);
  const pass = (n, m, step, skip) => { for (let j = 0; j < m; j++) { const o = j * skip; let s = 0; for (let i = -r; i <= r; i++) s += a[o + Math.min(n - 1, Math.max(0, i)) * step]; for (let i = 0; i < n; i++) { b[o + i * step] = s / (2 * r + 1); s += a[o + Math.min(n - 1, i + r + 1) * step] - a[o + Math.max(0, i - r) * step]; } } [a, b] = [b, a]; };
  for (let k = 0; k < 3; k++) { pass(W, H, 1, W); pass(H, W, W, 1); }
  return a;
}
/** The letters for a window's shape as the shader reads them: how much of a fingertip's stroke covers each place, at three softnesses (rgba bytes, SAND.size). */
export function pressLetters(aspect) {
  const [W, H] = SAND.size, [x0, z0, x1, z1] = SAND.box, sx = W / (x1 - x0), sz = H / (z1 - z0);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), q = c.getContext('2d', { willReadFrequently: true });
  let lw = 1;
  for (const L of LINES[shapeOf(aspect)]) {
    const leon = new LeonSans({ text: L.text, size: 400, weight: 600, tracking: 1, color: ['#fff'] });
    leon.size = 400 * L.w * sx / leon.rect.w; lw = leon.lineWidth;
    const tall = 1.75 * sz / sx;   // stretched up the beach, as it is seen lying down
    q.setTransform(1, 0, 0, tall, (L.at[0] - x0) * sx - leon.rect.w / 2, (L.at[1] - z0) * sz - leon.rect.h * tall / 2);
    leon.position(0, 0); leon.draw(q); leon.dispose();
  }
  // from where it is read a line's ends would lean in, as a road's edges do: each row is widened by most of what its distance takes from it
  const { eye, at } = titleLook(aspect), flat = Math.hypot(eye[1] - at[1], eye[2] - at[2]), far = (z) => ((eye[2] - z) * (eye[2] - at[2]) + (eye[1] - 1) * (eye[1] - at[1])) / flat;
  const mid = LINES[shapeOf(aspect)].reduce((s, L, _, a) => s + L.at[1] / a.length, 0), cx = (eye[0] - x0) * sx, even = Object.assign(document.createElement('canvas'), { width: W, height: H }), e = even.getContext('2d', { willReadFrequently: true });
  for (let j = 0; j < H; j++) { const k = 1 + 0.8 * (far(z0 + j / sz) / far(mid) - 1); e.drawImage(c, 0, j, W, 1, cx * (1 - k), j, W * k, 1); }
  const px = e.getImageData(0, 0, W, H).data, one = new Float32Array(W * H), out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) one[i] = px[4 * i + 3];
  [0.12, 0.34, 0.75].forEach((k, n) => { const g = blur(one, W, H, Math.max(1, Math.round(lw * k))); for (let i = 0; i < W * H; i++) out[4 * i + n] = g[i]; });
  return out;
}
