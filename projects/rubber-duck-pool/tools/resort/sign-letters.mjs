// The words on things as strokes, from the page's own typeface (vendor/leonsans), for kit.py word:
//   node tools/resort/sign-letters.mjs > tools/resort/sign-letters.json
import LeonSans from '../../vendor/leonsans/leonsans.js';
const out = {}, r = (v) => +v.toFixed(3);
for (const text of ['The Pool', 'The Sanctuary', 'After Hours', 'Homeward', '0.9 m', '1', '2', '3', '4']) {
  const l = new LeonSans({ text, size: 100, weight: 560 }); l.position(0, 0);
  const paths = [];
  for (const d of l.data) for (const { pos: s } of d.lines) {
    let at;
    if (s.type === 'm') { paths.push([[r(s.x), r(s.y)]]); continue; }
    const P = paths[paths.length - 1]; at = P?.[P.length - 1];
    if (s.type === 'l') P.push([r(s.x), r(s.y)]);
    else if (s.type === 'b') for (let i = 1; i <= 5; i++) { const t = i / 5, u = 1 - t; P.push([0, 1].map((k) => r(u ** 3 * at[k] + 3 * u * u * t * [s.x, s.y][k] + 3 * u * t * t * [s.x2, s.y2][k] + t ** 3 * [s.x3, s.y3][k]))); }
    else if (s.type === 'a') paths.push([[r(s.x), r(s.y)], [r(s.x + 0.01), r(s.y)]]);
    else throw new Error(`a stroke this does not draw: ${s.type}`);
  }
  out[text] = { w: r(l.rect.w), h: r(l.rect.h), line: r(l.lineWidth), paths: paths.filter((p) => p.length > 1) };
}
console.log(JSON.stringify(out));
