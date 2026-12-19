// Run against --path afterhours.html. A second press while looking around must not request pointer capture.
(async () => {
  const state = () => window.__pool.state()
  const input = window.__input
  const canvas = document.querySelector('canvas')
  const before = state()
  await input([{ click: [400, 300] }])
  for (let i = 0; i < 12 && !document.pointerLockElement; i++) await new Promise(requestAnimationFrame)
  if (document.pointerLockElement !== canvas) throw Error('click did not lock the view')
  await input([{ drag: [400, 300, 500, 375] }, { down: 'a' }])
  for (let i = 0; i < 60 && state().x > before.x - 0.3; i++) await new Promise(requestAnimationFrame)
  await input([{ up: 'a' }])
  const after = state()
  if (after.x >= before.x - 0.3 || after.yaw >= before.yaw || after.pitch >= before.pitch) throw Error('walk or look failed')
  document.exitPointerLock()
  await input([{ key: 'r' }])
  const reset = state()
  if (reset.x !== before.x || reset.z !== before.z || reset.yaw !== before.yaw || reset.pitch !== before.pitch) throw Error('reset failed')
  return { before, after, reset }
})()
