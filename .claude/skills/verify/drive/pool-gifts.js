// The visits after the book is full, by the player's own controls (the probe's window.__input: the browser's clicks and
// keys): in the sea chair a bottle and a hat come adrift. The hat is pressed where it is drawn: the boat goes for it, the
// bottle drifts on, and a duck wears the hat. A bottle of a star set adrift from the pool house is there on the next
// visit; pressed, it brings a duck of the stars. On the third the head is turned by a drag, and the bell takes the one
// looked towards, and on the fourth the keyboard's own button does. The same page loaded again (a hidden frame sharing the
// storage) keeps the hat in the book and the answer that is owed. The book is filled by the event the boat's landing
// sends; the hook steps the world's clock. Start from an empty store.
(async () => {
  const h = window.__pool, W = h.world, $ = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const fail = (m) => { throw new Error(m) }
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const run = async (secs, done) => { for (let s = 0; s < secs && !done(); s++) { h.step(120); if (s % 5 === 4) await frame() } await frame(); return done() }
  const input = async (...steps) => { await window.__input(steps); await frame() }
  const at = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
  const until = async (ms, done) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await wait(50); return done() }
  const one = (kind) => W.collectibles.adrift.find((c) => c.kind === kind), state = (id) => W.collectibles.list.find((c) => c.id === id).state
  const drawnAt = (c) => { const r = $('canvas').getBoundingClientRect(), [x, y] = h.toPx([c.at[0], 0.9, c.at[1]]); return [r.left + x, r.top + y] }
  const out = [], said = $('.prop-keys [role="status"]'), buttons = () => [...document.querySelectorAll('.prop-keys button')].filter((b) => !b.hidden && b.textContent.startsWith('Send the boat'))
  await wait(500)
  if (h.book.pages.some((p) => p.found)) fail('run this from an empty store')
  const all = W.collectibles.list.map((c) => c.id)
  W.collectibles.setCollected(all); W.events.push({ type: 'collected', ids: all }); await frame()
  if (!h.book.complete) fail('the book is not full')

  const sit = async () => {
    h.sit(1)
    if (!await until(6000, () => $('.seat-ui dialog')?.open)) fail('the seated panel did not open')
    if (!(await run(60, () => W.collectibles.adrift.length > 1))) fail(`two did not come adrift: ${W.collectibles.adrift.map((c) => c.id)}`)
    const two = W.collectibles.adrift
    if (two.map((c) => c.kind).sort().join() !== 'hat,reply') fail(`adrift: ${two.map((c) => c.id)}`)
    for (const c of two) { const [x, y] = drawnAt(c); if (x < 0 || x > innerWidth || y < 0 || y > innerHeight || h.pick(x, y) !== 'gift') fail(`${c.id} cannot be pressed where it is drawn (${x.toFixed()}, ${y.toFixed()}: ${h.pick(x, y)})`) }
    if (buttons().length !== 2 || !said.textContent.includes(',')) fail(`the keyboard has ${buttons().length} buttons, the reader heard "${said.textContent}"`)
    return two
  }
  const landed = async (id, two) => {
    const other = two.find((c) => c.id !== id).id
    if (W.boat.state === 'moored' || W.boat.target !== id) fail(`the boat went for ${W.boat.target}, not ${id}`)
    if (state(other) !== 'drifting') fail(`${other} did not drift on: ${state(other)}`)
    if (!(await run(400, () => W.boat.state === 'moored'))) fail(`the boat did not come home: ${W.boat.state}`)
    if (state(id) !== 'collected') fail(`${id} is ${state(id)}`)
  }
  /** The gaze goes to the duck a gift came to, and back to the sea. */
  const watched = async (d) => {
    const seen = () => { const q = h.toPx(d.body.p); return !!q && q[0] > 0 && q[0] < innerWidth && q[1] > 0 && q[1] < innerHeight }
    if (!await until(4000, seen)) fail(`${d.name} was never looked at`)
    await toSea()
  }
  const toSea = async () => { if (!await until(20000, () => Math.cos(h.cam.az - sea) > 0.999)) fail(`the gaze did not come back to the sea: ${h.cam.az}, not ${sea}`) }
  const goHome = async () => {
    const visits = h.state().visits
    await __lean(); await input({ click: at($('.seat-ui .seat-home')) })
    if (!await until(9000, () => h.state().visits === visits + 1 && !h.state().home)) fail('Go home did not bring the next visit')
    if (W.collectibles.adrift.length) fail('the new visit starts with something adrift')
  }
  const reload = async (look) => {
    for (let s = 0; s < 8; s++) { h.step(60); await frame() }   // past the book's save
    const el = Object.assign(document.createElement('iframe'), { src: location.href, style: 'position:fixed;left:0;top:0;width:480px;height:320px;opacity:0;pointer-events:none' })
    document.body.append(el)
    try { if (!await until(20000, () => el.contentWindow?.__pool)) fail('the page did not load a second time'); return look(el.contentWindow.__pool) } finally { el.remove() }
  }

  let two = await sit(); const sea = h.cam.az
  const hats = (book = h.book) => book.hats.filter((q) => q.worn).map((q) => q.index)
  const hat = one('hat'), title = said.textContent.slice(0, -1).split(', ').find((t) => !/bottle/.test(t)), index = h.book.hats.find((q) => title.startsWith(q.label)).index, crowned = () => W.ducks.find((d) => d.hat === index)
  if (crowned()) fail(`${title} is worn already`)
  await input({ click: drawnAt(hat) }); await landed(hat.id, two)
  await until(4000, crowned)   // as the gaze gets there
  if (!await run(30, crowned)) fail(`nobody wears ${hat.id}`)   // or later, when a duck that can wear it is in the water
  const wearer = crowned()
  if (!hats().includes(index)) fail(`the book has not seen ${hat.id}: ${hats()}`)
  await watched(wearer); out.push({ hat: hat.id, on: wearer.name })

  W.house.restore({ shelf: [['shell', 'star']], owed: 0 }); W.house.launch(0); await frame()
  const kept = await reload((n) => { n.world.collectibles.arm(); return { hats: hats(n.book), next: n.world.collectibles.list.map((c) => c.id).filter((id) => id.startsWith('reply')) } })
  if (!kept.hats.includes(index) || kept.next.join() !== 'reply-star') fail(`the reload lost something: ${JSON.stringify(kept)}`)
  out.push({ reload: kept })

  await goHome(); two = await sit()
  const bottle = one('reply'), ducks = W.ducks.map((d) => d.id)
  if (bottle.id !== 'reply-star') fail(`a star was set adrift, ${bottle.id} came`)
  await input({ click: drawnAt(bottle) }); await landed(bottle.id, two)
  const came = W.ducks.find((d) => !ducks.includes(d.id) && /^(Mini Astronaut|Starlight Aurora)$/.test(h.book.designs[d.colour].label)), design = h.book.designs[came?.colour]
  if (!design?.seen || W.house.saved().owed) fail(`the star brought ${W.ducks.filter((d) => !ducks.includes(d.id)).map((d) => h.book.designs[d.colour].label)}, owed ${W.house.saved().owed}`)
  await watched(came); out.push({ bottle: bottle.id, brought: design.label })

  await goHome(); two = await sit()
  const mid = innerWidth / 2, off = (c) => Math.abs(drawnAt(c)[0] - mid), [near, far] = [...two].sort((a, b) => off(a) - off(b)), pull = mid - drawnAt(far)[0]
  await input({ drag: [mid - pull / 4, 70, mid + pull / 4, 70], button: 'right' }); await wait(600)   // the sky, taken by the hand: the head turns towards the one that lay farther off
  if (!(off(far) < off(near))) fail(`the head did not turn to ${far.id}: ${off(far)} and ${off(near)} px off`)
  const bell = $('.seat-ui .seat-send')
  for (let i = 0; i < 20 && document.activeElement !== bell; i++) await input({ key: 'Tab' })   // (the cooler may be half out of the turned view, for a press)
  if (document.activeElement !== bell) fail('Tab does not get to the bell')
  await input({ key: 'Enter' }); await landed(far.id, two)
  await toSea(); out.push({ bell: far.id })

  await goHome(); two = await sit()
  const key = buttons()[1], wanted = two.find((c) => c.id === W.collectibles.adrift[1].id)
  key.focus(); await input({ key: 'Enter' }); await landed(wanted.id, two)
  out.push({ key: key.textContent, took: wanted.id, shelf: W.house.saved().shelf })
  return JSON.stringify(out)
})()
