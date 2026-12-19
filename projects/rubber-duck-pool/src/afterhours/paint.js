import { gates } from './layout.js';
import * as T from 'three';

const ink = '#143949',
  cream = '#f3db9e',
  brass = '#d8a54a',
  teal = '#327d80';
const areas = {
  mural: [0, 0, 2048, 768],
  deep: [0, 768, 1024, 512],
  tide: [1024, 768, 1024, 512],
  gate0: [0, 1280, 512, 128],
  gate1: [1024, 1920, 512, 128],
  eyes: [1536, 1536, 256, 512],
  infirmary: [1792, 1536, 256, 112],
  park: [1792, 1664, 256, 112],
  shrine: [1792, 1792, 256, 112],
  back: [1792, 1920, 256, 112],
  clinic: [512, 1280, 1024, 128],
  depth: [1536, 1280, 512, 128],
  one: [0, 1408, 256, 256],
  two: [256, 1408, 256, 256],
  three: [512, 1408, 256, 256],
  four: [768, 1408, 256, 256],
  clock: [1024, 1408, 512, 512],
  shallow: [1536, 1408, 512, 128],
  tag: [0, 1664, 1024, 384],
};

export function decal(key, w, h) {
  const g = new T.PlaneGeometry(w, h);
  const [x, y, width, height] = areas[key];
  const uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) {
    uv.setXY(i, (x + 2 + (width - 4) * uv.getX(i)) / 2048, 1 - (y + 2 + (height - 4) * (1 - uv.getY(i))) / 2048);
  }
  return g;
}

function mural(c) {
  c.fillStyle = ink;
  c.fillRect(0, 0, 2048, 768);
  c.save();
  c.translate(1024, 416);
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30);
    c.fillStyle = i % 2 ? '#316368' : '#437776';
    c.fill(new Path2D('M 0 0 L -70 -1400 H 70 Z'));
  }
  c.strokeStyle = cream;
  c.lineWidth = 9;
  c.fillStyle = '#d88645';
  c.beginPath();
  c.arc(0, -18, 316, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = brass;
  c.beginPath();
  c.arc(0, -18, 288, 0, Math.PI * 2);
  c.fill();
  const bird = new Path2D(
    'M -268 -34 Q -222 38 -85 10 C -52 2 -20 15 14 6 C -96 -173 108 -244 179 -135 Q 223 -73 169 -10 C 319 105 104 194 -46 168 Q -267 144 -268 -34 Z',
  );
  c.fillStyle = cream;
  c.strokeStyle = ink;
  c.lineWidth = 13;
  c.fill(bird);
  c.stroke(bird);
  c.fillStyle = '#bd5232';
  const bill = new Path2D('M 161 -75 Q 206 -48 270 -84 Q 276 -9 170 -12 Q 148 -39 161 -75 Z');
  c.fill(bill);
  c.stroke(bill);
  c.fillStyle = ink;
  c.beginPath();
  c.arc(116, -101, 15, 0, Math.PI * 2);
  c.fill();
  c.stroke(new Path2D('M -174 56 Q -80 126 19 67'));
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    const fish = new Path2D(
      'M 354 -57 Q 571 -321 841 37 L 937 11 L 863 76 L 909 147 L 822 81 Q 619 -83 538 -34 L 582 37 L 495 -29 L 373 -28 Z',
    );
    c.fill(fish);
    c.strokeStyle = cream;
    c.lineWidth = 6;
    c.stroke(fish);
    c.fillStyle = cream;
    c.beginPath();
    c.arc(438, -66, 8, 0, 7);
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 6; i++) {
    c.fillStyle = [teal, ink, '#4e928a'][i % 3];
    c.strokeStyle = cream;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-1100, 480);
    for (let x = -1100; x <= 1150; x += 10) c.lineTo(x, 103 + i * 49 + 31 * Math.cos(x * 0.011 + i * 0.96));
    c.lineTo(1150, 480);
    c.fill();
    c.stroke();
  }
  c.restore();
  c.strokeStyle = cream;
  c.lineWidth = 14;
  c.strokeRect(18, 18, 2012, 732);
  c.strokeStyle = ink;
  c.lineWidth = 18;
  c.strokeRect(41, 41, 1966, 686);
}

function spray(c, word, color) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.transform(1, -0.09, -0.26, 1, 120, 125);
  c.font = '1000 282px Arial Black, sans-serif';
  for (const [w, t, y] of [
    [68, '#c2ab89', 230],
    [50, '#231a21', 230],
    [21, '#241c22', 206],
    [7, color, 206],
  ]) {
    c.lineWidth = w;
    c.strokeStyle = t;
    c.strokeText(word, 6, y, 798);
    c.fillStyle = color;
    c.fillText(word, 6, y, 798);
  }
  c.strokeStyle = '#2a1e23';
  c.lineWidth = 12;
  c.stroke(new Path2D('M 23 286 Q 350 250 795 297 L 676 330 M 786 48 L 835 -19 L 853 38 L 931 -20 L 883 84 Z'));
  c.setTransform(1, 0, 0, 1, 0, 0);
}

export function paint() {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 2048;
  const c = atlas.getContext('2d');
  mural(c);
  for (const [name, word, color] of [
    ['deep', 'DIVE', '#ce6948'],
    ['tide', 'TIDE', '#759893'],
    ['tag', 'RUSH', '#bbaa80'],
  ]) {
    const [x, y, w, h] = areas[name];
    c.save();
    c.translate(x, y);
    c.scale(w / 1024, h / 512);
    c.beginPath();
    c.rect(0, 0, 1024, 512);
    c.clip();
    for (let i = 0; i < 100; i++) {
      c.fillStyle = i % 2 ? '#473339' : '#ba573b';
      c.fillRect(80 + ((i * 113) % 820), 240 + 80 * Math.sin(i * 8), 2 + (i % 5), 40 + 99 * Math.sin(i * 7));
    }
    spray(c, word, color);
    c.restore();
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [name, title] of Object.entries({
    gate0: gates[0].label,
    gate1: gates[1].label,
    clinic: '의 무 실    ·    I N F I R M A R Y',
    infirmary: '의무실',
    park: '유희 풀',
    shrine: '유리 욕탕',
    back: '본관',
    depth: '2.40 M',
    shallow: '1.08 M',
    one: '1',
    two: '2',
    three: '3',
    four: '4',
  })) {
    const [x, y, w, h] = areas[name];
    c.fillStyle = h === 256 ? cream : ink;
    c.fillRect(x, y, w, h);
    c.fillStyle = c.strokeStyle = h === 256 ? ink : cream;
    c.lineWidth = 6;
    c.strokeRect(x + 9, y + 9, w - 18, h - 18);
    c.font = 'bold ' + Math.round(h * 0.77) + 'px Georgia,serif';
    c.fillText(title, x + w / 2, y + h * 0.55, w - 48);
  }
  c.fillStyle = '#eee3ca';
  c.fillRect(...areas.eyes);
  c.fillStyle = '#19202a';
  let line = 1610;
  for (const text of ['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P', 'F E L O P Z D']) {
    const size = 108 / Math.sqrt(text.length);
    c.font = 'bold ' + size + 'px serif';
    c.fillText(text, 1664, line, 210);
    line += size * 1.28;
  }
  c.translate(1280, 1664);
  c.fillStyle = cream;
  c.beginPath();
  c.arc(0, 0, 249, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = ink;
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30);
    c.fillRect(-5, -232, 10, i % 5 ? 18 : 48);
  }
  c.rotate(2.24);
  c.fillRect(-11, -137, 22, 165);
  c.rotate(1.6);
  c.fillRect(-6, -194, 12, 226);
  const texture = new T.CanvasTexture(atlas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
