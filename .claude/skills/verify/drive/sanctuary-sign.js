// Run against --path sanctuary.html, once as it is and once with --mobile. The signpost by real input: each board, pressed
// where it is drawn, leads where it says; from afar a finger only walks up to it; in photo mode a board does nothing;
// walking up to it ends a ride; and the same three ways are there for the keyboard.
(async () => {
  const S = window.__sanctuary, touch = navigator.maxTouchPoints > 0, went = []
  const nap = (ms) => new Promise((r) => setTimeout(r, ms))
  const check = (ok, what) => { if (!ok) throw new Error(`${what} (led to: ${went.join(', ') || 'nowhere'})`) }
  const until = async (is, what, ms = 8000) => { for (const t = performance.now(); performance.now() - t < ms; await nap(50)) if (is()) return; check(false, what) }
  const press = async (place) => { const at = S.signpost()[place]; await window.__input([touch ? { tap: at } : { click: at }]); await nap(400) }
  const away = () => S.signpost().away
  await until(() => window.__sanctuaryReady && getComputedStyle(document.getElementById('opening')).visibility === 'hidden', 'the page never opened', 60000)
  navigation.addEventListener('navigate', (e) => { const to = new URL(e.destination.url); went.push(to.pathname.split('/').pop() + to.search); e.preventDefault() })   // nobody leaves: where to is what is asked

  S.goPreset('hero', true); await nap(400)
  await press('pool')
  if (touch) { check(!went.length, 'a tap from afar left the page at once'); await until(() => away() < 9, 'a tap from afar did not walk up to the post') }
  else check(went.length === 1, 'a click from afar did not leave')
  S.goPreset('signpost', true); await nap(400); went.length = 0
  await press('pool'); check(/^index\.html\?(.*&)?hour=/.test(went[0]), 'The Pool does not lead there')
  await press('afterhours'); check(went[1] === 'afterhours.html', 'After Hours does not lead there')
  await press('sanctuary'); await until(() => away() > 20, 'The Sanctuary does not lead back to the wide view'); check(went.length === 2, 'The Sanctuary left the page')

  S.goPreset('signpost', true); await nap(400); went.length = 0
  S.setPhotoMode(true); await nap(300); await press('pool'); check(!went.length, 'a board answered in photo mode'); S.setPhotoMode(false)
  S.followCircuitDuck(0); check(S.getState().followedDuck, 'no duck to ride along with')
  S.goPreset('signpost', true); await nap(300); check(!S.getState().followedDuck, 'walking up to the post did not end the ride')

  if (!touch) {
    document.getElementById('nav-place-pool').focus()
    await window.__input([{ key: 'Enter' }]); await nap(300); check(/^index\.html/.test(went[0]), 'Enter on The Pool does not lead there')
    await window.__input([{ key: 'Tab' }, { key: 'Enter' }]); await until(() => away() > 20, 'Enter on The Sanctuary does not lead back'); check(document.activeElement?.tagName === 'CANVAS', 'the keyboard is not back in the place')
  }
  S.goPreset('signpost', true); await nap(1200)
  return JSON.stringify({ touch, went, away: +away().toFixed(1) })
})()
