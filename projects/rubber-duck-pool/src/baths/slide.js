import * as T from 'three';
import { box, group, piece, pipe, rod } from './kit.js';
import { clamp, floorAt } from './plan.js';

const yellow = 0xfbb623, rail = 0x85817a, dark = 0x343b3b;
const deck = 4.03, center = 7.57, axis = -52.5, radius = 2.204, lip = 0.683;
const front = axis + radius;

function flumePath() {
  const points = [];
  for (let i = 0; i <= 52; i++) {
    const a = Math.PI * 2 * i / 52;
    points.push(new T.Vector3(center - radius * Math.sin(a), deck - 3.71 * i / 52, axis + radius * Math.cos(a)));
  }
  points.push(new T.Vector3(6.35, 0.21, front), new T.Vector3(4.81, 0.106, front));
  return new T.CatmullRomCurve3(points);
}

function section(path, along, angle, r) {
  const tangent = path.getTangentAt(along);
  const lateral = new T.Vector3(tangent.z, 0, -tangent.x).normalize();
  const p = path.getPointAt(along).addScaledVector(lateral, r * Math.sin(angle));
  p.y += lip - r * Math.cos(angle);
  return p;
}

const rows = 120, slices = 22, span = Math.PI * 0.517;

function bands(root, path) {
  for (let i = 0; i <= 12; i++) {
    const arc = Array.from({ length: 23 }, (_, j) => section(path, i / 12, span * (j / 11 - 1), lip + 0.067).toArray());
    pipe(root, arc, 0.041, i % 3 ? 0xca7811 : 0x6f5a3b, 'metal', 25);
    if (i > 0 && i < 10 && i % 3 === 0) {
      const mid = path.getPointAt(i / 12);
      rod(root, [center, mid.y - 0.21, axis], [mid.x, mid.y - 0.21, mid.z], 0.113, dark, 'metal', 16);
      rod(root, [mid.x, mid.y - 0.25, mid.z], [mid.x, mid.y - 0.068, mid.z], 0.187, rail, 'metal', 16);
    }
  }
}

function shells(root, path) {
  for (const r of [lip, lip + 0.053]) {
    const indices = [], positions = [];
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      for (let j = 0; j <= slices; j++) {
        const p = section(path, t, span * (2 * j / slices - 1), r);
        positions.push(...p.toArray());
        if (row === 0 || j === 0) continue;
        const i = row * (slices + 1) + j, k = i - slices - 1;
        indices.push(k - 1, i - 1, i, k - 1, i, k);
      }
    }
    const skin = new T.BufferGeometry();
    skin.setIndex(indices);
    skin.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    skin.computeVertexNormals();
    piece(root, skin, r === lip ? 0xffc030 : 0xe99c0e, 'rubber');
  }
}

function trough(root, path) {
  shells(root, path);
  for (const angle of [-span, span]) {
    const edge = Array.from({ length: rows + 1 }, (_, i) => section(path, i / rows, angle, lip).toArray());
    pipe(root, edge, 0.069, yellow, 'enamel', rows);
  }
  bands(root, path);
}

const landing = 8.67, seated = 0.902;
function stairs(root) {
  rod(root, [center, 0, axis], [center, 3.98, axis], 0.224, rail, 'metal', 28);
  rod(root, [center, 0, axis], [center, 0.14, axis], 0.387, dark, 'metal', 28);
  box(root, landing, deck - 0.114, front, 2.23, 0.199, 1.64, dark, 'metal');
  box(root, landing, deck - 0.006, front, 2.2, 0.039, 1.59, 0x495752, 'grate');
  for (const side of [-1, 1]) {
    const z = front + 0.78 * side;
    for (const x of [7.89, 9.47]) {
      rod(root, [x, 0, z], [x, deck + 1.09, z], 0.061, rail, 'metal');
      rod(root, [x, 0, z], [x, 0.13, z], 0.136, dark, 'metal');
    }
    const x = landing + side * 0.37;
    pipe(root, [[x, 0, front + 1.064], [x, 2, front + 0.971], [x, deck + 0.74, front + 0.83],
      [x, deck + 0.96, front + 0.709], [x, deck + 0.96, front + 0.462], [x, deck, front + 0.442]], 0.044, rail, 'metal', 32);
  }
  for (let i = 1; i <= 14; i++) {
    const y = deck * i / 14;
    const z = front + 1.064 - 0.22 * i / 14;
    box(root, landing, y, z, 0.81, 0.056, 0.179, rail, 'metal');
    box(root, landing, y + 0.03, z, 0.74, 0.014, 0.116, dark, 'rubber');
  }
  for (const h of [deck + 0.32, deck + 0.69, deck + 1.09]) {
    pipe(root, [[7.61, h, front - 0.782], [9.435, h, front - 0.782], [9.523, h, front - 0.604],
      [9.523, h, front + 0.648], [9.432, h, front + 0.78], [9.13, h, front + 0.78]], 0.039, yellow, 'enamel');
  }
}

function ride(path, t) {
  const climb = clamp(t / 0.32, 0, 1);
  if (t < 0.32) return new T.Vector3(landing, 1.61 + deck * climb, front + 1.5 - 0.14 * climb);
  if (t < 0.45) {
    const k = (t - 0.32) / 0.13;
    return new T.Vector3(landing - (landing - center) * Math.max(0, k - 0.54) / 0.46,
      deck + 1.61 - (1.61 - seated) * Math.max(0, k - 0.34) / 0.66, front + 1.36 * Math.max(0, 1 - k / 0.53));
  }
  const fraction = (t - 0.45) / 0.46;
  if (t <= 0.91) return path.getPointAt(fraction * (0.38 + 0.62 * fraction)).add(new T.Vector3(0, seated, 0));
  const end = path.getPointAt(1);
  const s = (t - 0.91) / 0.09;
  end.x -= s * (2.66 - 1.189 * s);
  end.y += seated + (floorAt(end) + 1.61 - end.y - seated) * Math.min(1, s * s * 5.2);
  return end;
}

export function flume(parent, use) {
  const root = group(parent), path = flumePath();
  trough(root, path);
  stairs(root);
  use({ id: 'flume', root, kind: 'slide', ride: (t) => ride(path, t) });
}
