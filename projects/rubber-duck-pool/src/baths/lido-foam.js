import * as T from 'three';
import { piece, rod } from './kit.js';

const board = new T.Shape();
board.moveTo(-0.174, 0.165);
board.bezierCurveTo(-0.174, 0.386, 0.174, 0.386, 0.174, 0.165);
board.lineTo(0.182, -0.246);
board.quadraticCurveTo(0.18, -0.279, 0.14, -0.272);
board.quadraticCurveTo(0, -0.209, -0.14, -0.272);
board.quadraticCurveTo(-0.18, -0.279, -0.182, -0.246);
board.closePath();
for (const side of [-1, 1]) {
  const hole = new T.Path();
  hole.absellipse(side * 0.085, 0.18, 0.049, 0.081, 0, Math.PI * 2, false, -side * 0.12);
  board.holes.push(hole);
}
const foam = new T.ExtrudeGeometry(board, {
  depth: 0.064, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 3, curveSegments: 13,
});
foam.rotateX(-Math.PI / 2);

export function kickboard(parent, color, stripe) {
  piece(parent, foam, color, 'rubber');
  for (const side of [-1, 1]) {
    for (const x of [0.086, 0.109]) {
      rod(parent, [side * x, 0.073, 0.229], [side * x, 0.073, -0.053], x < .1 ? 0.006 : 0.011, stripe, 'rubber');
    }
  }
}

export function noodle(parent, color, bend) {
  const curve = new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return new T.Vector3(1.47 * (t - 0.5), 0.019 + Math.cos(t * 6.28) * 0.014, bend * Math.sin(Math.PI*t) - bend/2);
  }));
  piece(parent, new T.TubeGeometry(curve, 26, 0.061, 14), color, 'rubber');
  for (const side of [0,1]) {
    const axis = curve.getTangent(side).multiplyScalar(1-2*side);
    const point = curve.getPoint(side);
    const cap = piece(parent, new T.RingGeometry(.018, .061, 14), color, 'rubber');
    cap.position.copy(point);
    cap.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), axis);
    const near = point.clone().addScaledVector(axis, 0.007);
    const stop = point.clone().addScaledVector(axis, 0.042);
    rod(parent, near.toArray(), stop.toArray(), .019, 0x483d32, 'rubber');
    for (const t of [0.071, 0.116, 0.141]) {
      const a = point.clone().addScaledVector(axis, t);
      const b = a.clone().addScaledVector(axis, t === 0.071 ? 0.03 : 0.012);
      rod(parent, a.toArray(), b.toArray(), 0.063, 0xffe7aa, 'rubber', 16);
    }
  }
}
