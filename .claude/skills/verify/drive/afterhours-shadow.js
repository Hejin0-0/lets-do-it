;(async () => {
  const state = () => window.__pool.state()
  const step = () => new Promise(requestAnimationFrame)
  const input = window.__input
  const key = async (key) => {
    await input([{ key }])
    await step()
  }
  const frames = async (n) => {
    for (let i = 0; i < n; i++) await step()
  }
  const look = async (yaw, pitch = 0) => {
    const delta = yaw - state().yaw
    const dx = -Math.atan2(Math.sin(delta), Math.cos(delta)) / 0.003
    const dy = (state().pitch - pitch) / 0.003
    if (Math.hypot(dx, dy) > 6) {
      await input([{ drag: [innerWidth / 2, innerHeight / 2, innerWidth / 2 + dx, innerHeight / 2 + dy] }])
      await frames(2)
    }
  }
  const aim = (x, y, z) =>
    look(Math.atan2(state().x - x, state().z - z), Math.atan2(y - state().eye, Math.hypot(x - state().x, z - state().z)))
  const go = async (x, z) => {
    const p = state(),
      distance = Math.hypot(p.x - x, p.z - z)
    if (distance < 0.2) return
    await aim(x, p.eye, z)
    await input([{ down: 'w' }])
    let prev = state(),
      slow = 0
    for (let n = 0; n < 3000; n++) {
      const q = state()
      if (Math.hypot(q.x - x, q.z - z) < 0.19) break
      if (Math.hypot(q.x - prev.x, q.z - prev.z) < 0.00001) slow += 1
      else slow = 0
      if (slow > 7) break
      prev = q
      await step()
    }
    await input([{ up: 'w' }])
    const q = state()
    if (Math.hypot(q.x - x, q.z - z) > 0.36) throw Error('Missed ' + [x, z] + ' at ' + JSON.stringify(q))
  }
  await go(8.26, -6.54)
  const { x, y, z } = window.__pool.position('deck-ball')
  const gl = document.querySelector('canvas').getContext('webgl2')
  const program = gl.getParameter(gl.CURRENT_PROGRAM)
  const [sx, sy, sz] = gl.getUniform(program, gl.getUniformLocation(program, 'sun'))
  async function intensity() {
    await aim(x - sx * y / sy, 0, z - sz * y / sy)
    await frames(6)
    const half = 16,
      pixels = new Uint8Array(half * half * 4 * 4)
    gl.readPixels(
      gl.drawingBufferWidth / 2 - half,
      gl.drawingBufferHeight / 2 - half,
      half * 2,
      half * 2,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    )
    let sum = 0
    for (let i = 1; i < pixels.length; i += 4) sum += pixels[i]
    return sum / (pixels.length / 4)
  }
  const shaded = await intensity()
  await aim(x, y, z)
  if (state().target !== 'deck-ball') throw Error('Cannot reach deck ball')
  await key('e')
  await frames(6)
  if (state().holding !== 'deck-ball') throw Error('Did not pick up the ball')
  await look(0.29, 0)
  await key('q')
  if (state().holding) throw Error('Did not release the ball')
  for (let i = 0; i < 180 && window.__pool.position('deck-ball').z > z - 1.5; i++) await step()
  const lit = await intensity()
  if (window.__pool.position('deck-ball').z > z - 1.5) throw Error('Throw did not move the ball')
  if (lit - shaded < 32) throw Error('Shadow remained on deck after throw. Mean green channel ' + shaded + ' -> ' + lit)
  return { shaded, lit }
})()
