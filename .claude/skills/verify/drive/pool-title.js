// The title in the sand by real clicks and keys: it stands with no control on the page and the world behind it untouched
// by a press; a key sends the wave, which takes the letters and lets the camera rise to the overview; the next day it is
// written again, and a press on a deck chair goes from it to the seat; the signpost's arms go to their places.
// window.__shot = 'title' | 'wave' stops there for a picture.
(async () => {
  const P = window.__pool, T = P.title, say = (m) => { throw new Error(m) }
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const until = async (f, what, n = 900) => { for (let i = 0; i < n; i++) { if (f()) return; await frame() } say(`never: ${what}`) }
  const canvas = document.querySelector('canvas'), out = {}
  const seen = () => [...document.querySelectorAll('button, input, select, a[href], dialog[open]')].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && +s.opacity > 0.02 && !e.closest('[inert], [hidden]') })
  const at = (p) => { const [x, y] = P.toPx(p), r = canvas.getBoundingClientRect(); if (!(x > r.left && x < r.right && y > r.top && y < r.bottom)) say(`${p} is off the screen at ${x}, ${y}`); return [x, y] }
  const FOOT = 0.974, CHAIR = [-3.2, 1.62, -3.3], ARM = { sanctuary: [2.12, 0.765], afterhours: [3.08, 0.575] }   // by their tips: x, and how high up the post
  await until(() => !document.querySelector('#sketch'), 'the paper it was drawn on opens and is gone')
  if (T.phase !== 'up') say(`it opens on the title, not ${T.phase}`)
  const cam = JSON.stringify([P.cam.az, P.cam.el, P.cam.dist])
  out.controls = seen().map((e) => e.className || e.id); if (out.controls.length) say(`controls over the title: ${out.controls}`)
  if (window.__shot === 'title') return 'title'
  // a finger drawn over the sand does not turn the camera; letting go is a press
  await window.__input([{ key: 'Tab' }]); await frame()
  if (T.phase !== 'up') say('Tab sent the wave')
  await window.__input([{ key: ' ' }]); await until(() => T.phase === 'wave', 'a key sends the wave', 60)
  if (window.__shot === 'wave') { await until(() => T.t > 0.9, 'the wave is up'); return 'wave' }
  await until(() => T.phase === 'gone', 'the wave is over'); await until(() => P.cam.dist > 15 || JSON.stringify([P.cam.az, P.cam.el, P.cam.dist]) !== cam, 'the camera rises')
  out.wave = T.wave().map((v) => +v.toFixed(2)); if (out.wave[3] !== 0) say('letters left in the sand')
  // where the arms point; the page is kept here
  const went = []; navigation.addEventListener('navigate', (e) => { if (e.cancelable) e.preventDefault(); went.push(new URL(e.destination.url).pathname.split('/').pop()) })
  for (let i = 0, last = 0; i < 400; i++) { await frame(); if (Math.abs(P.cam.dist - last) < 1e-4) break; last = P.cam.dist }
  for (const id of ['sanctuary', 'afterhours']) { const n = went.length; await window.__input([{ click: at([ARM[id][0], FOOT + ARM[id][1], 6.4]) }]); await until(() => went.length > n, `the arm to ${id} goes there`, 200); document.querySelector('.bk-go')?.remove() }
  out.went = went; if (!/^sanctuary/.test(went[0]) || !/^afterhours/.test(went[1])) say(`the arms went to ${went}`)
  // another day: the title again, and a chair pressed from it
  P.reset(); await until(() => T.phase === 'up' && !T.leaves(), 'a new day writes it again'); await frame(); await frame()
  await window.__input([{ click: at(CHAIR) }]); await until(() => T.phase !== 'up', 'a press on the chair sends the wave', 60)
  await until(() => P.seating.state.phase === 'seated', 'seated in the chair that was pressed'); out.seat = P.seating.state.seat
  if (out.seat !== 0) say(`seated in ${out.seat}`)
  return JSON.stringify(out)
})()
