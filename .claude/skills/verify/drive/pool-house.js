// The pool house played through by the browser's own clicks and drags, or (with --mobile) taps and swipes: in at its door
// with a duck; a sticker and the timer give a tan with the sticker's mark; the bubble valve by presses, the slide's by
// turning it, the lever; the foot pump kept in the green; three things blended and drunk, one put in a bottle, the duck in
// the jug thrown out dizzy; the bottle set adrift; the duck out into the pool; and out again. State is only read.
(async () => {
  const P = window.__pool, W = P.world, H = W.house, touch = matchMedia('(hover: none)').matches, out = { touch }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const until = async (what, ok, ms = 12000) => { for (const t = performance.now(); performance.now() - t < ms; await wait(30)) if (ok()) return; throw new Error(`${what}: not within ${ms / 1000} s; ${JSON.stringify({ phase: P.house.phase, station: H.station, things: P.house.things(), spot: H.guest?.spot, tan: H.tan, pump: H.pump, valves: H.valves, blend: H.blend })}`) }
  const box = (id) => { const e = document.querySelector(`.house-ui .house-${id}:not([hidden])`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } }
  const hit = (x, y) => window.__input([touch ? { tap: [x, y] } : { click: [x, y] }]), pull = (...a) => window.__input([touch ? { swipe: a } : { drag: a }])
  const press = async (id) => { await until(`the control ${id}`, () => P.house.phase === 'in' && box(id)); const b = box(id); await hit(b.x, b.y) }
  const inside = () => until('back in the room', () => P.house.phase === 'in', 15000)
  const to = async (id) => { await inside(); if (H.station !== 'room') { await press('back'); await until('the room', () => H.station === 'room') } await press(`to-${id}`); await until(id, () => H.station === id); await until(`the duck at ${id}`, () => id === 'shelf' || (H.guest?.spot && H.guest.spot !== 'room' && H.guest.spot !== 'door')) }
  W.arrivals = false; P.title?.skip?.(); P.clock(false); P.hour(15); P.resetView()
  await wait(1500)

  // in at the door
  if (touch) { await until('its word at the edge', () => document.querySelector('.house-go.there'), 25000); const r = document.querySelector('.house-go.there').getBoundingClientRect(); await hit(r.x + r.width / 2, r.y + r.height / 2) }
  else { const c = P.toPx([6.55, 1.75, -1.35]); await hit(...c) }
  await until('inside', () => P.house.phase === 'in' && H.guest?.spot === 'room', 14000)

  // the sunbed: a sticker, and the timer's hand to about five seconds
  await to('tan'); await press('sun'); await until('the sticker on', () => H.tan.wear === 'sun')
  await until('the timer', () => box('dial')); const d = box('dial'), a = Math.PI / 2 + (0.75 - 1.5 * 0.52) * Math.PI, R = Math.min(d.w, d.h) * 0.36
  await pull(d.x + R * Math.cos(a - 1), d.y - R * Math.sin(a - 1), d.x + R * Math.cos(a), d.y - R * Math.sin(a))
  await until('the lamps', () => H.tan.on); out.timer = +H.tan.left.toFixed(1)
  await until('a tan', () => H.guest.made, 14000); out.tan = H.guest.made; out.mark = H.guest.d.look?.wear
  if (out.tan !== 'bronze' || out.mark !== 'sun') throw new Error(`tanned ${JSON.stringify(out)}`)

  // the valves: a spin at a press, a turn by the hand, a pull
  await to('valves'); for (let i = 0; i < 9 && !H.soap; i++) { await press('red'); await wait(120) }
  await until('bubbles', () => H.soap > 0, 2000); out.soap = +H.soap.toFixed(0)
  await inside(); await until('the pressure let out', () => H.valves.vent <= 0 && H.valves.psi < 0.3, 15000)
  for (let i = 0; i < 9 && !H.boost; i++) { await until('the slide valve', () => P.house.phase === 'in' && box('mint')); const m = box('mint'), r = Math.min(m.w, m.h) * 0.38, s = i % 2 ? -1 : 1, was = H.valves.mint; await pull(m.x - r, m.y - s * 2, m.x + r, m.y - s * 2 - s * r * 0.4); out.turned = +(Math.abs(H.valves.mint - was)).toFixed(2); if (!(out.turned > 0.5)) throw new Error(`a drag round the slide valve turned it ${out.turned}`) }
  await until('the slide', () => H.boost > 0, 2000); out.boost = +H.boost.toFixed(0)
  await inside(); await until('the pressure let out', () => H.valves.vent <= 0 && H.valves.psi < 0.3, 15000)
  for (let i = 0; i < 14 && !H.whirl; i++) { await press('lever'); await wait(120) }
  await until('the whirlpool', () => H.whirl > 0, 2000); out.whirl = +H.whirl.toFixed(0)

  // the pump: trodden on until the needle stands in the green, and kept there
  await to('pump'); await until('the duck flat on the nozzle', () => H.pump.on); out.steps = 0
  for (const t = performance.now(); H.guest.made !== 'bouncy' && performance.now() - t < 15000; await wait(40)) if (H.pump.on && H.pump.air < 0.66 && box('pedal')) { await press('pedal'); out.steps++ }
  if (H.guest.made !== 'bouncy') throw new Error(`pumped, but ${JSON.stringify(H.pump)}`)

  // the blender: a potion for the duck, a bottle for the shelf, and a duck that will not be blended
  await to('blend'); for (const [i, k] of ['shell', 'gem', 'fruit'].entries()) { await press(k); await until(`${k} in the jug`, () => H.blend.items.length === i + 1) }
  await until('all fallen in', () => H.blend.items.every((q) => q.t >= 1)); await press('blend'); await until('the potion', () => H.blend.potion, 6000)
  await press('give'); await until('it glows', () => H.guest.d.glow > 0); out.glow = +H.guest.d.glow.toFixed(0)
  const shelf = H.shelf.length; await until('the jug empty', () => H.blend.level < 0.02 && H.guest.spot === 'blend'); await press('star'); await until('the starfish fallen in', () => H.blend.items[0]?.t >= 1)
  await press('bottle'); await until('a bottle on the shelf', () => H.shelf.length === shelf + 1); out.bottles = H.shelf.length
  await press('dip'); await until('in the jug', () => H.guest.spot === 'jug'); await press('blend'); await until('out again and dizzy', () => H.guest.spot === 'blend' && H.guest.dizzy > 0, 4000); out.dizzy = true

  // the bottle set adrift, the duck into the pool, and out at the door
  await to('shelf'); await press('bottle0'); await until('adrift', () => H.sea && H.reply > 0); out.adrift = H.sea.items
  await press('back'); await until('the room', () => H.station === 'room'); const duck = H.guest.d
  await press('duck'); await until('through the air', () => duck.state === 'fly', 4000); await until('in the pool', () => duck.state === 'float', 12000); out.pool = duck.body.p.map((v) => +v.toFixed(1)); out.bounces = duck.bounce > 0
  await inside(); await press('back'); if (P.house.phase === 'in') { await wait(200); if (P.house.phase === 'in') await press('back') }
  await until('outside', () => P.house.phase === 'out' && !document.querySelector('.house-ui dialog').open, 9000)
  return JSON.stringify(out)
})()
