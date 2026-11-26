import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

test('createNoticeboardLog deterministically pins, deduplicates, caps, marks read, and removes Post-it event notes', async () => {
  const { createNoticeboardLog, hitTestNoticeboardUv } = await import('../src/sanctuary/noticeboard.js');

  const logA = createNoticeboardLog({ maxNotes: 12, seed: 1968 });
  const logB = createNoticeboardLog({ maxNotes: 12, seed: 1968 });

  const n1A = logA.pin({ text: '상부 풀에서 오리들이 부딪혔습니다.', category: 'pool', timeLabel: '18:12', dedupeKey: 'collision' });
  const n1B = logB.pin({ text: '상부 풀에서 오리들이 부딪혔습니다.', category: 'pool', timeLabel: '18:12', dedupeKey: 'collision' });
  assert.equal(n1A.tiltDeg, n1B.tiltDeg);
  assert.equal(n1A.pinStyle, n1B.pinStyle);
  assert.ok(n1A.tiltDeg >= -4.5 && n1A.tiltDeg <= 4.5);
  assert.equal(logA.getState().unreadCount, 1);

  const n1Dup = logA.pin({ text: '상부 풀에서 오리들이 부딪혔습니다.', category: 'pool', timeLabel: '18:13', dedupeKey: 'collision' });
  assert.equal(logA.getState().notes.length, 1);
  assert.equal(n1Dup.count, 2);
  assert.equal(n1Dup.timeLabel, '18:13');

  const doneNote = logA.pin({ text: '의뢰 달성! (+10🐚)', category: 'award', status: 'done', timeLabel: '18:14' });
  assert.equal(doneNote.status, 'done');
  assert.equal(logA.getState().notes[0].id, doneNote.id);
  assert.equal(logA.getState().unreadCount, 2);

  logA.markAllRead();
  assert.equal(logA.getState().unreadCount, 0);

  for (let i = 0; i < 15; i++) {
    logA.pin({ text: `이벤트 #${i}`, category: i % 2 === 0 ? 'ecology' : 'spectacle', timeLabel: `18:${20 + i}` });
  }
  assert.equal(logA.getState().notes.length, 12);
  assert.ok(logA.getState().totalPinned >= 17);

  const firstId = logA.getState().notes[0].id;
  assert.equal(logA.removeNote(firstId), true);
  assert.equal(logA.getState().notes.length, 11);
  assert.equal(logA.removeNote('missing-note'), false);

  const topLeftIdx = hitTestNoticeboardUv(0.14, 0.28, 11);
  const bottomRightIdx = hitTestNoticeboardUv(0.86, 0.84, 12);
  const headerMiss = hitTestNoticeboardUv(0.5, 0.04, 11);
  assert.equal(topLeftIdx, 0);
  assert.equal(bottomRightIdx, 11);
  assert.equal(headerMiss, -1);

  logA.clearNotes();
  assert.equal(logA.getState().notes.length, 0);
  assert.equal(logA.getState().unreadCount, 0);
});

test('sanctuary.html moves companion controls into hidden second-book ledger and removes persistent whisper strip', () => {
  const html = fs.readFileSync(path.join(PROJECT_ROOT, 'sanctuary.html'), 'utf8');
  assert.ok(html.includes('id="ledger-book-ui"'), 'expected #ledger-book-ui spread for the second 3D book');
  assert.match(html, /id="ledger-book-ui"[^>]*class="[^"]*hidden/, 'ledger book overlay must be hidden by default');
  assert.ok(!html.includes('class="companion-pill"'), 'persistent top-right companion-pill must be removed from idle HUD');
  assert.ok(!html.includes('id="sanctuary-whisper"'), 'persistent bottom-left whisper strip must be removed in favor of 3D housefront noticeboard');
  assert.ok(html.includes('id="sl-aud-water"'), 'audio mixer controls must remain wired inside the ledger book');
  assert.ok(html.includes('id="btn-spec-lanterns"'), 'spectacle controls must remain wired inside the ledger book');
  assert.ok(html.includes('id="cmp-shop-grid"'), 'shell shop must remain wired inside the ledger book');
});

test('lookdev_config.json routes UI_Prop_ControlLedger into strict book chunk and UI_Station_Noticeboard into onsen chunk', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'tools', 'sanctuary', 'lookdev_config.json'), 'utf8'));
  const bookChunk = cfg.chunks.find((c) => c.id === 'book');
  const onsenChunk = cfg.chunks.find((c) => c.id === 'onsen');
  assert.ok(bookChunk.includeNames.includes('UI_Prop_ControlLedger'), 'book chunk must include UI_Prop_ControlLedger');
  assert.ok(onsenChunk.excludeNames.includes('UI_Prop_ControlLedger'), 'onsen chunk must exclude UI_Prop_ControlLedger');
  assert.ok(Array.isArray(cfg.cyclesExteriorBakeTargets) && cfg.cyclesExteriorBakeTargets.length >= 4, 'lookdev_config must declare Blender 5.3 Cycles exterior bake targets');
});

test('chunk_04_stations.glb includes the clickable coastal pier deck, lantern, and fishing props meshes', () => {
  const glbPath = path.join(PROJECT_ROOT, 'public', 'sanctuary', 'chunks', 'chunk_04_stations.glb');
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'stations chunk must be a valid binary glTF');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const nodesByName = new Map((gltf.nodes || []).map((n) => [n.name, n]));

  for (const name of ['L06_Coastal_Pier_Deck', 'L06_Coastal_Pier_Lantern', 'L06_Coastal_Pier_Props']) {
    const node = nodesByName.get(name);
    assert.ok(node, `chunk_04_stations.glb must contain ${name}`);
    assert.equal(typeof node.mesh, 'number', `${name} must reference a mesh`);
    const mesh = gltf.meshes?.[node.mesh];
    assert.ok(mesh && Array.isArray(mesh.primitives) && mesh.primitives.length > 0, `${name} mesh must have primitives`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'public', 'sanctuary', 'chunks', 'manifest.json'), 'utf8'));
  const stations = manifest.chunks.find((c) => c.id === 'stations');
  assert.ok(stations && stations.withinBudget, 'stations chunk must stay within its manifest size budget');
  assert.equal(stations.bytes, buf.length, 'manifest stations byte size must match chunk_04_stations.glb');
  assert.equal(stations.objectCount, gltf.nodes.length, 'manifest stations objectCount must match GLB node count');
});
