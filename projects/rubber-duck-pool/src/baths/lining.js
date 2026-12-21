import * as T from 'three';
import { piece } from './kit.js';
import { basin, ceramic, main, slope } from './plan.js';

const breaks = [
  [[0,0], [1,0], [1,.32], [.65,.46], [.58,.83], [.23,1], [0,1]],
  [[0,0], [2,0], [2,.61], [2.44,.9], [2,1], [1,1], [.57,1.42], [.29,1.36], [0,1]],
  [[0,.45], [.52,.35], [1,0], [3,0], [3.27,.33], [3.66,.4], [3.45,.86], [3,1], [3,2], [2,2], [2,3],
    [1,3], [1,2.62], [.85,2.61], [.69,2], [0,2]],
  [[0,0], [.96,0], [1,.45], [1.17,.59], [2,1], [1,1], [.57,1.12], [.36,1.69], [0,2]],
];

function missingTile([u, v, kind], flip) {
  const x = Math.round((u + ceramic.x) / ceramic.pitch);
  const y = Math.round((v + ceramic.y) / ceramic.pitch);
  return breaks[kind].map(([i, j]) => new T.Vector2(
    (x + (flip ? 1 - i : i)) * ceramic.pitch - ceramic.x,
    (y + j) * ceramic.pitch - ceramic.y
  ));
}

function lining(parent, bounds, map, gaps, tint) {
  const [u, v, right, top] = bounds;
  const panel = new T.Shape([new T.Vector2(u,v), new T.Vector2(right,v), new T.Vector2(right,top), new T.Vector2(u,top)]);
  const sides = [];
  for (const [index, location] of gaps.entries()) {
    const outline = missingTile(location, index % 2);
    panel.holes.push(new T.Path(outline));
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      const front = point => map(point.x, point.y, 0);
      const back = point => map(point.x, point.y, .024);
      sides.push(...front(a), ...front(b), ...back(b), ...front(a), ...back(b), ...back(a));
    }
  }
  const rim = new T.BufferGeometry();
  rim.setAttribute('position', new T.Float32BufferAttribute(sides, 3));
  rim.computeVertexNormals();
  piece(parent, rim, 0xaf9b7f, 'stone');
  function face(depth, color, material) {
    const geometry = new T.ShapeGeometry(panel);
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setXYZ(i, ...map(points.getX(i), points.getY(i), depth));
    }
    geometry.computeVertexNormals();
    piece(parent, geometry, color, material);
  }
  face(0, tint, 'pool');
  panel.holes.length = 0;
  face(.024, 0x735e48, 'mortar');
}

export function chippedLining(parent) {
  const { half, start, end } = main;
  const floor = (x, z, d) => [x, basin(z) - d, z];
  const bed = (a, b, gaps) => lining(parent, [-half, a, half, b], floor, gaps, 0x9bb6a4);
  bed(slope.high, start, [[-4.1,4.4,1], [-2.4,7.3,2], [.9,5.1,0], [2.88,6.32,3], [4.7,6.4,2], [3.1,9.33,1]]);
  bed(slope.low, slope.high, [
    [-5.65,-4.1,3], [-5.1,-4.72,2], [-3.4,-3.73,0], [-4.1,.9,2], [-2.13,2.88,1], [-3.02,-.71,3],
    [-1.51,-3.3,2], [-.18,-1.37,2], [.26,-1.13,0], [.41,-2,1], [.2,.49,0], [1.12,1.27,2],
    [2.41,-4.6,2], [3.29,.42,3], [4.62,2.73,2], [4.81,-2.67,2], [5.62,-5.8,3],
  ]);
  bed(end, slope.low, [[-4.84,-8.7,2],[-2.28,-9.88,1],[.77,-9.23,0],[3.87,-9.92,2],[4.29,-9.21,0]]);
  const wall = [-half, -3, half, 0];
  lining(parent, wall, (x,y,d) => [x,y,end-d], [
    [-5.4,-.75,2],[-4.16,-1.78,1],[-2.13,-.6,0],[-1.27,-1.21,2],[-.82,-1.53,3],
    [.91,-1.71,1],[2.12,-1.41,2],[2.37,-.71,3],[3.58,-1.22,0],[4.94,-.78,1],
  ], 0x9dc1ac);
  lining(parent, wall, (x,y,d) => [x,y,start+d], [[-4.4,-.87,3],[-2.21,-.8,1],[2.04,-.91,2],[4.37,-.53,0]], 0x9dc1ac);
  for (const s of [-1,1]) {
    const side = (z,y,d) => [s * (half+d),y,z];
    const gaps = s < 0
      ? [[-10.31,-1.61,1],[-8.35,-.72,2],[-6.12,-1.96,0],[-5.19,-1.22,2],[-1.25,-.61,3],[1.02,-1.05,2],[4.61,-.96,1],[7.9,-.64,0]]
      : [[-9.73,-.97,1],[-8.57,-1.79,2],[-7.77,-.78,0],[-5.56,-.89,2],[-3.26,-.88,1],[-1.52,-1.32,3],[1.46,-.64,2],[5.97,-.73,3],[8.44,-.72,2]];
    lining(parent, [end,-3,start,0], side, gaps, 0x8dbdb0);
  }
}
