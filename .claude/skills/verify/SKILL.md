---
name: verify
description: Drive this repo's WebGPU pages (projects/jelly, projects/rubber-duck-pool, and any other project's build) in headless Chrome on the Mac's GPU and prove behavior with screenshots and the page's test hook. Use after changing a project's page, renderer, panel or world, before saying it works, and whenever the in-app browser pane is hidden (its frames stall).
---

# Verify a page in this repo

Every project is a static page built with Vite. Verification serves the build, opens it in headless Chrome with WebGPU, runs a drive script through the page's test hook and its real controls, and keeps a screenshot and a log. One tool does all of it: `packages/dev-kit/probe.mjs` (`@lid/dev-kit`). Don't write another CDP script.

## Launch

Build the project, then probe its `dist/`. The probe serves the folder on a free port for this run only and starts its own Chrome profile, so runs never share state and two can go side by side.

```sh
cd projects/<slug> && npm run build && cd ../..
node packages/dev-kit/probe.mjs --serve projects/<slug>/dist --path '<hash>' --webgpu --wait 7000 \
  --shot .verify/<slug>-<feature>.png --eval "$(cat .claude/skills/verify/drive/<script>.js)" > .verify/<slug>-<feature>.log 2>&1
echo $?   # 0: no console error and the drive script returned; 1: it logged an error or the script threw
```

Every pool drive at once, each with its flag: `bash .claude/skills/verify/pool-drives.sh` (builds the pool, prints one PASS or FAIL line a drive and the count, exits 1 if any fails; logs and shots in `.verify/pool-drives/`).

Ready means the page's hook exists: `window.__jelly` (jelly; `id` is the mounted jelly) or `window.__pool` (rubber-duck-pool). `--wait 7000` covers shader compiles; with several at once on a new build it may not: add `--until window.__pool`. Phone layout: add `--mobile` (390x844, touch). Reduced motion: add `--reduced-motion`. Another size: `--w 1280 --h 720`.

## Doctor

Is WebGPU there at all? Ask on the served build, since WebGPU exists only in a secure context (a local server is one, `about:blank` is not):

```sh
node packages/dev-kit/probe.mjs --serve projects/<slug>/dist --webgpu --wait 3000 --shot .verify/doctor.png --eval "(async()=>String(!!(navigator.gpu && await navigator.gpu.requestAdapter())))()"
```

`PROBE STATS: true` means go. `false` means this Chrome has no GPU adapter (a VM or CI): the pages will show their "needs WebGPU" card, so only headless node tests (`npm run verify`) apply.

## Drive

Scripts in `drive/` run inside the page through `--eval`. They use the real controls (buttons by id, pointer events at the screen point of a world position from the hook's `toPx`) and the hook only to read state. Each throws when the proof fails, so the probe exits 1. Where the browser's own input matters (Tab moving focus, Enter or Space pressing a button, a touch), `await window.__input([{ key: 'Tab', shift: true }, { down: 'w' }, { up: 'w' }, { click: [x, y] }, { tap: [x, y] }, { drag: [x0, y0, x1, y1], button: 'right' }, { swipe: [x0, y0, x1, y1] }])` sends it through the probe (`{ down, repeat }` adds the key's auto-repeat; Home, End, PageUp and PageDown are keys too): a page's own `dispatchEvent` presses no button.

| Script | Prepend | Proves |
|---|---|---|
| `drive/jelly-tour.js` | `drive/frames.js` | the "next" arrow mounts every jelly in turn, and no jelly's frames overlap at this size |
| `drive/overlap.js` | `drive/frames.js` | title, panel (or bottom sheet), "how to play" and the status pill do not cover one another |
| `drive/pool-ducks.js` | | the hook's `add(5)` brings five ducks; a picked duck takes the chosen design and hat |
| `drive/pool-props.js` | | clicking the radio where it is drawn turns it through its stations and off; clicking the hourglass turns it; from the keyboard, the radio's button (shown on focus) turns the dial with Enter and says the station, and Tab then Space opens the pool chair's cooler and relabels its button |
| `drive/pool-title.js` | `window.__shot='title';` or `'wave';` stops there | the title in the sand by real clicks and keys: no control on the page and the world behind it untouched by a press; a key sends the wave, which takes the letters and lets the camera rise to the overview; the next day it is written again, and a press on a deck chair goes from it to the seat; the signpost's arms go to their places |
| `drive/pool-settings.js` | `window.__shot='gentle';` stops with the four set | the logbook's settings by real clicks and keys, each judged by what it changes at once: Sound (Home, End, a press on its line), Gentle (a chair is reached by a cut), Large words, the Fast picture; each tab answers over its whole height; the page loaded again starts with all four, and set back they are as they were |
| `drive/pool-seats.js` | | with nothing touched for a while the word "Sit" is written over a chair in sight; each deck chair, by a click where it is drawn and by the hook's `sit(i)`, seats the camera at its eye; seated, a press on a duck in view picks it up (the chair sat in never takes it) and it follows the pointer, the seat and the gaze hold while it is in hand, and let go it is the duck watched |
| `drive/pool-first-bottle.js` | | from an empty store, the seated menu's Send the boat fetches the bottle adrift, and its one page is recorded when the boat is home; the menu then names it as the book's newest page does; from the pool chair the menu says the sea chair looks out on it |
| `drive/pool-collectibles.js` | `window.__shot='sea';` stops with the boat out and the items adrift | from an empty store, by Send the boat and the book's own controls: twelve items on two shelves fill page by page, each return filling exactly what the boat took; the book shows the first shelf's six until they are found, then says "The first shelf is full. A second shelf is open." and shows twelve; complete ("Every page is found.") only after the last; the book opens on the page just found |
| `drive/pool-summon.js` | `window.__shot='page';` stops with a found page open and its control ready, `'gull';` standing with the gull carrying an item off, `'pool';` with the player standing and the items floating in the pool | by real taps, clicks and keys: the book's Summon into the pool is locked on an empty page and does nothing; on a found page it puts that item (the page's own) in the pool and the control offers Send it back, a second page summons a second item; the book's finds, the ducks and the camera stay as they were; Send it back calls a gull (pressing again does nothing), the item is carried off and gone, the page is ready again and a new summon brings it back; the same page loaded again (a hidden frame sharing the storage) has what was left floating in its spots; Escape gives focus back |
| `drive/pool-home.js` | `window.__shot='dusk';` stops mid-scene with the line showing | Go home by a real click in the seated panel: the panel closes and the player stands, the screen darkens over the evening with "See you tomorrow." in a live region, a held key moves nothing, M leaves the sound as it was and Escape does not stop it; a new visit starts in the page (visits counts it, the clock back at 15:00 and running, standing), the book keeps its finds and its pool, those items float again; the hook's reset takes the same path; going home while the boat brings an item back still records its page, and the next visit's panel says what came home while away; closing the page while the boat brings an item back saves its page, and closing it a moment after a save keeps a hat seen since; hiding the page in the same moment as a summon or a Send it back stores the pool as it now is; a boat that lands while the screen darkens after Go home is said on the next visit |
| `drive/pool-visit.js` | | two whole visits by real clicks and keys: sit at the sea chair, the visit's item comes adrift, Send the boat fills its page, the book summons it, Go home; on the next visit, sitting again brings a different unfound item and the boat fills its page; the pool and the book are kept across Go home, nothing is adrift before sitting, and a reload (a hidden frame) has both pages and the item |
| `drive/pool-gifts.js` | | the visits after the book is full, by real clicks and keys: in the sea chair a bottle and a hat come adrift; the hat, pressed where it is drawn, is worn by a duck while the bottle drifts on; a star launched from the pool house is there on the next visit and, pressed, brings a duck of the stars; the bell takes the one looked towards, the keyboard's button its own; the page loaded again keeps the hat in the book and the answer owed |
| `drive/pool-book.js` | `window.__shot='empty';` stops with the empty book open | by real taps, clicks and keys: Open the book, the empty and the filled page, both ends, Tab order, no key reaching the world (also with focus Tabbed out of the book), Escape, standing up with the book open; the position, the summon hint and the page are each read out in their own live region, none inside another; every page before its find is headed by its kind only, a found page has its name, "Found on <today>." and a description, and the book reopens on the newest find |
| `drive/pool-seat-choices.js` | `window.__shot='choices';` stops with the gaze on a chosen duck, `'hour';` at 23:45 | by real keys, clicks and a drag: the seated menu's Duck to watch (live ducks by unique name, chosen by typing a name) turns the gaze to that duck while the eye stays at the seat, and no duck turns it back; the Hour (0 to 23:45 by quarter hours) by Home, End, arrows and a turn of the clock's hands sets the clock and the light, and the running clock moves it; no Around-the-sun stamp; Escape and Stand up leave; a drag while watching turns the head and the seat holds |
| `drive/pool-time.js` | | the hook's `clock(false)` stops the clock, and `hour(22)` takes it to night in what is drawn (the renderer's night light and exposure, not only the hour) |
| `drive/pool-flyer.js` | | a flyer (the hook's `addFlyer()`) flies and in the end goes out to sea, and is counted |
| `drive/pool-names.js` | | the hook's `names(true)` puts each duck's name over it, no two names that show cover each other (judged by what is visible, three ducks stacked to make a crowd), and `names(false)` takes them away |
| `drive/pool-sea.js` | | the open sea's FFT, read back from the GPU, equals its waves summed one by one on the CPU, now and two seconds on |
| `drive/pool-sound.js` | | the sound: off until the first touch or key, M turns it off and on and says so in a status region that is read but not seen (laid out, at most 1x1 px), and so does the radio's knob on the cooler's lid (real keys), which shows what M did; rendered offline through the page's engine and recordings: every recording loads, the scene is heard softly, the pool's lapping fuller near the pool and the sea's waves fuller from afar, the slide's splash, the pump, the tube and a duck's voice (tapped or picked up) stand out, the radio is heard, nothing clips even in a crowd (`window.__wav` returns a scene as WAV to listen to) |
| `drive/pool-reduced.js` | | with `--reduced-motion`: sitting by the chair's button cuts the camera to the seat (the menu open a few frames later), a duck chosen to watch is looked at at once, Stand up cuts back to the overview and it stays there |
| `drive/pool-house.js` | | the pool house by real clicks and drags, and with `--mobile` by taps and swipes: in at its door with a duck; a sun sticker and the timer at five seconds give a tan with the sticker's mark; the bubble valve by presses, the slide's by turning it, the lever; the foot pump kept in the green; a potion of three things drunk, a starfish bottled, the duck in the jug thrown out dizzy; the bottle set adrift; the duck out into the pool, and out again |
| `drive/pool-phone.js` | | with `--mobile`: the low quality at most 1.5 device pixels a CSS pixel, two fingers slide the view and pinch it closer, and still do after a third finger touches and lifts, a tap makes a duck hop |
| `drive/pool-tap.js` | | a quick press on a duck where it is drawn makes it hop (kicked up and rising over 12 ticks) and throw off its burst; a drag still picks it up |
| `drive/pool-fuzz.js` | `window.__SEED=7;` (and `window.__STEPS=400;`) for another sequence | seeded random play through real input, the seated panel and the hook (sit, Go home, ducks of every design in hats, the page hidden, focus lost): no page error, every duck finite and on the sea, the camera finite, the panel open only when seated; it returns what it did, the heap and the DOM size |
| `drive/sanctuary-sign.js` | | on `--path sanctuary.html`, once as it is and once with `--mobile`: the signpost by real input: each board, pressed where it is drawn, leads where it says; from afar a finger only walks up to it; in photo mode a board does nothing; walking up to it ends a ride; the same three ways are there for the keyboard |

The pool's page shows no control until one is in a seat; there the controls are the things on the cooler's lid, and `pool-drives.sh` prepends `drive/lid.js` to every drive: `await window.__lean()` leans in to them by a press on the cooler, and `__input` waits for the loading page's paper to open. A drive opens the page through a door (`?hour=15`), which skips the title; `pool-title.js` opens it plainly. `JOBS=2` runs fewer at once, `ONLY="path/a.js path/b.js"` runs just those.

Prepend with `--eval "$(cat .claude/skills/verify/drive/frames.js .claude/skills/verify/drive/overlap.js)"`. In zsh, pass a size held in a variable as `${=vp}`: a quoted `"--w 1024 --h 700"` reaches the probe as one argument and the run silently uses 1600x900.

The feature map, `features/README.md`, lists what each page does and which script drives it.

## Evidence

Screenshots and logs go to `.verify/` at the repo root (git-ignored). A proof is the log's `PROBE STATS` line plus the screenshot, and exit code 0. Report the numbers the script returns (ducks 12 -> 17, the jellies visited), not "it works". Exercise the user's path: a button click or a pointer event, never a hook setter, unless the feature has no control (the world's own clock, the pool's features until its page has controls).

## Cleanup

The probe kills its Chrome and closes its server when it ends; its profile is a temp dir. Nothing else to tear down. Keep `.verify/`.
