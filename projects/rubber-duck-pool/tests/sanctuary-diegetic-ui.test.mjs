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

test('noticeboard keeps unlock award notes when repeated slide race notes arrive', async () => {
  const { createNoticeboardLog } = await import('../src/sanctuary/noticeboard.js');
  const log = createNoticeboardLog({ maxNotes: 12, seed: 1968 });

  const unlockNote = log.pin({
    text: '🔓 Secret found! "Midnight Radio Roast" · Golden S\'more Duck came to the sanctuary pool.',
    category: 'award',
    status: 'done',
    timeLabel: '18:05',
  });

  for (let i = 1; i <= 20; i++) {
    log.pin({
      text: `🏆 Copper Slide Race Winner: Duck #${i} (${(1.8 + i * 0.1).toFixed(1)}s · +8🐚)`,
      category: 'race',
      status: 'done',
      timeLabel: `18:${String(5 + i).padStart(2, '0')}`,
    });
  }

  const state = log.getState();
  assert.ok(
    state.notes.some((n) => n.id === unlockNote.id),
    'unlock award note must remain pinned on the noticeboard after repeated slide races'
  );
  const raceNotes = state.notes.filter((n) => n.category === 'race');
  assert.ok(raceNotes.length <= 2, `race notes should not flood the board, got ${raceNotes.length}`);
});

test('overview toasts display timer completion notifications in default view and hide in photo mode', async () => {
  const { createToastPresenter } = await import('../src/sanctuary/noticeboard.js');
  const classes = new Set(['hidden']);
  const toastEl = {
    textContent: '',
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
  };
  let scheduled = null;
  let cleared = 0;
  const pinned = [];
  const toast = createToastPresenter({
    element: toastEl,
    onPin: (msg, opts) => pinned.push({ msg, opts }),
    setTimer: (fn, ms) => {
      scheduled = { fn, ms };
      return scheduled;
    },
    clearTimer: () => {
      cleared += 1;
    },
  });

  const shown = toast.show('⏱️ Focus session done! +10🐚 & "Classic Duck" arrived!', 4600, {
    photoMode: false,
    focusMode: null,
    followedDuck: null,
  });
  assert.equal(shown, true, 'toast must display in default overview (focusMode=null, followedDuck=null)');
  assert.equal(toastEl.classList.contains('hidden'), false);
  assert.match(toastEl.textContent, /Focus session done/);
  assert.equal(pinned.length, 1);
  assert.equal(scheduled.ms, 4600);

  scheduled.fn();
  assert.equal(toastEl.classList.contains('hidden'), true, 'toast should hide after its duration elapses');

  const hiddenInPhoto = toast.show('📸 Sanctuary postcard saved!', 3200, { photoMode: true });
  assert.equal(hiddenInPhoto, false, 'toast must stay hidden during zero-HUD photo mode');
  assert.equal(toastEl.classList.contains('hidden'), true);
  assert.equal(cleared, 0);
});
