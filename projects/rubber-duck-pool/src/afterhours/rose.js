import * as T from 'three';

export function roseWindow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const c = canvas.getContext('2d');
  c.translate(768, 768);
  c.lineJoin = 'round';
  const lead = '#342d24',
    gold = '#edb941',
    milk = '#fff9df',
    aqua = '#48b9cd',
    jade = '#208a80',
    blue = '#29588d';
  function enamel(path, tint, width = 5) {
    c.fillStyle = tint;
    c.fill(path);
    c.strokeStyle = lead;
    c.lineWidth = width;
    c.stroke(path);
  }
  function round(r, tint) {
    const path = new Path2D();
    path.arc(0, 0, r, 0, Math.PI * 2);
    enamel(path, tint);
  }
  function petal(length, width, offset, tint) {
    const p = new Path2D();
    p.moveTo(0, -offset);
    p.bezierCurveTo(-width, -offset - length * 0.34, -width * 0.53, -offset - length * 0.69, 0, -offset - length);
    p.bezierCurveTo(width * 0.53, -offset - length * 0.69, width, -offset - length * 0.34, 0, -offset);
    enamel(p, tint, 3);
  }
  function repeat(n, fn) {
    c.save();
    for (let i = 0; i < n; i++) {
      fn(i);
      c.rotate((2 * Math.PI) / n);
    }
    c.restore();
  }
  function flower(tint) {
    round(114, gold);
    round(105, milk);
    repeat(8, () => {
      petal(89, 32, 8, tint);
      petal(57, 14, 9, milk);
    });
    round(24, gold);
    round(11, milk);
  }
  for (let j = -12; j < 12; j++)
    for (let i = -12; i < 12; i++) {
      const p = new Path2D();
      p.rect(i * 64, j * 64, 64, 64);
      enamel(p, [blue, jade, aqua][Math.abs(i + j) % 3], 3);
    }
  repeat(4, () => {
    c.save();
    c.translate(593, 593);
    flower('#cf5078');
    c.restore();
  });
  round(728, gold);
  round(711, blue);
  round(681, gold);
  round(659, milk);
  repeat(64, () => {
    c.save();
    c.translate(0, -697);
    round(10, milk);
    c.restore();
  });
  repeat(16, (i) => {
    petal(627, 182, 27, i % 2 ? aqua : jade);
    petal(554, 118, 66, milk);
    c.save();
    c.translate(0, -497);
    flower(['#be334b', '#9484cc', '#dc7f35', '#3762aa'][i % 4]);
    c.restore();
  });
  round(365, gold);
  round(344, blue);
  round(326, aqua);
  repeat(16, (i) => {
    petal(291, 91, 27, i % 2 ? milk : gold);
    petal(235, 46, 34, i % 2 ? jade : milk);
  });
  round(153, gold);
  round(132, blue);
  flower('#e98523');
  repeat(4, () => {
    for (const [offset, width, tint] of [
      [751, 24, lead],
      [731, 11, gold],
    ]) {
      c.fillStyle = tint;
      c.fillRect(-768, offset, 1536, width);
    }
  });
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
