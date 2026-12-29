# Rubber Duck Pool

A walled pool courtyard on a little resort island in the sea, full of rubber ducks, in WebGPU. The ducks circle the big
pool, go down the slide into the round pool on the lawn, are lifted into the pump intake and ride a high clear tube back
up into the big pool; one duck at first, then every 10 to 20 seconds another of a design not there yet drops into
its middle. Round the courtyard lies the island: a beach of loungers, parasols, a cabana and bamboo torches running
down to turquoise shallows (a sand spit with rock pools curling off it), a grassy headland with a pool house, a
stepping-stone path and a jetty with a rowing boat tied up, low rocky banks with boulders under the walls, palms,
flowering shrubs, and bougainvillea over the walls. The colonnade is a lounge of daybeds and potted palms, a lantern
hung in every arch; by night the lanterns, wall lamps and torches light the walls and the ground round them. Beyond
the shore the open sea runs to the horizon, a light wind sea over a long low swell, calmer over the shallows. A day goes by in ten minutes, from dawn to a moonlit night under the constellations, turning with
the hour. A big swan float on the stone creeps toward the big pool a hop at a time and after a few minutes leaps
in; afloat, it scoops up a duck it drifts into and holds it in its ring for a while. A flyer, a duck in a
propeller cap, now and then flies, and some flights take it over the shore and out to sea.

The page has no buttons and no panels: what there is to do is in the scene. While it loads, a pencil draws the view and
a watercolour fills it (`sketch.js`), and the paper opens on the pool itself. The name is written in the sand of the beach
with a stick (`title.js`); any press or key sends a wave that washes it away and lets the camera rise. Sit in a deck chair
or the beach lounger, then press the cooler beside it: on its lid lie a radio (sound), a clock (the hour: turn its hands), the logbook, a bell that
sends the boat, and a key that goes home (`lid.js`, `seat-menu.js`). Their names are written over them in ink, with no
boxes. The logbook (`book-spread.js`) keeps the finds, the places and the settings under three coloured tabs, and the
signpost on the beach leads to the other maps.

Tap a duck and it hops with a burst of its own shapes. Creation, rides, collisions and interactions stay silent;
only a radio station explicitly selected by the user plays audio. Hold a float or the swan and
the air goes out of it silently, its ring sagging and its neck folding to the water; let go, it fills again.

Use **W A S D** to move the camera across the map, **Shift** to move faster, and **R** to return to the overview.
Drag empty ground or use the right mouse button to orbit, scroll to zoom, or Shift-drag / middle-drag to pan.
Drag the water to make ripples; drag a duck or float to pick it up and throw it. Click the hourglass to turn it over, the radio to change
stations, or a deck chair to sit in it.
The test hook `window.__pool` also lets you add and take out ducks, dress one
(twelve designs, seven things to wear), follow it, add a flyer, set the hour or stop the clock, show every duck's
name, and mute or enable the radio audio.

It began as no. 14 of `projects/jelly` and runs on the same diorama engine, now the shared package
`@lid/diorama` (`packages/diorama`). Made from `templates/project`, then turned from TypeScript and three.js
into the engine's plain JavaScript and WebGPU.

```bash
npm install
npm run dev           # http://127.0.0.1:5173
npm test              # the pool's world run headless: circulation, pump, current, toys, forty ducks; exported asset checks
npm run build         # dist/, for the hub
npm run assets:ducks  # the ducks from the models in assets/02_models/ducks (needs Blender and cwebp; the output is in git)
npm run assets:resort # the resort: buildings, furniture, floats, plants and rocks, modelled in Blender (the output is in git)
sh tools/book/sketch.sh # the loading page's pictures, from the game's own opening views (run it when they change)
npm run assets:light  # the light between things, baked after anything has moved (about a minute; the output is in git)
npm run assets:map    # sampled GLBs + route-fitted map derivatives, using Blender; see docs/map-integration.md
```

`hub.json` lists it in the hub; `npm run build` writes `dist/`, which
`node scripts/build-projects.mjs rubber-duck-pool` copies to `apps/hub/public/p/rubber-duck-pool/`.

The ducks are the fifteen made for the game (`assets/02_models/ducks/`, Blender, kept out of git): each its own
mesh, some with a see-through shell and something inside it. `npm run assets:ducks` packs them into one file in the
pool's space (`public/flock/flock.bin`, with its counts, physics spheres and heads in `src/pool/duck-shape.js`) and
makes each design's two pictures (colour and metal, normal and roughness), read as one texture array. The solid parts
are drawn with the scene, the glass and the liquids after it.

Inside the pool house (`src/pool/house.js` what goes on there, `house-view.js` the eye and the hands, `house-plan.js`
where things stand, `tools/resort/house.py` the models) are a sunbed, a valve panel, a foot pump and a blender.

What light does between things is baked: `npm run assets:light` writes `public/props/light.bin` (the sky each place sees
and the sun thrown on from wall to wall, `src/pool/light.js`) and `src/pool/feet.js` (where things stand on the ground).
A build sends the meshes packed (`src/pool/weave.js`), a fifth of their size. The picture is drawn in as many pixels as
the GPU keeps up with (`src/pool/sharpness.js`).

The sea is an FFT ocean of our own (the reference was [web-ocean](https://github.com/Noniv/web-ocean), MIT: its
ideas, none of its code). `src/pool/ocean.js` draws a wind sea and a swell from JONSWAP spectra into four cascades
of 256² Fourier amplitudes, from a 1.2 km patch down to 3 m; a unit is 2 m (the terrace is sized for people), so
the waves keep the sizes and speeds of a real sheltered cove's, lapping a step below the beach. `src/pool/ocean-gpu.js` turns them into the surface every frame (compute: the
spectrum at the world's time, inverse FFTs with their butterflies in workgroup memory, the displacement, the slopes
and their squares, foam where the crests fold, mipmaps). The renderer draws it as rings round the block out to
3,000 units, raised and pushed by the waves, and shades each pixel with the sky, the sun's glitter from how the
slopes spread (so the far sea keeps its roughness when its waves are too small to draw), the water lit through the
crests, whitecaps, the surf along the shore and the haze. A flyer out at sea rides the biggest 320 waves, summed
on the CPU.

The things for people and the island's kit (the colonnade, the painted wall, the pools' stone and the slide, the pool
house, the cabana, the chairs, the parasols, the radio, the cooler, the hourglass, the floats, the jetty and its boat,
the palms, shrubs, flowers and rocks) are modelled from scratch after the environment sheets in
`assets/02_models/environment/` by the scripts in `tools/resort/`, run in headless Blender, into one mesh
(`public/props/resort.bin`, its table in `src/pool/resort-shapes.js`) with no textures: every vertex carries its colour,
its baked shade and its material. It is drawn in one call, each vertex knowing its placement (`src/pool/props.js`: by
hand round the pools, scattered over the island by where rock, turf and sand lie).
The island beyond the courtyard's square is `src/pool/island.js`: its coast as a signed distance (mirrored in WGSL for
the sea's shallows and surf), its ground meeting the courtyard's at the edge, drawn as its own layer. The night sky's
constellations are their real bright stars (`src/pool/stars.js`).

The frame is finished by the engine's opt-in pass (`packages/diorama/post.js`, `spec.post`): ambient occlusion,
bloom, depth of field (focused where the camera looks; from far out the island reads as a miniature), grading and a
filmic curve, its look keyed to the hour (`daylight.js`: crisp by day, warm light and cool shade at dusk, a dark blue
night where the pools and the lamps glow). A phone gets the light version (no occlusion, depth of field or grain).

| Path | What |
| --- | --- |
| `src/main.js` | the host: the WebGPU device and canvas, the frame loop (`@lid/loop`), the test hook (`window.__pool`), the card shown without WebGPU |
| `src/pool/` | the pool as a module (`meta`, `extra`, `mount(ctx)`): layout, ducks and their assets, world (slide, pump, tube, toys, hourglass, radio), scenery and scene, the props (`props.js`), the island round the courtyard (`island.js`), the sea (`ocean.js`, `ocean-gpu.js`), the stars (`stars.js`), the bursts (`fx.js`), renderer, sound, the page |
| `public/flock/` | the ducks' mesh and pictures (made by `npm run assets:ducks`) |
| `public/sky/` | the clouds, lit from six sides (`tools/resort/clouds.py`, headless Blender) |
| `public/props/` | the props' meshes (`resort.bin` by `npm run assets:resort`) and the baked light (`light.bin`) |
| `public/book/`, `public/sketch/` | the logbook's pages and drawings, and the loading page's pencil and watercolour (both by `tools/book/bake.mjs`) |
| `assets/` | the sources: `02_models/props/` the props' Blender files and exports (parasol, beach ball, towels, beach pail, lifebuoy, surfboard, the twelve collectibles and the bottled sailboat study; the page draws the models `tools/resort/` builds, after the sheets in `02_models/environment/`), `03_textures/`, `04_audio/` the recordings `src/pool/sound.js` plays (the pool's lapping and the sea's waves in `ambience/`, the water and the ducks' voices in `sfx/`); the other folders wait for their use |
| `tools/` | the asset builds: `build-ducks.mjs` runs Blender (`build_duck_assets.py`) and cwebp; `resort/` models the resort's buildings, furniture, plants and rocks; `book/` turns pictures of our own into pencil and watercolour |
| `tests/` | the headless checks (`npm test` runs every file at once): the world in `pool.test.mjs`, with the swan, the flyers and the forty-duck soak in files of their own so they run in parallel; `pool-kit.mjs` holds what they share |

What it could do better is kept in [`docs/improvements.md`](docs/improvements.md).

The map's routes and how its water, boat and models were first fitted to them are described in [`docs/map-integration.md`](docs/map-integration.md).
The deck chair is the visual reference for future environment and prop work; its images, material direction, game-rendering
limitations and asset pipeline are recorded in [`docs/asset-art-direction.md`](docs/asset-art-direction.md); how each part
of the owner's graphics glossary is met is in [`docs/graphics-terms-check.md`](docs/graphics-terms-check.md), and the twelve
design questions are answered in [`docs/design-check.md`](docs/design-check.md). The current
chair and cooler are part of `public/props/resort.bin`, with everything else in the resort.
The courtyard uses the original illustrated duck mural. The return pump smoothly accelerates ducks to three
times its previous cruise speed, completing a lift and tube ride in about 3.45 seconds. Ducks gain extra speed
inside the final stretch, continue along the downward mouth direction, and slow naturally in the receiving water.
