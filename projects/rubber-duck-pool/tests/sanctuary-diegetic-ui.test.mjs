import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

function extractIndexFunction(fnName) {
  const src = fs.readFileSync(path.join(PROJECT_ROOT, 'src', 'sanctuary', 'index.js'), 'utf8');
  const start = src.indexOf(`function ${fnName}(`);
  assert.notEqual(start, -1, `src/sanctuary/index.js must define ${fnName}`);
  const openBrace = src.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let end = -1;
  for (let i = openBrace; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '\'' || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  assert.notEqual(end, -1, `${fnName} body must have balanced braces`);
  return src.slice(start, end);
}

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

test('noticeboard keeps every category represented without dropping notes or losing unlocks under floods', async () => {
  const { createNoticeboardLog } = await import('../src/sanctuary/noticeboard.js');

  // 1) A board filled with 12 awards must still accept new bond, arrival, and ecology notes.
  const fullAwardLog = createNoticeboardLog({ maxNotes: 12, seed: 1968 });
  const awardIds = [];
  for (let i = 1; i <= 12; i++) {
    const n = fullAwardLog.pin({
      text: `⭐ Request done #${i} (+10🐚)`,
      category: 'award',
      status: 'done',
      timeLabel: `18:${String(i).padStart(2, '0')}`,
    });
    awardIds.push(n.id);
  }
  const bondPinned = fullAwardLog.pin({ text: '♥ Pool Pals: Duck A & Duck B', category: 'bond', timeLabel: '18:13' });
  const arrivalPinned = fullAwardLog.pin({ text: '✨ New visitor: Classic Duck', category: 'arrival', timeLabel: '18:14' });
  const ecologyPinned = fullAwardLog.pin({ text: '♨️ Yuzu bath infused', category: 'ecology', timeLabel: '18:15' });

  assert.ok(bondPinned, 'bond note must not be dropped when board is full of awards');
  assert.ok(arrivalPinned, 'arrival note must not be dropped when board is full of awards');
  assert.ok(ecologyPinned, 'ecology note must not be dropped when board is full of awards');

  const fullState = fullAwardLog.getState();
  assert.equal(fullState.notes.length, 12);
  assert.ok(fullState.notes.some((n) => n.id === bondPinned.id), 'bond note must remain on board');
  assert.ok(fullState.notes.some((n) => n.id === arrivalPinned.id), 'arrival note must remain on board');
  assert.ok(fullState.notes.some((n) => n.id === ecologyPinned.id), 'ecology note must remain on board');
  assert.equal(fullState.notes.filter((n) => n.category === 'award').length, 9, 'oldest awards trim down to make room for other categories');
  assert.ok(!fullState.notes.some((n) => n.id === awardIds[0]), 'oldest award should be evicted first');
  assert.ok(fullState.notes.some((n) => n.id === awardIds[11]), 'newest award should remain');

  // 2) Under a flood of ecology/pool notes, an earlier unlock award, bond, and arrival keep their places.
  const mixedLog = createNoticeboardLog({ maxNotes: 12, seed: 1968 });
  const unlockNote = mixedLog.pin({
    text: '🔓 Secret found! "Midnight Radio Roast" · Golden Duck joined.',
    category: 'award',
    status: 'done',
    timeLabel: '18:01',
  });
  const bondNote = mixedLog.pin({ text: '♥ Pool Pals: Mochi & Yuzu', category: 'bond', timeLabel: '18:02' });
  const arrivalNote = mixedLog.pin({ text: '⏱️ Focus session done! +10🐚 & "Classic Duck" arrived!', category: 'arrival', status: 'done', timeLabel: '18:03' });
  for (let i = 1; i <= 15; i++) {
    mixedLog.pin({ text: `♨️ Ecology ripple #${i}`, category: 'ecology', timeLabel: `18:${String(10 + i).padStart(2, '0')}` });
  }

  const mixedState = mixedLog.getState();
  assert.equal(mixedState.notes.length, 12);
  assert.ok(mixedState.notes.some((n) => n.id === unlockNote.id), 'unlock award must survive an ecology flood');
  assert.ok(mixedState.notes.some((n) => n.id === bondNote.id), 'bond note must survive an ecology flood');
  assert.ok(mixedState.notes.some((n) => n.id === arrivalNote.id), 'arrival note must survive an ecology flood');
  assert.equal(mixedState.notes.filter((n) => n.category === 'ecology').length, 9);

  // 3) Focus timer completion notes classify as arrival rather than award so they do not crowd awards.
  const ctx = {};
  vm.runInNewContext(`${extractIndexFunction('inferBoardCategory')}\nthis.inferBoardCategory = inferBoardCategory;`, ctx);
  assert.equal(ctx.inferBoardCategory('⏱️ Focus session done! +10🐚 & "Classic Duck" arrived!'), 'arrival');
  assert.equal(ctx.inferBoardCategory('⏱️ 집중 완료! +10🐚 & 새 손님 「오리」 도착!'), 'arrival');
  assert.equal(ctx.inferBoardCategory('⏱️ 集中完了! +10🐚 & 新客「アヒル」が到着!'), 'arrival');
  assert.equal(ctx.inferBoardCategory('🔓 Secret found! "Midnight Radio Roast"'), 'award');
});

test('overview toasts display timer completion notifications in default view and hide in photo mode', () => {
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
  const ctx = {
    toastEl,
    toastTimer: null,
    photoMode: false,
    focusMode: null,
    followedDuck: null,
    pinBoardEvent: (msg, opts) => pinned.push({ msg, opts }),
    setTimeout: (fn, ms) => {
      scheduled = { fn, ms };
      return scheduled;
    },
    clearTimeout: () => {
      cleared += 1;
    },
  };
  vm.runInNewContext(`${extractIndexFunction('showToast')}\nthis.showToast = showToast;`, ctx);

  ctx.showToast('⏱️ Focus session done! +10🐚 & "Classic Duck" arrived!', 4600);
  assert.equal(toastEl.classList.contains('hidden'), false, 'toast must display in default overview (focusMode=null, followedDuck=null)');
  assert.match(toastEl.textContent, /Focus session done/);
  assert.equal(pinned.length, 1);
  assert.equal(scheduled.ms, 4600);

  ctx.showToast('🔓 Secret found! "Midnight Radio Roast"', 4200, false);
  assert.equal(cleared, 1, 'replacing an active toast clears its prior timer');
  assert.equal(pinned.length, 1, 'boardOpts=false displays toast without re-pinning');
  assert.equal(toastEl.classList.contains('hidden'), false);

  scheduled.fn();
  assert.equal(toastEl.classList.contains('hidden'), true, 'toast should hide after its duration elapses');

  ctx.photoMode = true;
  ctx.focusMode = 'campfire';
  ctx.followedDuck = { id: 'duck-1' };
  ctx.showToast('📸 Sanctuary postcard saved!', 3200);
  assert.equal(toastEl.classList.contains('hidden'), true, 'toast must stay hidden during zero-HUD photo mode');
  assert.equal(pinned.length, 2, 'photo mode still pins the event to the noticeboard');
});
