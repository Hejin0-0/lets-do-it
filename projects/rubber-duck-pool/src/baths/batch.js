import * as T from 'three';
import { paperAtlas } from './signs.js';

const skins = ['paint', 'plaster', 'iron', 'metal', 'brass', 'cloth', 'wood', 'rubber', 'paper', 'enamel',
  'stone', 'light', 'tile', 'deck', 'pool', 'cap', 'grate', 'print', 'mosaic', 'tag', 'glass', 'rose', 'leaf', 'marble', 'canopy', 'grass', 'basin', 'mortar'];

export const defines = Object.fromEntries(skins.map((name, i) => ['MAT_' + name.toUpperCase(), i]));

function combine(entries, atlas) {
  let vertexCount = 0, indexCount = 0;
  for (const { mesh: { geometry: g } } of entries) {
    vertexCount += g.attributes.position.count;
    indexCount += g.index?.count ?? g.attributes.position.count;
  }
  const geom = new T.BufferGeometry();
  const buffer = (name, size) => {
    const attr = new T.BufferAttribute(new Float32Array(vertexCount * size), size);
    geom.setAttribute(name, attr);
    return attr;
  };
  const indices = new Uint32Array(indexCount);
  const positions = buffer('position', 3), normals = buffer('normal', 3), colors = buffer('tint', 3);
  const uv = buffer('uv', 2), surface = buffer('surface', 3);
  const v = new T.Vector3(), normalMatrix = new T.Matrix3();
  let base = 0, offset = 0;
  function append({ geometry: g, material, matrixWorld }, row, id, kind, [u, w, du, dw]) {
    const { position, normal, color, uv: coords } = g.attributes;
    normalMatrix.getNormalMatrix(matrixWorld);
    for (let j = 0; j < position.count; j++) {
      const n = base + j;
      v.fromBufferAttribute(position, j);
      if (!row) v.applyMatrix4(matrixWorld);
      positions.setXYZ(n, v.x, v.y, v.z);
      v.fromBufferAttribute(normal, j);
      if (!row) v.applyNormalMatrix(normalMatrix);
      normals.setXYZ(n, v.x, v.y, v.z);
      const { r, g, b } = material.color;
      if (color) colors.setXYZ(n, r * color.getX(j), g * color.getY(j), b * color.getZ(j));
      else colors.setXYZ(n, r, g, b);
      if (coords) uv.setXY(n, u + du * coords.getX(j), w + dw * coords.getY(j));
      surface.setXYZ(n, kind, row, id);
    }
  }
  for (const { mesh, row, id } of entries) {
    const { geometry: g, material } = mesh;
    const kind = defines['MAT_' + material.name.toUpperCase()];
    if (kind === undefined) throw Error('Unknown surface ' + material.name);
    const region = mesh.userData.image ? atlas.locate(mesh.userData.image) : [0, 0, 1, 1];
    append(mesh, row, id, kind, region);
    const count = g.index?.count ?? g.attributes.position.count;
    for (let i = 0; i < count; i++) indices[offset++] = base + (g.index ? g.index.getX(i) : i);
    base += g.attributes.position.count;
  }
  geom.setIndex(new T.BufferAttribute(indices, 1));
  return geom;
}

function matrices(objects) {
  const width = 1024, height = Math.ceil(4 * (objects.length + 1) / width);
  const values = new Float32Array(4 * width * height);
  const map = new T.DataTexture(values, width, height, T.RGBAFormat, T.FloatType);
  const update = () => {
    for (let i = 0; i < objects.length; i++) {
      const m = objects[i];
      const offset = 16 * (i + 1);
      m.matrixWorld.toArray(values, offset);
      if (!m.visible) values[offset + 15] = 0;
    }
    map.needsUpdate = true;
  };
  update();
  return { map, update };
}

export function pack(groups, items) {
  const moving = [], sections = [];
  const atlas = paperAtlas();
  const owner = new Map(items.map((item, i) => [item.root, i + 1]));
  for (const root of groups) {
    const opaque = [], mobile = [], glass = [];
    root.updateMatrixWorld(true);
    function collect(node, id) {
      id = owner.get(node) ?? id;
      if (node.isMesh) {
        const item = items[id - 1];
        const row = item && (item.animate || item.mobile) ? moving.push(node) : 0;
        const list = node.material.name === 'glass' ? glass : item?.mobile ? mobile : opaque;
        list.push({ mesh: node, id, row });
      }
      for (const child of node.children) collect(child, id);
    }
    collect(root, 0);
    sections.push({
      solid: combine(opaque, atlas),
      mobile: mobile.length ? combine(mobile, atlas) : null,
      glass: glass.length ? combine(glass, atlas) : null,
    });
  }
  const paper = new T.CanvasTexture(atlas.sheet);
  paper.colorSpace = T.SRGBColorSpace;
  paper.anisotropy = 8;
  return { sections, transforms: matrices(moving), paper };
}

export const worldVertex = `
attribute vec3 tint, surface;
uniform sampler2D transforms;
varying vec2 st;
varying vec3 p, n, base;
flat varying int kind;
flat varying float item;
void main(){
  p = position;
  n = normal;
  kind = int(surface.x);
  item = surface.z;
  base = tint;
  st = uv;
  int i = int(surface.y);
  if(i > 0){
    int width = textureSize(transforms,0).x;
    ivec2 start = ivec2((4*i)%width,4*i/width);
    mat4 m = mat4(texelFetch(transforms,start,0),texelFetch(transforms,start+ivec2(1,0),0),
                  texelFetch(transforms,start+ivec2(2,0),0),texelFetch(transforms,start+ivec2(3,0),0));
    if(m[3].w == 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    p = (m * vec4(p,1.)).xyz;
    mat3 a = mat3(m);
    n = normalize(a * (n / vec3(dot(a[0],a[0]),dot(a[1],a[1]),dot(a[2],a[2]))));
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
}
`;

export const inputs = `
varying vec2 st;
varying vec3 p, n, base;
flat varying int kind;
flat varying float item;
`;
