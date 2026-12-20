import * as T from 'three';

export function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
  const root = new T.Group();
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  parent.add(root);
  return root;
}

const surface = new Map();

export function piece(parent, geometry, color, skin = 'paint') {
  const key = skin + color;
  if (!surface.has(key)) {
    const material = new T.MeshBasicMaterial({ color, side: T.DoubleSide });
    material.name = skin;
    surface.set(key, material);
  }
  const mesh = new T.Mesh(geometry, surface.get(key));
  parent.add(mesh);
  return mesh;
}

const cube = new T.BoxGeometry();
const ball = new T.SphereGeometry(1, 20, 12);
const up = new T.Vector3(0, 1, 0);
const tubes = new Map();

function size(mesh, x, y, z, width, height, depth) {
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  return mesh;
}

export function box(parent, x, y, z, width, height, depth, color, skin) {
  return size(piece(parent, cube, color, skin), x, y, z, width, height, depth);
}

export function orb(parent, x, y, z, rx, ry, rz, color, skin) {
  return size(piece(parent, ball, color, skin), x, y, z, rx, ry, rz);
}

export function rod(parent, a, b, radius, color, skin, segments = 12) {
  if (!tubes.has(segments)) tubes.set(segments, new T.CylinderGeometry(1, 1, 1, segments));
  const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
  const m = piece(parent, tubes.get(segments), color, skin);
  m.position.set(...a).addScaledVector(axis, 0.5);
  m.scale.set(radius, axis.length(), radius);
  m.quaternion.setFromUnitVectors(up, axis.normalize());
  return m;
}

export function pipe(parent, points, radius, color, skin, steps = 20) {
  const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return piece(parent, new T.TubeGeometry(line, steps, radius, 10), color, skin);
}

export function panel(parent, x, y, z, width, height, image, yaw = 0, skin = 'print') {
  const mesh = piece(parent, new T.PlaneGeometry(width, height), 0xffffff, skin);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  mesh.userData.image = image;
  return mesh;
}

export function graffiti(parent, x, y, z, w, h, mirrored) {
  const mesh = panel(parent, x, y, z, w, h, null, 0, 'tag');
  if (mirrored) {
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
}

export function print(parent, x, y, z, width, height, text, background, foreground, yaw = 0) {
  return panel(parent, x, y, z, width, height, { text, background, foreground, aspect: width / height }, yaw);
}

export function placard(parent, use, id, x, y, z, width, height, text, background, foreground) {
  const root = print(parent, x, y, z, width, height, text, background, foreground);
  use({ id, root, kind: 'read' });
}

export function rng(seed) {
  return () => {
    seed = (Math.imul(22695477, seed) + 1) >>> 0;
    return seed / 4294967296;
  };
}

export function patch(parent, columns, rows, color, position, skin = 'cloth') {
  const vertices = [], triangles = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      vertices.push(...position(i / columns, j / rows));
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i;
        triangles.push(a, a + columns + 1, a + 1, a + 1, a + columns + 1, a + columns + 2);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return piece(parent, geometry, color, skin);
}
