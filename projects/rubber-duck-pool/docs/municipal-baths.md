# After Hours

Open `afterhours.html` from the Rubber Duck Pool build. The first view looks over the deep end toward the diving tower and the dolphin mural. Turn toward the shallow steps for the clock, the visitor guide and the two exits. The left door leads to the Island and the right door leads to Hydro Sanctuary.

## The walk

The building uses metres. The deck is at zero, Y points up and walking toward the mural decreases Z. Standing eye height is 1.61 m. The 12 × 22 m basin slopes from 1.05 to 2.55 m deep. At the deep end, 29 cm of water cover the floor. The opening under the mosaic leads through First Aid, the Lido and the Glass Baths. The same three passages lead back.

| On the guide | Action |
| --- | --- |
| W A S D | Walk or swim. Use the steps or a ladder to cross a pool edge. |
| Mouse or arrows | Look around. Drag to turn, or click empty space to capture the mouse. Escape releases it. |
| E or click | Use the object under the gaze or click it directly. Use again to put something down, stand up or step off. Approach the spiral slide at its stairs. |
| F, R, M | Toggle the torch, return to the opening view, or mute the recordings. Resetting the view leaves changes to the rooms in place. |
| Touch | Drag on the left to move and on the right to turn. Tap to use. Hold to toggle the torch. Tap the guide to cycle its three cards in portrait. |

The guide is a single object directly under the clock. Text, notices and instrument labels are drawn into a texture atlas. The canvas has an accessible English name. There is no instruction overlay.

## How to read the scene

The ten settings below describe the visual choices on a five-point scale. They express the intended look of the rooms.

| Axis | Setting | What to look for |
| --- | --- | --- |
| Dimension | 5 | Solid rooms, recesses, a sloping basin and openings that hold up on the return walk |
| Detail | 5 | Grout, fallen fragments, rust at joints, flaking plaster, blanket folds and printed records |
| Geometry | 5 | Human-scale doors, rails, risers and a camera with a visible lower body |
| Shading | 4 | Material-specific roughness, normal perturbation, metal highlights and wet glaze |
| Lighting | 4 | Direct sun, cached indirect light, moving shadows, a torch and switchable local lights |
| Palette | 4 | Aged ivory, teal and oxides with warmer timber, brass and late sunlight |
| Coloring | 2–3 | Low saturation in the closed hall, stronger local color in the inflatables and stained glass |
| Finish | 4 | Irregular wear, patched walls, handmade ornaments and ceramic variation |
| Lens | 3 | A 64° vertical walking view, subtle edge darkening, glare, grain and exposure for reading |
| Motion | 5 | Continuous head movement, physical steps, rolling, buoyancy and the seated slide trajectory |

Photo studies included [Gigi Cifali’s Absence of Water](https://dienacht-magazine.com/2014/03/06/gigi-cifali-absence-of-water-portfolio/), [David Dixon’s Victoria Baths](https://www.geograph.org.uk/photo/3958979) and [the Victoria Baths photo series in Time Out](https://www.timeout.com/manchester/things-to-do/19-moody-photos-of-victoria-baths-in-manchester). The scene is built in code. The eight original images in `public/baths` supply surface patterns, wall art, glass and the distant park. The grass below the windows uses the [Leafy Grass scan from Poly Haven](https://polyhaven.com/a/leafy_grass), converted to WebP from the 1K diffuse map. No reference photograph is used as a room.

## Rendering and interaction glossary

- **Plan** refers to the metre-scale floor heights and boundaries shared by construction and walking. A **footprint** is the space a solid object occupies, including room for the visitor. Doors use three spans that turn with the leaf.
- **Target** means one usable prop or assembly. A cupboard and its supplies each have their own identities. The first visible surface stops the selection ray, so a closed door hides its contents. Bolts, connected components, architectural surfaces and the outdoor planting belong to their assembly or surroundings.
- **Batch** means meshes sharing a draw call. Three.js provides geometry and WebGL 2 device access. The custom scene renderer keeps the target identity per vertex and looks up live transforms for moving pieces.
- **Reflective shadow map** means the sunlight pass that stores depth, surface color, normal direction and whether a ceramic patch is wet. **Indirect light** is a one-bounce estimate. The GPU gathers 1,024 samples per directional cell in a 32 × 16 × 44 grid with six directions. Each sunlit hall caches its own grid when first visited. Settled shutter changes trigger a new gather. Movable objects have a separate depth pass.
- **Water reflection** comes from a mirrored camera. Distorted transmission, depth-dependent absorption, angular reflectance and contact ripples are evaluated each frame. A filtered projection of the floral roof colors the Glass Baths. The camera also composites 36-step sunlight scattering and a filmic tone curve.
- **HDR** here means half-float intermediate images before tone mapping. Without `EXT_color_buffer_float`, the renderer uses eight-bit targets and coarser encoded normals. The output is tone-mapped for a standard browser canvas. The renderer does not trace arbitrary multi-bounce paths.
- **Room sound** uses the project's existing water, slide and duck recordings. Input starts the audio device. Distance, intervening rooms and facing affect level and stereo position. A wet step and its ripple use the same stride. Dry steps and hinges have no dedicated recordings.

## Repeating the checks

Run `node --test tests/afterhours.test.mjs tests/baths-*.test.mjs` and `npm run build` in this project. From the repository root run `npm run verify`. The Chrome drives in `.claude/skills/verify/drive/afterhours*.js` exercise pointer capture, walking, touch audio, mute and the shadow under the kicked ball. Use the touch drive with a mobile viewport.

For the light comparison, use a 960 × 640 drawing buffer. Set the eye to (4.23, 1.61, −12.68), yaw to zero and pitch to 0.46 radians. Average the central 260 × 120 pixels with RGB weights of 0.2126, 0.7152 and 0.0722. Separate test builds returned zero from the indirect lookup or skipped wet source samples. The corresponding brightness readings were 22.91 with indirect disabled, 28.96 with wet sources excluded and 29.44 with the full pass. These are encoded pixel values on a 0–255 scale. Grain introduces a small variation between captures.

In headless Chrome 159 on Apple M4 Pro with floating-point targets, the opening view at 1360 × 800 averaged 60.0 frames per second over 90 frames following ten warm-up frames. The median and 95th percentile frame intervals were both 16.7 ms. This observation covers a stationary opening view on one machine.
