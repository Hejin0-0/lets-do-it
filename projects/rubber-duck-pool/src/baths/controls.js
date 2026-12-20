export function controls(canvas, act, look, wake) {
  const keys = new Set(), hands = new Map();
  const stick = { x: 0, z: 0 };
  const down = (code) => Number(keys.has(code));
  const locked = () => document.pointerLockElement === canvas;
  const commands = { KeyR: 'reset', KeyE: 'use', KeyQ: 'alternate', KeyF: 'torch', KeyM: 'mute', Escape: 'leave' };
  function clear() {
    keys.clear();
    hands.clear();
    stick.x = stick.z = 0;
  }
  window.addEventListener('blur', clear);
  document.addEventListener('pointerlockchange', clear);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    wake();
    keys.add(e.code);
    if (commands[e.code]) act(commands[e.code]);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.pointerType === 'mouse') wake();
    if (locked()) return act('use');
    canvas.setPointerCapture(e.pointerId);
    hands.set(e.pointerId, {
      x: e.clientX, y: e.clientY, time: e.timeStamp, dx: 0, dy: 0, moved: false,
      walk: e.pointerType === 'touch' && e.clientX < canvas.clientWidth / 2,
    });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (locked()) return look(e.movementX * 0.0028, e.movementY * 0.0028);
    const hand = hands.get(e.pointerId);
    if (!hand) return;
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
    hand.moved ||= Math.hypot(dx, dy) > 5;
    if (!hand.moved) return;
    if (hand.walk) {
      stick.x = dx / 53;
      stick.z = dy / 53;
    } else {
      const speed = e.pointerType === 'touch' ? 0.0056 : 0.003;
      look((dx - hand.dx) * speed, (dy - hand.dy) * speed);
    }
    hand.dx = dx;
    hand.dy = dy;
  });
  function tap(e, hand) {
    if (e.pointerType === 'touch' && e.timeStamp - hand.time >= 530) return act('hold');
    const hit = act('tap', e.clientX / canvas.clientWidth * 2 - 1, 1 - e.clientY / canvas.clientHeight * 2);
    if (!hit && e.pointerType === 'mouse' && canvas.requestPointerLock) {
      canvas.requestPointerLock()?.catch(() => { canvas.style.cursor = 'grab'; });
    }
  }
  function release(e) {
    const hand = hands.get(e.pointerId);
    hands.delete(e.pointerId);
    if (e.type === 'pointerup' && e.pointerType !== 'mouse') wake();
    if (!hand) return;
    if (hand.walk) stick.x = stick.z = 0;
    if (!hand.moved && e.type === 'pointerup') tap(e, hand);
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  return (dt) => {
    look((down('ArrowRight') - down('ArrowLeft')) * 1.8 * dt, (down('ArrowDown') - down('ArrowUp')) * 1.55 * dt);
    return { x: down('KeyD') - down('KeyA') + stick.x, z: down('KeyS') - down('KeyW') + stick.z };
  };
}
