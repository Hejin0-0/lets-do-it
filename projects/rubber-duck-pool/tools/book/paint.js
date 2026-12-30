// Our own pictures turned into a pencil drawing and a watercolour of the same view (for the loading page and the book).
const W = +(ARGS.w ?? 1600)
const lum = (d, n) => { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = (.3 * d[4 * i] + .59 * d[4 * i + 1] + .11 * d[4 * i + 2]) / 255; return g }
function blur(src, w, h, r) { const a = Float32Array.from(src), b = new Float32Array(a.length); for (let pass = 0; pass < 3; pass++) { for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[y * w + x] = s / (2 * r + 1); s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)] } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x] } } } return a }
const hash = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
const fbm = (x, y) => .5 * noise(x, y) + .27 * noise(2.1 * x, 2.1 * y) + .15 * noise(4.3 * x, 4.3 * y) + .08 * noise(8.7 * x, 8.7 * y)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function kuwahara(d, w, h, r) { // four corners' mean where it varies least: flat strokes with firm edges
  const W1 = w + 1, sums = [0, 1, 2, 3].map(() => new Float64Array(W1 * (h + 1))), val = (i, k) => k < 3 ? d[4 * i + k] : (.3 * d[4 * i] + .59 * d[4 * i + 1] + .11 * d[4 * i + 2]) ** 2
  for (let k = 0; k < 4; k++) for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += val(y * w + x, k); sums[k][(y + 1) * W1 + x + 1] = sums[k][y * W1 + x + 1] + s } }
  const out = new Float32Array(w * h * 3), box = (k, x0, y0, x1, y1) => sums[k][y1 * W1 + x1] - sums[k][y0 * W1 + x1] - sums[k][y1 * W1 + x0] + sums[k][y0 * W1 + x0]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let best = 1e18, at = 3 * (y * w + x); for (let q = 0; q < 4; q++) { const x0 = Math.max(0, x - (q & 1 ? 0 : r)), x1 = Math.min(w, x + (q & 1 ? r : 0) + 1), y0 = Math.max(0, y - (q & 2 ? 0 : r)), y1 = Math.min(h, y + (q & 2 ? r : 0) + 1), n = (x1 - x0) * (y1 - y0), R = box(0, x0, y0, x1, y1) / n, G = box(1, x0, y0, x1, y1) / n, B = box(2, x0, y0, x1, y1) / n, v = box(3, x0, y0, x1, y1) / n - (.3 * R + .59 * G + .11 * B) ** 2; if (v < best) { best = v; out[at] = R; out[at + 1] = G; out[at + 2] = B } } }
  return out }
async function both(name, src, w = W, crop, line = 1, duck = 0) {
  const im = await img(src), c0 = crop ?? [0, 0, im.width, im.height], h = Math.round(w * c0[3] / c0[2]), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'; x.drawImage(im, ...c0, 0, 0, w, h); const id = x.getImageData(0, 0, w, h), d = id.data, n = w * h, k = duck || w / 1600; if (duck) for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) d[4 * i + q] = Math.min(255, d[4 * i + q] * (ARGS.white ? 255 / 250 : 255 / 218))
  if (ARGS.white && duck) for (let i = 0; i < n; i++) { const px = i % w, py = i / w | 0, f = smooth(2, w * .07, Math.min(px, w - 1 - px, py, h - 1 - py)); for (let q = 0; q < 3; q++) d[4 * i + q] = 255 - (255 - d[4 * i + q]) * f } // nothing is cut off at the picture's edge
  const g = lum(d, n)
  const s1 = k > .7 ? blur(g, w, h, 1) : g, s2 = blur(g, w, h, Math.max(1, Math.round(2 * k))), tone = blur(g, w, h, Math.max(2, Math.round(4 * k)))
  const pencil = new Float32Array(n)
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) { const i = py * w + px, u = px / k, v = py / k
    const wob = (noise(u / 60, v / 60) - .5) * 3, jx = Math.min(w - 1, Math.max(0, px + Math.round(wob * k))), j = py * w + jx, e = s2[j] - s1[j] // lines where it turns darker, a little off true
    const grain = .55 + .75 * noise(u * .9, v * .9), press = .55 + .6 * noise(u / 40, v / 40 + 9)
    let a = smooth(.006, .050, e) * press * grain * line
    const t = tone[i], hatch = (p, q, lim, s) => t < lim ? smooth(.30, .85, noise((u * p + v * q) / s, (u * q - v * p) / 60)) * (lim - t) / lim : 0 // hatching follows the shade, two ways where it is deep
    a += (.62 * hatch(.8, .6, .52, 2.6) + .5 * hatch(.95, -.3, .27, 2.4)) * grain * .8
    pencil[i] = Math.min(.8, a) }
  const paper = ARGS.white ? () => 1 : (u, v) => 1 - .035 * noise(u / 1.7, v / 1.7) - .03 * fbm(u / 7, v / 7) - .015 * fbm(u / 220, v / 220)
  const out = x.createImageData(w, h), o = out.data
  for (let i = 0; i < n; i++) { const u = i % w / k, v = (i / w | 0) / k, p = paper(u, v), a = pencil[i]; const P = ARGS.white ? [255, 255, 255] : [247, 243, 233]; o[4 * i] = P[0] * p * (1 - a) + 62 * a; o[4 * i + 1] = P[1] * p * (1 - a) + 60 * a; o[4 * i + 2] = P[2] * p * (1 - a) + 66 * a; o[4 * i + 3] = 255 }
  x.putImageData(out, 0, 0); await save(name + '-pencil.' + (ARGS.white ? 'webp' : 'jpg'), c, ARGS.white ? .62 : .86)
  const flat = kuwahara(d, w, h, Math.max(3, Math.round(6 * k))), fl = new Float32Array(n); for (let i = 0; i < n; i++) fl[i] = (flat[3 * i] * .3 + flat[3 * i + 1] * .59 + flat[3 * i + 2] * .11) / 255
  const soft = blur(fl, w, h, Math.max(2, Math.round(5 * k)))
  for (let i = 0; i < n; i++) { const px = i % w, py = i / w | 0, u = px / k, v = py / k, p = paper(u, v), a = pencil[i] * .6
    const pool = (fbm(u / 90, v / 90) - .5) * .5 + (noise(u / 2.2, v / 2.2) - .5) * .10, edge = smooth(.012, .07, Math.abs(fl[i] - soft[i])) * .16, dens = 1 + pool + edge // pigment pools, settles in the grain and dries dark at its edges
    const rim = duck ? 99 : Math.min(px, w - px, (py) * 1, h - py) / k + (fbm(u / 34, v / 34) - .5) * 70, wet = duck ? 1 : smooth(6, 11, rim), dry = duck ? 1 : 1 + .5 * (smooth(4, 9, rim) - smooth(11, 26, rim))
    for (let q = 0; q < 3; q++) { const pap = (ARGS.white ? 255 : [250, 246, 237][q]) * p, col = Math.min(1, (flat[3 * i + q] / 255) * (ARGS.white ? .9 : .86) + (ARGS.white ? .11 : .15)), ink = Math.pow(Math.max(.02, col), dens * .92 * dry); o[4 * i + q] = (pap * (1 - wet) + pap * ink * wet) * (1 - a) + [62, 60, 66][q] * a } }
  x.putImageData(out, 0, 0); await save(name + '-wash.' + (ARGS.white ? 'webp' : 'jpg'), c, ARGS.white ? .80 : .88) }
for (const a of JSON.parse(ARGS.list)) await both(...a)
await fetch('/done', { method: 'POST' })
