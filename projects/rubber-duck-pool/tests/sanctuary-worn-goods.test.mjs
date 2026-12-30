import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { measurePieces, wearGoods } from '../src/sanctuary/worn-goods.js';

const span = (list) => Math.max(...list) - Math.min(...list);

test('every piece of a loaded model is measured along its own length', () => {
  const beam = new THREE.BoxGeometry(2, 0.1, 0.2).rotateZ(0.5).rotateY(0.8), post = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 24).translate(3, 0, 0), tub = new THREE.CylinderGeometry(0.2, 0.17, 0.2, 24).translate(0, 0, 3);
  const parts = [beam, post, tub], stuff = measurePieces(mergeGeometries(parts), new THREE.Matrix4()).attributes.stuff;
  let at = 0; const ids = parts.map((g, k) => {
    const n = g.attributes.position.count, own = Array.from({ length: n }, (_, i) => [stuff.getX(at + i), stuff.getY(at + i), stuff.getZ(at + i)]); at += n;
    assert.equal(new Set(own.map((s) => s[2])).size, 1, 'a piece has one number');
    assert.ok(Math.abs(span(own.map((s) => s[0])) - [2, 1.5, 0.2][k]) < 0.01, `piece ${k} runs along its length: ${span(own.map((s) => s[0]))}`);
    return own[0][2];
  });
  assert.equal(new Set(ids).size, 3);
});

test('across a board with rounded arrises the measure spans its whole width', () => {
  const board = new RoundedBoxGeometry(1.6, 0.04, 0.9, 6, 0.012).rotateY(0.4), { stuff, normal } = measurePieces(board, new THREE.Matrix4()).attributes;
  const top = Array.from({ length: normal.count }, (_, i) => i).filter((i) => normal.getY(i) > 0.99).map((i) => stuff.getY(i));
  assert.ok(span(top) > 0.85, `${span(top)}`);
  // a bevel of one step, its normals smoothed into the faces': each face still spans its own width
  const rail = new RoundedBoxGeometry(1.6, 0.08, 0.13, 1, 0.006), p = rail.attributes.position, s = measurePieces(rail, new THREE.Matrix4()).attributes.stuff;
  const front = Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getZ(i) > 0.0649 && Math.abs(p.getX(i)) < 0.795);
  for (const i of front) assert.ok(Math.abs(Math.abs(s.getY(i)) - Math.abs(p.getY(i))) < 1e-4, `${s.getY(i)} at ${p.getY(i)}`);
  assert.ok(span(front.map((i) => s.getY(i))) > 0.06);
  // and a face that hangs loose, with the normals it had on its box
  const face = new THREE.PlaneGeometry(1.4, 0.07); for (let i = 0; i < 4; i++) face.attributes.normal.setXYZ(i, 0.58 * Math.sign(face.attributes.position.getX(i)), 0.58 * Math.sign(face.attributes.position.getY(i)), 0.58);
  const loose = measurePieces(face, new THREE.Matrix4()).attributes.stuff;
  assert.ok(Math.abs(span([0, 1, 2, 3].map((i) => loose.getY(i))) - 0.07) < 1e-4);
});

test('round a post the measure across never jumps, but at its seam', () => {
  const g = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 48, 1, true), stuff = measurePieces(g, new THREE.Matrix4()).attributes.stuff;
  for (let i = 0; i < 48; i++) assert.ok(Math.abs(stuff.getY(i) - stuff.getY(i + 1)) < 0.012, `step ${i}`);
});

test('loaded furniture takes worn finishes, wood only where its scan came', () => {
  const root = new THREE.Group(), mesh = (name) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name })); root.add(m); return m; };
  const desk = mesh('M_AAA_Keyaki_Dark__CE_desk'), hinge = mesh('M_AAA_Brass_Patinated'), page = mesh('M_Book_Dynamic_Left'), scan = { color: new THREE.Texture(), normal: new THREE.Texture() };
  assert.equal(wearGoods(root, null), 1);
  assert.equal(hinge.material.name, 'M_Worn_Brass');
  assert.equal(wearGoods(root, scan), 1);
  assert.equal(desk.material.name, 'M_Worn_Keyaki');
  assert.equal(page.material.name, 'M_Book_Dynamic_Left');
});
