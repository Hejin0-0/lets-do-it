// The book, by the player's own input (the probe's window.__input: the browser's own taps, clicks and keys). Seated, a
// tap on Open the book opens one page per item of the fixed list: from an empty store the first bottle's page is empty.
// Shift+Tab walks back from Close the book over the finds, Next, Previous, Summon and the tabs; Next walks to the last page and Previous back; Enter, Space and clicks at either end change nothing; nothing
// is written to the page while nothing changes. W and R pressed in the book, move nothing. A click beside
// the book closes it. Escape closes only the book and gives focus back to Open the book; Enter and a click
// open and close it too. Every page before its find is headed by its kind only ("A ship in a bottle", "An island"), never
// its name. The boat sent for the visit's item comes home while the book is open on its page, and the page fills there:
// its name, "Found on <today>." and its description.
// Standing up with the book open closes it and leaves focus on nothing hidden; sitting again, the book opens on that page.
// A page another tab finds (a storage event) fills in this open book and is never floated in this sea.
// The hook seats the player and steps the world's clock. Start from an empty store. window.__shot = 'empty' stops with
// the empty book open, for its screenshot; otherwise it ends with the filled book open.
(async () => {
  const h = window.__pool, W = h.world, $ = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const fail = (m) => { throw new Error(m) }
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const run = async (secs, done) => { for (let s = 0; s < secs && !done(); s++) { h.step(120); if (s % 5 === 4) await frame() } await frame(); return done() }
  const input = async (...steps) => { await window.__input(steps); await frame() }
  const at = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
  const named = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text)
  const dlg = () => [...document.querySelectorAll('dialog')].find((d) => d.querySelector('h1, h2, h3')?.textContent.trim() === 'Book')
  const page = () => dlg().querySelector('[data-state]'), status = () => dlg().querySelector('.book-position').closest('[role="status"], [aria-live]').textContent.trim()
  const focus = () => document.activeElement?.textContent.trim() || document.activeElement?.tagName
  let id = null, k = 0; const item = () => W.collectibles.list.find((c) => c.id === id)   // the visit's item, once it comes
  const aria = (el) => el.getAttribute('aria-disabled'), N = h.book.pages.length
  const KIND = { bottle: 'A ship in a bottle', diorama: 'An island' }, heading = () => page().querySelector('h3')?.textContent.trim() ?? ''
  const NAMES = ['Sailboat in a bottle', 'Steamboat in a bottle', 'Pirate ship in a bottle', 'Volcano island', 'Jungle island', 'Snowy island']
  const today = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())
  const empties = []   // each page's heading and text, walked before any find
  const emptyPage = (i) => { empties.push(heading()); if (page().dataset.state !== 'empty' || heading() !== KIND[h.book.pages[i].kind] || NAMES.some((n) => page().textContent.includes(n))) fail(`page ${i + 1} before its find is not headed by its kind alone: ${page().dataset.state}, "${page().textContent}"`) }
  const out = []
  await wait(500)
  if (h.book.pages.some((p) => p.found)) fail('the book already holds a page: run this from an empty store')
  h.sit(1); await __lean()   // the sea chair, in to the lid
  const opener = $('.seat-ui .seat-book'), panel = $('.seat-ui dialog')
  if (!opener || opener.textContent.trim() !== 'Open the book') fail('the seated menu has no Open the book')

  await input({ tap: at(opener) })
  const d = dlg()
  if (!d?.open || !d.matches(':modal')) fail('a tap on Open the book did not open the book as a modal dialog')
  const prev = named(d, 'Previous'), next = named(d, 'Next'), close = named(d, 'Close the book')
  if (document.activeElement !== close) fail(`focus is not on Close the book: "${focus()}"`)
  const walked = []; for (let i = 0; i < N + 9 && document.activeElement !== d.querySelector('.bk-tabs button'); i++) { await input({ key: 'Tab', shift: true }); walked.push(document.activeElement) }
  const cells = [...d.querySelectorAll('.bk-r .bk-hit')], want = [...cells.reverse(), next, prev, d.querySelector('.book-summon'), ...[...d.querySelectorAll('.bk-tabs button')].reverse()]
  if (walked.length !== want.length || walked.some((el, i) => el !== want[i])) fail(`Shift+Tab from Close the book did not walk the finds, Next, Previous, Summon and the tabs: ${walked.map((e) => e.getAttribute('aria-label') || e.textContent || e.tagName).join(' < ')}`)
  if (!new RegExp(`Page 1 of ${N}`).test(status())) fail(`not the first page: "${status()}"`)
  const LIVE = '[aria-live]:not([aria-live="off"]), [role="status"]:not([aria-live="off"])'
  const region = (el) => el?.closest(LIVE), live = [...d.querySelectorAll(LIVE)]
  const apart = [region(d.querySelector('.book-position')), region(d.querySelector('.book-summon-hint')), region(page())]
  const strays = ['.book-complete', '.book-keep'].filter((c) => region(d.querySelector(c)) !== apart[0])
  if (apart.some((r) => !r) || new Set(apart).size < 3 || strays.length || live.some((a) => live.some((b) => a !== b && a.contains(b))) || apart[2].getAttribute('aria-atomic') !== 'true')
    fail(`the position, the summon hint and the page are not each read out on their own${strays.length ? ` (${strays.join(', ')} not with the position)` : ''}: ${apart.map((r) => r?.outerHTML.slice(0, 80)).join(' | ')}`)
  emptyPage(0)
  if (aria(prev) !== 'true' || aria(next) !== String(N < 2)) fail(`the ends are wrong on the first page of ${N}: Previous ${aria(prev)}, Next ${aria(next)}`)
  prev.focus(); await input({ key: 'Enter' }, { click: at(prev) })   // Previous at the first page
  if (h.bookView.index !== 0 || !d.open) fail(`a press at the first page moved or closed the book: ${h.bookView.index}, open ${d.open}`)
  for (let i = 0; i < N - 1; i++) { await input({ click: at(next) }); emptyPage(i + 1) }
  if (new Set(empties).size !== 2) fail(`the empty pages are not headed by the two kinds: ${JSON.stringify(empties)}`)
  if (h.bookView.index !== N - 1 || !new RegExp(`Page ${N} of ${N}`).test(status()) || aria(next) !== 'true' || aria(prev) !== String(N < 2)) fail(`Next did not walk to the last page: ${h.bookView.index}, "${status()}", Next ${aria(next)}, Previous ${aria(prev)}`)
  next.focus(); await input({ key: 'Enter' }, { key: ' ' }, { click: at(next) })
  if (h.bookView.index !== N - 1 || !d.open) fail(`a press at the last page moved or closed the book: ${h.bookView.index}, open ${d.open}`)
  for (let i = 0; i < N - 1; i++) await input({ click: at(prev) })
  if (h.bookView.index !== 0 || !new RegExp(`Page 1 of ${N}`).test(status())) fail(`Previous did not walk back to the first page: ${h.bookView.index}, "${status()}"`)
  let writes = 0; const watch = new MutationObserver((r) => { writes += r.length })
  watch.observe(d, { subtree: true, childList: true, attributes: true, characterData: true })
  for (let i = 0; i < 10; i++) await frame()
  watch.disconnect()
  if (writes) fail(`the open book was written ${writes} times while nothing changed`)
  out.push({ by: 'tap', status: status(), state: page().dataset.state, text: page().textContent.trim() })

  const eye = h.cam.target.slice(), still = () => h.seating.state.phase === 'seated' && d.open && Math.hypot(...h.cam.target.map((v, i) => v - eye[i])) < 1e-6
  await input({ down: 'w' }); await wait(400); await input({ up: 'w' }, { key: 'r' })
  if (!still()) fail(`W or R pressed in the book reached the world: ${h.seating.state.phase}, open ${d.open}`)
  await input({ click: [6, 6] }); const after = focus()   // beside the book: it closes, as Escape does
  if (d.open || document.activeElement !== opener) fail(`a click beside the book did not close it and give focus back: open ${d.open}, focus "${after}"`)
  await input({ click: at(opener) })
  close.focus(); await input({ key: 'Tab' }); const past = document.activeElement === document.body ? 'BODY' : focus()   // past the last control, focus leaves the book
  await input({ down: 'w' }); await wait(400); await input({ up: 'w' }, { key: 'r' })
  if (!still()) fail(`with focus Tabbed out of the book (${past}), W or R reached the world: ${h.seating.state.phase}, open ${d.open}`)
  out.push({ by: 'keys in the book', besideFocus: after, tabbedOut: past, phase: h.seating.state.phase })
  if (window.__shot === 'empty') return JSON.stringify(out)

  await input({ key: 'Escape' })
  if (d.open || document.activeElement !== opener || h.seating.state.phase !== 'seated') fail(`Escape did not just close the book: open ${d.open}, focus "${focus()}", ${h.seating.state.phase}`)
  await input({ key: 'Enter' }); const openedByEnter = d.open && document.activeElement === close
  await input({ key: 'Enter' }); const closedByEnter = !d.open && document.activeElement === opener
  await input({ click: at(opener) }); const openedByClick = d.open
  await input({ click: at(close) }); const closedByClick = !d.open && document.activeElement === opener
  if (!openedByEnter || !closedByEnter || !openedByClick || !closedByClick) fail(`Enter or a click did not open and close the book: ${openedByEnter} ${closedByEnter} ${openedByClick} ${closedByClick}`)
  out.push({ by: 'Escape, Enter, click', focus: focus(), phase: h.seating.state.phase })
  // a key pressed in the book and still held as it closes, focus then gone from the menu: it stays the book's until let go
  await input({ click: at(opener) }); close.focus(); await input({ down: 'w' })
  await input({ click: at(close) }); document.activeElement.blur()
  const held = h.cam.target.slice()
  await input({ down: 'w', repeat: true }, { down: 'w', repeat: true }, { down: 'w', repeat: true }, { up: 'w' }); await wait(400)
  if (h.seating.state.phase !== 'seated' || Math.hypot(...h.cam.target.map((v, i) => v - held[i])) > 1e-6) fail(`a key pressed in the book and let go after it closed was held down in the world: ${h.seating.state.phase}`)
  out.push({ by: 'held across closing', phase: h.seating.state.phase })

  if (!(await run(60, () => W.collectibles.adrift.length > 0))) fail('nothing came adrift within 60 s of sitting down')
  id = W.collectibles.adrift[0].id; k = h.book.pages.findIndex((p) => p.id === id)
  await input({ click: at($('.seat-ui .seat-send')) })
  if (W.boat.state === 'moored') fail('Send the boat did not send it')
  opener.focus(); await input({ key: ' ' })
  for (let i = 0; i < k; i++) await input({ click: at(next) })   // to the visit's item's page
  if (!d.open || h.bookView.index !== k || page().dataset.state !== 'empty') fail(`Space on Open the book did not open it with ${id}'s page empty while the boat was out`)
  if (!(await run(600, () => W.boat.state === 'moored' && item().state === 'collected'))) fail(`the boat did not bring ${id} home: ${W.boat.state}, ${item().state}`)
  await frame()
  const said = page().querySelector('.book-description')?.textContent.trim()
  if (page().dataset.state !== 'filled' || h.bookView.index !== k || heading() !== NAMES[k] || !page().textContent.includes(`Found on ${today}.`) || !said) fail(`the open book did not fill its page with the name, today's date and a description: ${h.bookView.index}, ${page().dataset.state}, "${page().textContent}"`)
  out.push({ by: 'boat home, book open', status: status(), empties, heading: heading(), text: page().textContent.trim() })

  h.seating.stand('hook'); await frame(); await frame()
  if (d.open || d.contains(document.activeElement) || panel.contains(document.activeElement)) fail(`standing up left the book open or focus hidden: open ${d.open}, focus "${focus()}"`)
  out.push({ by: 'stood up', focus: focus() })
  h.sit(1); await __lean()
  await input({ click: at(opener) })   // the book opens on the newest find, with no Next
  if (!d.open || h.bookView.index !== k || page().dataset.state !== 'filled' || !new RegExp(`Page ${k + 1} of ${N}`).test(status())) fail(`sitting again, the book did not open on the page just found: ${h.bookView.index}, ${page().dataset.state}, "${status()}"`)
  out.push({ by: 'sat again', status: status(), state: page().dataset.state, text: page().textContent.trim() })

  // another tab finds a page while this one has the book open: its write arrives as a storage event (made here by hand;
  // the page reads only the store), and that page fills in this book and never drifts into this sea
  const KEY = 'rubber-duck-pool.book.v2', j = (k + 1) % N, other = h.book.pages[j].id, stored = JSON.parse(localStorage.getItem(KEY))
  stored.pages[other] = { ...stored.pages[id] }; localStorage.setItem(KEY, JSON.stringify(stored))
  window.dispatchEvent(new StorageEvent('storage', { key: KEY })); await frame()
  for (let i = 0; i < N && h.bookView.index !== j; i++) await input({ click: at(h.bookView.index < j ? next : prev) })
  const there = W.collectibles.list.find((c) => c.id === other)
  if (h.bookView.index !== j || page().dataset.state !== 'filled' || heading() !== NAMES[j] || there.state !== 'collected') fail(`another tab's find did not reach this tab: page ${h.bookView.index} ${page().dataset.state} "${heading()}", sea ${there.state}`)
  out.push({ by: 'another tab', status: status(), state: page().dataset.state, heading: heading(), sea: there.state })
  return JSON.stringify(out)
})()
