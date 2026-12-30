// The seat's controls are the things on the cooler's lid. window.__lean() leans in to them as a player does, by a press on
// the cooler (its side: a press on the book or the bell does what they do), and resolves once the camera is there; window.__lean(false) leans back out with Escape. Prepended to the
// drives that use them (pool-drives.sh).
// Real input waits here for the paper the pool is drawn on while it loads (sketch.js) to open, and for the logbook to come to rest: a press on it as it is still being brought up would miss.
{
  const raw = window.__input, moving = () => document.querySelector('.book-ui dialog')?.getAnimations().some((a) => a.playState === 'running')
  window.__input = async (steps) => { for (let i = 0; i < 900 && document.querySelector('#sketch'); i++) await new Promise((r) => requestAnimationFrame(r)); await raw(steps); for (let i = 0; i < 90 && moving(); i++) await new Promise((r) => requestAnimationFrame(r)) }
}
window.__lean = async (on = true) => {
  const P = window.__pool, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  for (let i = 0; i < 300 && P.seating.state.phase !== 'seated'; i++) await frame()
  await frame()
  if (P.lean.on !== on) {
    const box = (c) => document.querySelector(`.seat-ui .${c}`).getBoundingClientRect(), r = box('seat-look'), things = ['seat-book', 'seat-send'].map(box)
    const free = [0.88, 0.7, 0.5].flatMap((y) => [0.5, 0.08, 0.92, 0.25, 0.75].map((x) => [r.x + r.width * x, r.y + r.height * y])).find(([x, y]) => things.every((t) => x < t.x - 8 || x > t.right + 8 || y < t.y - 8 || y > t.bottom + 8))
    await window.__input([on ? { click: free } : { key: 'Escape' }])
  }
  for (let i = 0; i < 300 && P.lean.there !== +on; i++) await frame()
  if (P.lean.on !== on || P.lean.there !== +on) throw new Error(`${on ? 'a press on the cooler did not lean in' : 'Escape did not lean back'}: ${JSON.stringify({ on: P.lean.on, there: P.lean.there, seat: P.seating.state.phase })}`)
  await frame()
};
