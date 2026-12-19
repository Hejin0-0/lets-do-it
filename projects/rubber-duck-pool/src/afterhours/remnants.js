import * as T from 'three';

function palette() {
  const colors = {
    cardboard: 0x66533e,
    cardboardEdge: 0x4a3b2b,
    crease: 0x3c3025,
    blanket: 0x49514c,
    blanketFold: 0x59605a,
    pillow: 0x777267,
    bag: 0x454a43,
    bagPocket: 0x51564d,
    strap: 0x272d2b,
    buckle: 0x807a69,
    steel: 0x777b74,
    steelDark: 0x414944,
    steelEdge: 0xaaa89b,
    rust: 0x70503c,
    label: 0x735d4d,
    bottle: 0x75817a,
    bottleGreen: 0x52695f,
    bottleAmber: 0x725d47,
    cap: 0x595f59,
    paper: 0x9b9584,
    paperDark: 0x716e60,
    stone: 0x716b5e,
    stoneDark: 0x514e46,
    leaf: 0x6a5b3c,
    leafDark: 0x4e4934,
    duck: 0xe0b943,
    duckWing: 0xd3ac3d,
    duckDirt: 0x9b873e,
    beak: 0xb96729,
    beakLower: 0xa95b24,
    eye: 0x171812,
    glint: 0xd5d0b5,
  };
  return Object.fromEntries(Object.entries(colors).map(([key, color]) => [key, new T.MeshBasicMaterial({ color })]));
}

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function ellipsoid(parent, material, x, y, z, rx, ry, rz, width = 16, height = 10) {
  const mesh = add(parent, new T.SphereGeometry(1, width, height), material, x, y, z);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

function block(parent, material, x, y, z, width, height, depth) {
  return add(parent, new T.BoxGeometry(width, height, depth), material, x, y, z);
}

function cord(parent, material, points, radius = 0.004) {
  const path = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
  return add(parent, new T.TubeGeometry(path, Math.max(8, points.length * 3), radius, 5, false), material);
}

function softBox(width, height, depth, power = 0.57) {
  const geometry = new T.SphereGeometry(1, 24, 16);
  const p = geometry.attributes.position;
  const shape = (n) => Math.sign(n) * Math.pow(Math.abs(n), power);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const wrinkle = 1 + 0.025 * Math.sin(8 * y + 5 * x) * Math.cos(6 * z);
    p.setXYZ(i, shape(x) * width * 0.5 * wrinkle, shape(y) * height * 0.5, shape(z) * depth * 0.5 * wrinkle);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function cloth(parent, material, edgeMaterial, x, z, width, length, base, loft, phase) {
  const columns = 20,
    rows = 28;
  const positions = [],
    indices = [],
    top = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    top[j] = [];
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const edgeU = Math.pow(Math.abs(2 * u - 1), 4);
      const edgeV = Math.pow(Math.abs(2 * v - 1), 4);
      const px = width * (u - 0.5) + 0.018 * edgeU * Math.sin(v * 16 + phase);
      const pz = length * (v - 0.5) + 0.022 * edgeV * Math.sin(u * 12 + phase);
      const fullness = Math.pow(Math.max(0, Math.sin(Math.PI * u) * Math.sin(Math.PI * v)), 0.7);
      const creases = (0.012 * Math.sin(16 * u + 5 * v + phase) + 0.008 * Math.sin(28 * v - 7 * u + phase)) * fullness;
      const fold =
        0.028 * Math.exp(-Math.pow((v - 0.62 - 0.09 * Math.sin(6 * u + phase)) / 0.09, 2)) * Math.sin(Math.PI * u);
      const py = base + loft * fullness + creases + fold;
      positions.push(px, py, pz);
      top[j][i] = [px, py, pz];
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i,
          b = a + columns + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const perimeter = [];
  for (let i = 0; i <= columns; i++) perimeter.push(top[0][i]);
  for (let j = 1; j <= rows; j++) perimeter.push(top[j][columns]);
  for (let i = columns - 1; i >= 0; i--) perimeter.push(top[rows][i]);
  for (let j = rows - 1; j > 0; j--) perimeter.push(top[j][0]);
  const n = perimeter.length,
    start = positions.length / 3;
  for (const [px, , pz] of perimeter) positions.push(px, base - 0.008, pz);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const currentTop = topIndex(i),
      nextTop = topIndex(next);
    indices.push(currentTop, nextTop, start + i, nextTop, start + next, start + i);
  }
  function topIndex(i) {
    if (i <= columns) return i;
    i -= columns + 1;
    if (i < rows) return (i + 1) * (columns + 1) + columns;
    i -= rows;
    if (i < columns) return rows * (columns + 1) + columns - 1 - i;
    i -= columns;
    return (rows - 1 - i) * (columns + 1);
  }
  const bottomCenter = positions.length / 3;
  positions.push(0, base - 0.008, 0);
  for (let i = 0; i < n; i++) indices.push(bottomCenter, start + ((i + 1) % n), start + i);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const fabric = new T.Group();
  fabric.position.set(x, 0, z);
  parent.add(fabric);
  add(fabric, geometry, material);
  const hem = [0, 4, 8, 12, 16, 20].map((i) => {
    const [px, py, pz] = top[1][i];
    return [px, py + 0.003, pz];
  });
  cord(fabric, edgeMaterial, hem, 0.003);
}

function cardboard(parent, material, edgeMaterial, x, z, width, length, rotation) {
  const geometry = new T.BoxGeometry(width, 0.016, length, 4, 1, 6);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      pz = p.getZ(i);
    p.setY(i, p.getY(i) + 0.008 * Math.sin(3 * pz + px));
  }
  geometry.computeVertexNormals();
  const sheet = new T.Group();
  sheet.position.set(x, 0.016, z);
  sheet.rotation.y = rotation;
  parent.add(sheet);
  add(sheet, geometry, material);
  block(sheet, edgeMaterial, 0, 0.012, 0, width - 0.04, 0.002, 0.007);
  block(sheet, edgeMaterial, width * 0.27, 0.012, 0, 0.004, 0.002, length - 0.08);
}

function backpack(parent, materials, x, z) {
  const bag = new T.Group();
  bag.position.set(x, 0, z);
  bag.rotation.y = -Math.PI / 2;
  parent.add(bag);
  add(bag, softBox(0.43, 0.54, 0.25), materials.bag, 0, 0.31, 0);
  add(bag, softBox(0.34, 0.25, 0.13), materials.bagPocket, 0, 0.22, 0.125);
  add(bag, softBox(0.39, 0.15, 0.2), materials.bag, 0, 0.48, 0.035);
  for (const side of [-1, 1]) {
    block(bag, materials.strap, side * 0.13, 0.34, 0.187, 0.027, 0.31, 0.008);
    block(bag, materials.buckle, side * 0.13, 0.235, 0.195, 0.042, 0.035, 0.008);
    block(bag, materials.strap, side * 0.13, 0.235, 0.2, 0.025, 0.018, 0.004);
    cord(
      bag,
      materials.strap,
      [
        [side * 0.12, 0.47, -0.1],
        [side * 0.2, 0.39, -0.18],
        [side * 0.19, 0.17, -0.18],
        [side * 0.12, 0.08, -0.1],
      ],
      0.012,
    );
  }
  cord(
    bag,
    materials.strap,
    [
      [-0.065, 0.52, 0],
      [-0.065, 0.6, 0],
      [0.065, 0.6, 0],
      [0.065, 0.52, 0],
    ],
    0.01,
  );
  cord(
    bag,
    materials.strap,
    [
      [-0.14, 0.29, 0.193],
      [0, 0.3, 0.2],
      [0.14, 0.29, 0.193],
    ],
    0.003,
  );
  block(bag, materials.buckle, 0.08, 0.28, 0.205, 0.01, 0.025, 0.005);
}

function can(parent, materials, x, z, angle, labelMaterial = materials.label) {
  const group = new T.Group();
  group.position.set(x, 0.041, z);
  group.rotation.y = angle;
  parent.add(group);
  const cylinder = new T.Group();
  cylinder.rotation.z = Math.PI / 2;
  group.add(cylinder);
  const geometry = new T.CylinderGeometry(0.035, 0.035, 0.12, 16, 5);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      py = p.getY(i),
      pz = p.getZ(i);
    const dent =
      1 - 0.12 * Math.exp(-Math.pow((py + 0.018) / 0.027, 2)) * Math.max(0, Math.cos(Math.atan2(pz, px) - 0.4));
    p.setX(i, px * dent);
    p.setZ(i, pz * dent);
  }
  geometry.computeVertexNormals();
  add(cylinder, geometry, materials.steel);
  add(cylinder, new T.CylinderGeometry(0.0356, 0.0356, 0.052, 16, 1, true), labelMaterial);
  for (const y of [-0.059, 0.059])
    add(cylinder, new T.CylinderGeometry(0.036, 0.036, 0.004, 16), materials.steelEdge, 0, y, 0);
  const pull = add(cylinder, new T.TorusGeometry(0.009, 0.002, 4, 10), materials.steelDark, 0, 0.062, 0);
  pull.rotation.x = Math.PI / 2;
  pull.scale.set(0.75, 1.3, 1);
}

function bottle(parent, materials, x, z, angle, material = materials.bottle) {
  const group = new T.Group();
  group.position.set(x, 0.042, z);
  group.rotation.y = angle;
  parent.add(group);
  const lying = new T.Group();
  lying.rotation.z = Math.PI / 2;
  group.add(lying);
  const profile = [
    [0, 0],
    [0.027, 0],
    [0.033, 0.008],
    [0.034, 0.025],
    [0.032, 0.04],
    [0.034, 0.1],
    [0.032, 0.15],
    [0.026, 0.17],
    [0.014, 0.188],
    [0.012, 0.208],
    [0, 0.208],
  ].map(([r, y]) => new T.Vector2(r, y));
  add(lying, new T.LatheGeometry(profile, 16), material);
  add(lying, new T.CylinderGeometry(0.0345, 0.0345, 0.037, 16, 1, true), materials.paperDark, 0, 0.09, 0);
  add(lying, new T.CylinderGeometry(0.014, 0.014, 0.014, 12), materials.cap, 0, 0.206, 0);
  for (const y of [0.026, 0.041, 0.145]) add(lying, new T.CylinderGeometry(0.034, 0.034, 0.002, 16), material, 0, y, 0);
}

function paper(parent, materials, x, z, angle, width = 0.17, length = 0.23) {
  const sheet = new T.Group();
  sheet.position.set(x, 0.008, z);
  sheet.rotation.y = angle;
  parent.add(sheet);
  const geometry = new T.BoxGeometry(width, 0.004, length, 4, 1, 4);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      pz = p.getZ(i);
    p.setY(i, p.getY(i) + 0.006 * Math.sin(px * 19 + pz * 11 + angle));
  }
  geometry.computeVertexNormals();
  add(sheet, geometry, materials.paper);
  for (let i = 0; i < 3; i++)
    block(sheet, materials.paperDark, 0, 0.012, -length * 0.2 + i * 0.025, width * (0.52 - 0.09 * i), 0.001, 0.002);
}

function wasteBin(parent, materials, x, z, fallen = false) {
  const group = new T.Group();
  group.position.set(x, fallen ? 0.225 : 0, z);
  if (fallen) group.rotation.z = Math.PI / 2;
  parent.add(group);
  const profile = [
    [0, 0.012],
    [0.162, 0.012],
    [0.175, 0.03],
    [0.205, 0.5],
    [0.213, 0.515],
    [0.204, 0.525],
    [0.193, 0.5],
    [0.165, 0.052],
    [0, 0.052],
  ].map(([r, y]) => new T.Vector2(r, y));
  add(group, new T.LatheGeometry(profile, 24), materials.steelDark);
  add(group, new T.CylinderGeometry(0.215, 0.215, 0.012, 24, 1, true), materials.steel, 0, 0.515, 0);
  add(group, new T.CylinderGeometry(0.178, 0.178, 0.009, 24, 1, true), materials.steel, 0, 0.045, 0);
  for (const [a, y, sx, sy] of [
    [0.2, 0.17, 0.045, 0.03],
    [1.7, 0.32, 0.038, 0.052],
    [3.6, 0.12, 0.055, 0.023],
    [4.7, 0.4, 0.029, 0.06],
    [5.8, 0.28, 0.034, 0.021],
  ]) {
    const radius = 0.175 + y * 0.06;
    const stain = ellipsoid(group, materials.rust, Math.cos(a) * radius, y, Math.sin(a) * radius, sx, sy, 0.004, 8, 6);
    stain.rotation.y = Math.PI / 2 - a;
  }
}

function duck(parent, materials, x, z, angle, name) {
  const group = new T.Group();
  group.name = name;
  group.position.set(x, 0, z);
  group.rotation.y = angle;
  parent.add(group);
  const body = ellipsoid(group, materials.duck, 0, 0.068, -0.018, 0.103, 0.068, 0.128, 28, 18);
  const p = body.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      py = p.getY(i),
      pz = p.getZ(i);
    p.setY(i, py + 0.13 * Math.max(0, -pz - 0.2) * Math.max(0, 1 - Math.abs(px)));
  }
  body.geometry.computeVertexNormals();
  ellipsoid(group, materials.duck, 0, 0.127, -0.116, 0.052, 0.035, 0.041, 20, 12).rotation.x = -0.35;
  ellipsoid(group, materials.duck, 0, 0.151, 0.053, 0.058, 0.058, 0.058, 24, 16);
  for (const side of [-1, 1]) {
    const wing = ellipsoid(group, materials.duckWing, side * 0.088, 0.08, -0.038, 0.014, 0.034, 0.071, 18, 12);
    wing.rotation.y = side * 0.12;
    ellipsoid(group, materials.eye, side * 0.041, 0.165, 0.091, 0.0064, 0.0078, 0.0047, 12, 8);
    ellipsoid(group, materials.glint, side * 0.042, 0.168, 0.095, 0.0017, 0.0017, 0.0015, 8, 6);
    ellipsoid(group, materials.duckDirt, side * 0.099, 0.05, -0.074, 0.0023, 0.01, 0.021, 10, 6).rotation.y = side * 0.16;
  }
  ellipsoid(group, materials.beak, 0, 0.135, 0.111, 0.039, 0.012, 0.035, 20, 10);
  ellipsoid(group, materials.beakLower, 0, 0.127, 0.112, 0.036, 0.007, 0.032, 20, 10);
  for (const side of [-1, 1])
    ellipsoid(group, materials.beakLower, side * 0.016, 0.145, 0.12, 0.0018, 0.0012, 0.0024, 8, 6);
  ellipsoid(group, materials.duckDirt, 0.025, 0.027, -0.133, 0.024, 0.008, 0.003, 10, 6);
}

function leaf(parent, material, x, z, angle, size) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0.003, -0.5, -0.18, 0.004, -0.15, -0.12, 0.005, 0.25, 0, 0.01, 0.5, 0.12, 0.005, 0.25, 0.18, 0.004, -0.15, 0,
        0.014, 0, 0, 0, -0.5, -0.18, 0, -0.15, -0.12, 0, 0.25, 0, 0, 0.5, 0.12, 0, 0.25, 0.18, 0, -0.15,
      ],
      3,
    ),
  );
  geometry.setIndex([
    0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6, 7, 12, 8, 7, 11, 12, 8, 12, 9, 9, 12, 10, 0, 7, 8, 0, 8, 1, 1,
    8, 9, 1, 9, 2, 2, 9, 10, 2, 10, 3, 3, 10, 11, 3, 11, 4, 4, 11, 12, 4, 12, 5, 5, 12, 7, 5, 7, 0,
  ]);
  geometry.computeVertexNormals();
  const mesh = add(parent, geometry, material, x, 0.002, z);
  mesh.scale.setScalar(size);
  mesh.rotation.y = angle;
}

function rubble(parent, materials, x, z, seed) {
  let state = seed;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const stone = new T.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 11; i++) {
    const px = x + (random() - 0.5) * 0.53,
      pz = z + (random() - 0.5) * 0.53;
    if (i < 6) {
      const size = 0.014 + random() * 0.034;
      const chip = add(parent, stone, i % 3 ? materials.stone : materials.stoneDark, px, size * 0.28, pz);
      chip.scale.set(size, size * (0.25 + random() * 0.2), size * (0.45 + random() * 0.65));
      chip.rotation.y = random() * Math.PI * 2;
    } else {
      leaf(parent, i % 2 ? materials.leaf : materials.leafDark, px, pz, random() * Math.PI * 2, 0.07 + random() * 0.09);
    }
  }
}

export function remnants() {
  const materials = palette();
  const group = new T.Group();
  group.name = 'remnants';
  const shelter = new T.Group();
  shelter.name = 'shelter';
  group.add(shelter);
  cardboard(shelter, materials.cardboard, materials.cardboardEdge, 8.25, 3.4, 0.74, 2.35, -0.015);
  cardboard(shelter, materials.cardboard, materials.crease, 8.91, 3.45, 0.76, 2.3, 0.018);
  cloth(shelter, materials.blanket, materials.strap, 8.52, 3.55, 1.2, 1.94, 0.055, 0.085, 0.2);
  cloth(shelter, materials.blanketFold, materials.blanket, 8.55, 4.0, 1.05, 0.95, 0.115, 0.055, 1.5);
  cloth(shelter, materials.pillow, materials.blanket, 8.55, 2.75, 0.72, 0.42, 0.12, 0.09, 3.4);
  backpack(shelter, materials, 9.04, 4.78);
  can(shelter, materials, 8.0, 4.82, 0.4);
  can(shelter, materials, 8.38, 4.98, 2.3, materials.steelDark);
  bottle(shelter, materials, 7.98, 2.05, -0.7, materials.bottleAmber);
  paper(shelter, materials, 8.88, 1.95, -0.2, 0.18, 0.24);

  const litter = new T.Group();
  litter.name = 'scattered-litter';
  group.add(litter);
  wasteBin(litter, materials, -9.12, -8.7);
  wasteBin(litter, materials, 9.15, -8.8, true);
  for (const [x, z, angle, color] of [
    [-8.95, -4.8, 0.7, materials.label],
    [-7.0, 2.9, 1.1, materials.steelDark],
    [-9.2, 10.8, 2.2, materials.rust],
    [-3.5, 12.75, -0.5, materials.label],
    [2.2, -12.5, 1.4, materials.steelDark],
    [7.2, -3.6, 0.1, materials.rust],
    [8.65, 8.1, 2.3, materials.label],
    [3.8, 13.35, -1.2, materials.steelDark],
  ])
    can(litter, materials, x, z, angle, color);
  for (const [x, z, angle, color] of [
    [-9.1, -11.8, 0.8, materials.bottleGreen],
    [-6.8, -2.1, -0.6, materials.bottle],
    [-8.45, 7.3, 1.6, materials.bottleAmber],
    [-1.9, 13.35, 0.4, materials.bottle],
    [1.5, -12.2, 1.0, materials.bottleGreen],
    [8.1, -6.8, 2.1, materials.bottleAmber],
    [6.9, 6.9, -0.9, materials.bottle],
    [8.9, 12.5, 0.2, materials.bottleGreen],
  ])
    bottle(litter, materials, x, z, angle, color);
  for (const [x, z, angle] of [
    [-9.2, -6.5, 0.3],
    [-7.3, 5.5, -0.7],
    [-4.6, 13.1, 1.4],
    [0.3, -13.3, 0.4],
    [8.7, -12.0, -0.5],
    [7.4, 9.4, 0.8],
    [4.2, 12.2, -0.3],
  ])
    paper(litter, materials, x, z, angle);
  const patches = [
    [-9.25, -12.6],
    [-9.3, -6.1],
    [-7.1, -0.8],
    [-9.25, 4.6],
    [-7.0, 9.8],
    [-4.0, 13.9],
    [1.8, 12.3],
    [5.0, -12.2],
    [-2.4, -13.6],
    [8.8, -12.5],
    [7.05, -5.0],
    [9.1, -1.0],
    [8.8, 7.0],
    [7.4, 11.8],
    [9.2, 13.7],
  ];
  patches.forEach(([x, z], index) => rubble(litter, materials, x, z, 7189 + index * 137));
  duck(group, materials, -5.3, 11.25, Math.atan2(9.3, 2.35), 'duck-near');
  duck(group, materials, 5.2, -11.2, -0.8, 'duck-far');
  return group;
}
