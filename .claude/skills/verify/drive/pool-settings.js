// The settings in the logbook, by real clicks and keys, each judged by what it changes at once: Sound (Home, End and a
// press on its line) by the page's sound, Movement Gentle by a chair that is reached by a cut and not a ride, Words Large
// by the page's words, Picture Fast by the finishing pass. The same page loaded again (a hidden frame sharing the
// storage) starts with all four; set back, they are as they were. Start from an empty store.
// window.__shot = 'gentle' stops with the four set, the book open.
(async () => {
  const P = window.__pool, $ = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms)), fail = (m) => { throw new Error(m) }
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const until = async (ms, done) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await frame(); return done() }
  const at = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
  const input = async (...steps) => { await window.__input(steps); await frame() }
  const find = (label) => [...document.querySelectorAll('.book-ui dialog button, .book-ui dialog input')].find((b) => b.getAttribute('aria-label') === label && b.getBoundingClientRect().width > 0), named = (label) => find(label) ?? fail(`no control named "${label}"`)
  const kept = () => JSON.parse(localStorage.getItem('rubber-duck-pool.settings.v1') ?? '{}')
  // how many frames the camera is on its way to a seat
  const ride = async (i) => { P.sit(i); let n = 0; while (P.seating.state.phase !== 'seated' && n < 400) { n++; await new Promise((r) => requestAnimationFrame(r)) } return n }
  const settings = async () => {
    await __lean(); await input({ click: at($('.seat-ui .seat-book')) })
    if (!await until(4000, () => $('.book-ui dialog')?.open)) fail('the book did not open')
    await wait(200); await until(3000, () => $('.book-ui dialog').getAnimations({ subtree: true }).every((a) => a.playState !== 'running')); await wait(700)   // it has come to rest
    // a tab is pressed low on what is seen of it, by the book's edge
    for (const b of document.querySelectorAll('.bk-tabs button')) { const r = b.getBoundingClientRect(), y = Math.min(r.bottom, document.querySelector('.bk-l').getBoundingClientRect().top - 20); if (document.elementFromPoint(r.x + r.width / 2, y)?.closest('button') !== b) fail(`the ${b.textContent.trim()} tab is covered at ${Math.round(y)}`) }
    await input({ click: at([...document.querySelectorAll('.bk-tabs button')].find((b) => b.textContent.trim() === 'Settings')) })
    if (!await until(4000, () => find('Sound'))) fail(`the Settings tab did not open: ${[...document.querySelectorAll('.book-ui dialog button, .book-ui dialog input')].map((b) => b.getAttribute('aria-label') ?? b.textContent)}`)
    await wait(300)
  }
  const out = { before: { ride: await ride(0), quality: P.state().quality, words: $('.pool').dataset.words } }
  if (out.before.ride < 20) fail(`the chair was reached without a ride before Gentle was chosen: ${out.before.ride} frames`)
  await settings()

  const sound = named('Sound')
  sound.focus(); await input({ key: 'Home' }); const off = P.state().sound
  await input({ key: 'End' }); const on = P.state().sound, most = kept().sound
  const r = sound.getBoundingClientRect(); await input({ click: [r.x + r.width * 0.32, r.y + r.height / 2] }); const some = kept().sound
  if (off !== false || on !== true || most !== 10 || !(some >= 2 && some <= 4)) fail(`Sound: ${JSON.stringify({ off, on, most, some })}`)

  for (const n of ['Movement: Gentle', 'Text size: Large', 'Quality: Fast']) await input({ click: at(named(n)) })
  if (P.state().quality !== 'low') fail(`Picture Fast left the picture at ${P.state().quality}`)
  if ($('.pool').dataset.words !== 'Large') fail('Words Large did not reach the page')
  if (window.__shot === 'gentle') return await wait(500)
  await input({ key: 'Escape' }); await until(3000, () => !$('.book-ui dialog').open)
  P.resetView(); await wait(300)
  out.after = { ride: await ride(1), sound: some }
  if (out.after.ride > 8) fail(`Gentle still rides to the chair: ${out.after.ride} frames`)

  // another visit of the page starts with them
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:640px;height:400px;opacity:0;pointer-events:none'; f.src = location.href; document.body.append(f)
  if (!await until(20000, () => f.contentWindow.__pool?.state)) fail('the page did not load again')
  await wait(500); out.again = { quality: f.contentWindow.__pool.state().quality, words: f.contentDocument.querySelector('.pool').dataset.words }; f.remove()
  if (out.again.quality !== 'low' || out.again.words !== 'Large') fail(`loaded again: ${JSON.stringify(out.again)}`)

  await settings()
  for (const n of ['Movement: Full', 'Text size: Small', 'Quality: Fine']) await input({ click: at(named(n)) })
  if (P.state().quality !== out.before.quality || $('.pool').dataset.words !== 'Small' || kept().move !== 'Full') fail(`set back: ${JSON.stringify({ quality: P.state().quality, words: $('.pool').dataset.words, kept: kept() })}`)
  await wait(400)
  return out
})()
