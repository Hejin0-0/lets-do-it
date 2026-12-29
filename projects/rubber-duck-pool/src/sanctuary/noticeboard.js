import * as THREE from 'three/webgpu';

const STORAGE_KEY = 'sanctuary_noticeboard_v1';

export const POSTIT_STYLES = {
  pool: { bg: '#fff3a8', edge: '#d8bf54', pin: '#c94336', badge: '#7c5c0c', },
  bond: { bg: '#ffdce6', edge: '#dc99ad', pin: '#d44c7c', badge: '#7f1f43', },
  race: { bg: '#d4f6ec', edge: '#7dc5b3', pin: '#1f8a7c', badge: '#145a51', },
  award: { bg: '#ffe7be', edge: '#d9a452', pin: '#c86a18', badge: '#763b06', },
  arrival: { bg: '#e6e0ff', edge: '#a696dc', pin: '#5b44a8', badge: '#382570', },
  spectacle: { bg: '#ffe2cc', edge: '#db9b6c', pin: '#c94c24', badge: '#78260c', },
  ecology: { bg: '#dcf4d4', edge: '#8ec47e', pin: '#2e7d3c', badge: '#1b5426', },
  system: { bg: '#f6eed9', edge: '#c6b38b', pin: '#3b6a64', badge: '#3a2618', },
};

/** What the board keeps, by the key of its text (i18n), and on which paper. */
export const NOTE_KIND = {
  'toast.secretUnlocked': 'award', 'toast.allSecrets': 'award', 'toast.hearthUnlocked': 'award', 'requests.completed': 'award', 'harmony.unlocked': 'award',
  'toast.atelierJoined': 'arrival', 'toast.hearthJoined': 'arrival', 'arrival.arrived': 'arrival', 'pomodoro.completed': 'arrival',
  'drama.poolPal': 'bond',
  'ecology.raceWinner': 'race', 'whisper.overtake': 'race', 'whisper.slideDrop': 'race',
  'spectacle.lanternToast': 'spectacle', 'spectacle.towerToast': 'spectacle', 'spectacle.towerDisband': 'spectacle', 'spectacle.geyserToast': 'spectacle',
  'mineral.infused': 'ecology', 'fishing.caughtSpecies': 'ecology', 'ecology.pearlFound': 'ecology', 'whisper.yuzu': 'ecology', 'photo.grade2': 'ecology', 'photo.grade3': 'ecology',
  'whisper.collision': 'pool', 'ecology.swirl': 'pool', 'ecology.skim': 'pool', 'quirk.grudgeWhisper': 'pool', 'quirk.hoverBurp': 'pool',
};

const BOARD_GRID = {
  cols: 4,
  rows: 3,
  marginX: 38,
  headerH: 108,
  marginBottom: 28,
  gapX: 20,
  gapY: 20,
  width: 1024,
  height: 768,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNoticeboardLog({ maxNotes = 12, seed = 1968, store = null, initialNotes = [] } = {}) {
  const rng = mulberry32(seed);
  let seq = 0;
  let totalPinned = 0;
  let notes = [];
  const listeners = new Set();

  function notify() {
    if (store) {
      try {
        store.setItem(STORAGE_KEY, JSON.stringify({ seq, totalPinned, notes }));
      } catch { /* ignore storage quota errors */ }
    }
    for (const fn of listeners) fn();
  }

  function makeNote({ text, category = 'pool', status = 'active', timeLabel = '18:12', dedupeKey = null, read = false }) {
    seq += 1;
    const style = POSTIT_STYLES[category] || POSTIT_STYLES.pool;
    const tiltDeg = +((rng() * 8.4 - 4.2)).toFixed(2);
    const jitterX = Math.round((rng() - 0.5) * 8);
    const jitterY = Math.round((rng() - 0.5) * 8);
    const pinStyle = rng() < 0.62 ? 'pushpin' : 'tape';
    return {
      id: `note_${seq}`,
      text: String(text || '').trim(),
      category: POSTIT_STYLES[category] ? category : 'pool',
      status: status === 'done' ? 'done' : 'active',
      timeLabel: String(timeLabel || '18:12'),
      dedupeKey: dedupeKey ? String(dedupeKey) : null,
      color: style.bg,
      edgeColor: style.edge,
      pinColor: style.pin,
      icon: style.icon,
      tiltDeg,
      jitterX,
      jitterY,
      pinStyle,
      count: 1,
      read: Boolean(read),
    };
  }

  if (store) {
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.notes)) {
          notes = parsed.notes.slice(0, maxNotes);
          seq = Number(parsed.seq) || notes.length;
          totalPinned = Number(parsed.totalPinned) || notes.length;
        }
      }
    } catch { /* ignore malformed persisted board */ }
  }

  if (notes.length === 0 && initialNotes.length > 0) {
    for (const spec of initialNotes.slice(0, maxNotes)) {
      notes.push(makeNote({ ...spec, read: true }));
    }
  }

  function pin({ text, category = 'pool', status = 'active', timeLabel = '18:12', dedupeKey = null } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return null;
    totalPinned += 1;

    const effectiveKey = dedupeKey || (category === 'race' ? 'race_latest' : null);
    const matchIdx = notes.findIndex((n, idx) =>
      (effectiveKey && n.dedupeKey === effectiveKey) || (idx < 3 && n.text === clean)
    );
    if (matchIdx >= 0) {
      const existing = notes[matchIdx];
      existing.text = clean;
      existing.count += 1;
      existing.timeLabel = String(timeLabel || existing.timeLabel);
      existing.status = status === 'done' ? 'done' : existing.status;
      existing.read = false;
      if (matchIdx > 0) {
        notes.splice(matchIdx, 1);
        notes.unshift(existing);
      }
      notify();
      return existing;
    }

    const created = makeNote({ text: clean, category, status, timeLabel, dedupeKey: effectiveKey, read: false });
    notes.unshift(created);
    while (notes.length > maxNotes) {
      const counts = new Map();
      let maxCount = 0;
      for (const n of notes) {
        const next = (counts.get(n.category) || 0) + 1;
        counts.set(n.category, next);
        if (next > maxCount) maxCount = next;
      }
      // Evict the oldest card from a most-represented category so no single category crowds out the others.
      let evictIdx = notes.length - 1;
      for (let i = notes.length - 1; i >= 1; i--) {
        if (counts.get(notes[i].category) === maxCount) {
          evictIdx = i;
          break;
        }
      }
      notes.splice(evictIdx, 1);
    }
    notify();
    return created;
  }

  function markAllRead() {
    let changed = false;
    for (const n of notes) {
      if (!n.read) {
        n.read = true;
        changed = true;
      }
    }
    if (changed) notify();
    return changed;
  }

  function removeNote(id) {
    const idx = notes.findIndex((n) => n.id === id);
    if (idx < 0) return false;
    notes.splice(idx, 1);
    notify();
    return true;
  }

  function clearNotes() {
    if (notes.length === 0) return false;
    notes = [];
    notify();
    return true;
  }

  function getState() {
    return {
      notes: notes.map((n) => ({ ...n })),
      unreadCount: notes.reduce((sum, n) => sum + (n.read ? 0 : 1), 0),
      totalPinned,
      maxNotes,
    };
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return { pin, markAllRead, removeNote, clearNotes, getState, onChange };
}

function getSlotRect(idx) {
  const { cols, rows, marginX, headerH, marginBottom, gapX, gapY, width, height } = BOARD_GRID;
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  if (row < 0 || row >= rows) return null;
  const cellW = (width - marginX * 2 - gapX * (cols - 1)) / cols;
  const cellH = (height - headerH - marginBottom - gapY * (rows - 1)) / rows;
  return {
    x: marginX + col * (cellW + gapX),
    y: headerH + row * (cellH + gapY),
    w: cellW,
    h: cellH,
  };
}

export function hitTestNoticeboardUv(u, v, noteCount = 0) {
  if (!Number.isFinite(u) || !Number.isFinite(v) || noteCount <= 0) return -1;
  const px = u * BOARD_GRID.width;
  const py = v * BOARD_GRID.height;
  if (py < BOARD_GRID.headerH) return -1;
  const limit = Math.min(noteCount, BOARD_GRID.cols * BOARD_GRID.rows);
  for (let i = 0; i < limit; i++) {
    const r = getSlotRect(i);
    if (r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return i;
    }
  }
  return -1;
}

function wrapTextLines(ctx, text, maxW, maxLines) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      if (lines.length >= maxLines) break;
      continue;
    }
    const next = cur + ch;
    if (ctx.measureText(next).width > maxW && cur.length > 0) {
      const spaceIdx = cur.lastIndexOf(' ');
      if (spaceIdx > cur.length * 0.45) {
        lines.push(cur.slice(0, spaceIdx));
        cur = cur.slice(spaceIdx + 1) + ch;
      } else {
        lines.push(cur);
        cur = ch;
      }
      if (lines.length >= maxLines) break;
    } else {
      cur = next;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && chars.length > lines.join('').length + 1) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

export function createDiegeticNoticeboard3D({
  canvasMesh,
  boardRoot = null,
  log,
  getStrings = () => ({
    header: 'SUANBO GUESTBOOK BOARD',
    empty: 'No notes pinned yet.\nEvents will stick here as ducks play!',
    doneStamp: 'done',
    newBadge: 'NEW',
    countFmt: (n) => `${n} notes`,
  }),
} = {}) {
  const cv = document.createElement('canvas');
  cv.width = BOARD_GRID.width;
  cv.height = BOARD_GRID.height;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  if (canvasMesh && canvasMesh.material) {
    const mat = Array.isArray(canvasMesh.material) ? canvasMesh.material[0] : canvasMesh.material;
    mat.map = tex;
    mat.color?.setHex(0xffffff);
    mat.roughness = 0.86;
    mat.metalness = 0.0;
    mat.needsUpdate = true;
  }

  let selectedNoteId = null;
  let pulseTimer = 0;

  function drawCorkBackdrop() {
    ctx.fillStyle = '#ab7d4f';
    ctx.fillRect(0, 0, cv.width, cv.height);
    // pressed cork: chips of every size and shade, a few of them bark
    const at = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < 6500; i++) {
      const x = at(i, 0) * cv.width, y = at(i, 1) * cv.height, bark = at(i, 2) < 0.06, r = 2 + at(i, 3) ** 3 * (bark ? 4 : 7), turn = at(i, 4) * 6.28;
      ctx.fillStyle = bark ? `rgba(84, 50, 26, ${0.25 + at(i, 5) * 0.35})` : `hsla(${26 + at(i, 6) * 9}, ${36 + at(i, 7) * 14}%, ${43 + at(i, 8) * 17}%, 0.5)`;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const w = turn + k * 1.047, d = r * (0.6 + at(i, 9 + k) * 0.5); ctx.lineTo(x + Math.cos(w) * d * 1.25, y + Math.sin(w) * d); }
      ctx.fill();
    }

    // Inner recessed shadow bevel around wooden frame edge
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.45)';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, cv.width - 18, cv.height - 18);

    // Subtle brass corner tacks
    for (const [bx, by] of [[28, 28], [cv.width - 28, 28], [28, cv.height - 28], [cv.width - 28, cv.height - 28]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#d4a64a';
      ctx.fill();
      ctx.strokeStyle = '#5a3d14';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawHeader(state, strings) {
    ctx.save();
    ctx.fillStyle = '#332216';
    ctx.fillRect(34, 22, cv.width - 68, 66);
    ctx.strokeStyle = '#d4a64a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(38, 26, cv.width - 76, 58);

    ctx.fillStyle = '#fdf3dc';
    ctx.font = '800 30px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(strings.header, 58, 56);

    const count = state.unreadCount > 0
      ? `${state.unreadCount} ${strings.newBadge}  ·  ${strings.countFmt(state.notes.length)}`
      : strings.countFmt(state.notes.length);
    ctx.font = '500 23px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillStyle = state.unreadCount > 0 ? '#f0c46a' : 'rgba(253, 243, 220, 0.72)';
    ctx.textAlign = 'right';
    ctx.fillText(count, cv.width - 62, 56);
    ctx.restore();
  }

  function drawPostIt(note, rect, strings) {
    const cx = rect.x + rect.w * 0.5 + note.jitterX;
    const cy = rect.y + rect.h * 0.5 + note.jitterY;
    const pw = rect.w - 6;
    const ph = rect.h - 6;
    const isSelected = selectedNoteId === note.id;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((note.tiltDeg * Math.PI) / 180);

    // Paper drop shadow (deeper at lifted bottom-right curl)
    ctx.fillStyle = 'rgba(26, 14, 6, 0.34)';
    ctx.beginPath();
    ctx.moveTo(-pw * 0.5 + 5, -ph * 0.5 + 7);
    ctx.lineTo(pw * 0.5 + 5, -ph * 0.5 + 7);
    ctx.lineTo(pw * 0.5 + 10, ph * 0.5 + 11);
    ctx.lineTo(-pw * 0.5 + 5, ph * 0.5 + 8);
    ctx.closePath();
    ctx.fill();

    // Main sticky note body with subtle top adhesive band
    ctx.fillStyle = note.color;
    ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.fillStyle = 'rgba(58, 38, 24, 0.065)';
    ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, 22);

    // Subtle curled bottom-right corner highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.moveTo(pw * 0.5 - 24, ph * 0.5);
    ctx.lineTo(pw * 0.5, ph * 0.5 - 20);
    ctx.lineTo(pw * 0.5, ph * 0.5);
    ctx.closePath();
    ctx.fill();

    // Crisp hand-inked border (accented when hovered/selected)
    ctx.strokeStyle = isSelected ? '#b82924' : note.edgeColor;
    ctx.lineWidth = isSelected ? 4 : 2;
    ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);

    // Top pin or translucent washi masking tape
    if (note.pinStyle === 'tape') {
      ctx.fillStyle = 'rgba(255, 250, 232, 0.72)';
      ctx.fillRect(-34, -ph * 0.5 - 9, 68, 20);
      ctx.strokeStyle = 'rgba(130, 112, 84, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-34, -ph * 0.5 - 9, 68, 20);
    } else {
      ctx.beginPath();
      ctx.arc(2, -ph * 0.5 + 10, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30, 16, 8, 0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -ph * 0.5 + 7, 9, 0, Math.PI * 2);
      ctx.fillStyle = note.pinColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.5, -ph * 0.5 + 4.5, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fill();
    }

    // Top-right unread red dot or repeat count badge
    ctx.font = '800 16px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#5e4328';
    ctx.fillText(note.timeLabel, -pw * 0.5 + 14, -ph * 0.5 + 12);

    if (note.count > 1) {
      const badge = `×${note.count}`;
      const bw = ctx.measureText(badge).width + 12;
      ctx.fillStyle = '#3a2618';
      ctx.beginPath();
      ctx.roundRect(pw * 0.5 - bw - 10, -ph * 0.5 + 10, bw, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#fff8e8';
      ctx.font = '800 14px "SF Mono", "Menlo", monospace';
      ctx.fillText(badge, pw * 0.5 - bw - 4, -ph * 0.5 + 14);
    } else if (!note.read) {
      ctx.beginPath();
      ctx.arc(pw * 0.5 - 18, -ph * 0.5 + 20, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d63229';
      ctx.fill();
    }

    // Event body text
    ctx.fillStyle = '#2d1c10';
    ctx.font = '700 18.5px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    const lines = wrapTextLines(ctx, note.text, pw - 26, 4);
    let ty = -ph * 0.5 + 42;
    for (const ln of lines) {
      ctx.fillText(ln, -pw * 0.5 + 13, ty);
      ty += 25;
    }

    // Completed stamp at bottom-right when status === 'done'
    if (note.status === 'done') {
      ctx.save();
      ctx.translate(pw * 0.5 - 52, ph * 0.5 - 24);
      ctx.rotate(-0.14);
      ctx.strokeStyle = '#b82924';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-38, -14, 76, 26);
      ctx.fillStyle = '#b82924';
      ctx.font = '900 15px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(strings.doneStamp, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  function redraw() {
    const state = log.getState();
    const strings = getStrings();
    drawCorkBackdrop();
    drawHeader(state, strings);

    if (state.notes.length === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(253, 245, 226, 0.90)';
      ctx.beginPath();
      ctx.roundRect(180, 290, cv.width - 360, 190, 18);
      ctx.fill();
      ctx.strokeStyle = '#5a3d20';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#3a2618';
      ctx.font = '700 24px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      const emptyLines = String(strings.empty).split('\n');
      emptyLines.forEach((ln, i) => ctx.fillText(ln, cv.width * 0.5, 368 + i * 38));
      ctx.restore();
    } else {
      for (let i = 0; i < state.notes.length && i < BOARD_GRID.cols * BOARD_GRID.rows; i++) {
        const rect = getSlotRect(i);
        if (rect) drawPostIt(state.notes[i], rect, strings);
      }
    }
    tex.needsUpdate = true;
  }

  function getCloseUpCameraRig() {
    if (!canvasMesh) return null;
    canvasMesh.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(canvasMesh);
    const center = box.getCenter(new THREE.Vector3());
    // Noticeboard faces roughly SE (+0.24, 0, +0.97 in Three.js space after -14 deg Blender Z rotation)
    const yawRad = (-14.0 * Math.PI) / 180;
    const fwd = new THREE.Vector3(-Math.sin(yawRad), 0, Math.cos(yawRad)).normalize();
    return {
      camPos: center.clone().addScaledVector(fwd, 1.56).add(new THREE.Vector3(0, 0.04, 0)),
      camTarget: center.clone().add(new THREE.Vector3(0, 0.01, 0)),
      fov: 38,
      boardWorldCenter: center,
    };
  }

  function hitTestUv(u, v) {
    const state = log.getState();
    const idx = hitTestNoticeboardUv(u, v, state.notes.length);
    return idx >= 0 ? state.notes[idx] : null;
  }

  function handleUvClick(u, v) {
    const hit = hitTestUv(u, v);
    if (!hit) return null;
    selectedNoteId = selectedNoteId === hit.id ? null : hit.id;
    redraw();
    return hit;
  }

  function pulseBoard() {
    pulseTimer = 0.55;
  }

  function update(dt) {
    if (pulseTimer > 0 && boardRoot) {
      pulseTimer = Math.max(0, pulseTimer - dt);
      const s = 1.0 + Math.sin(pulseTimer * Math.PI * 4) * 0.014 * (pulseTimer / 0.55);
      boardRoot.scale.set(s, s, s);
      if (pulseTimer <= 0) boardRoot.scale.set(1, 1, 1);
    }
  }

  log.onChange(() => {
    redraw();
    pulseBoard();
  });
  redraw();

  return {
    texture: tex,
    redraw,
    update,
    pulseBoard,
    hitTestUv,
    handleUvClick,
    getCloseUpCameraRig,
    setSelectedNoteId(id) { selectedNoteId = id; redraw(); },
    getSelectedNoteId: () => selectedNoteId,
  };
}
