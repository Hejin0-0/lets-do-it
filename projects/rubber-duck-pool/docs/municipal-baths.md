# After Hours

Open `afterhours.html` from the Rubber Duck Pool build. The first view looks over the deep end toward the diving tower and the dolphin mural. Turn toward the shallow steps for the clock, the visitor guide and the two exits. Facing the clock, the left door leads to the Island. The right door leads to Hydro Sanctuary in English. Open the door, follow the dark 9.6 m passage and walk through the parting curtains. You can turn back until you cross the far threshold.

## The walk

The building uses metres. The deck is at zero, Y points up and walking toward the mural decreases Z. Standing eye height is 1.61 m. The 12 × 22 m basin slopes from 1.05 to 2.55 m deep. At the deep end, 29 cm of water cover the floor. The opening under the mosaic leads through First Aid, the Lido and the Glass Baths. The same three passages lead back.

| On the guide | Action |
| --- | --- |
| W A S D | Walk or swim. Take the shallow steps or approach a ladder to cross the pool edge. |
| Mouse or arrows | Look around. Drag to turn or click empty space to capture the mouse. Escape releases it. |
| E or click | Use a door, open the locker, inspect the guide, pick up a duck, ball or lantern, or push a larger inflatable. Use empty space to set a held object down. |
| W or S on a ladder | Face a pool or tower ladder and select it with E or a click. Hold W to climb up or S to climb down. Release the key to pause. Change direction at any rung. |
| Q | Throw a held toy or switch the carried lantern on and off. |
| F | Toggle the bodycam torch. Until the first manual override it switches on automatically in First Aid. |
| R or M | Return to the opening view or toggle sound. Returning leaves the room and props as you changed them. |
| Touch | Drag on the left to move or climb and on the right to look. Tap to use. Hold to throw a toy, switch the lantern or toggle the torch with empty hands. Tap through the three guide cards in portrait. |

The guide sits directly below the clock. Its cards, the notices and instrument labels share a texture atlas. The canvas has an English accessible name. All instructions are in the room.

For a short tour, descend the near ladder and look back at the low sun across the chipped lining. Pick up the duck. Return to the deck and follow the mural through the ward. The folding screens, bedside trolley and paper lamp frame reception. Cross reception to the timber-roofed Lido. Follow the clear side of its pool to the Glass Baths, then approach the carved fountain to switch the jets. On the way back, the clock marks the exits.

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

The empty pool in [Gigi Cifali’s Absence of Water](https://dienacht-magazine.com/2014/03/06/gigi-cifali-absence-of-water-portfolio/) informed the treatment of exposed tile. The proportions of the window bays, trusses and surrounding galleries draw on [Victoria Baths in Manchester](https://confidentials.com/manchester/victoria-baths-chorlton-on-medlock-fundraising-swim), [David Dixon’s photographs](https://www.geograph.org.uk/photo/3958979) and [the Victoria Baths series in Time Out](https://www.timeout.com/manchester/things-to-do/19-moody-photos-of-victoria-baths-in-manchester). The Lido takes cues from the leisure pool at [China Fleet Country Club](https://reserving.com/hotels/europe/uk/england/cornwall/saltash/china-fleet-country-club). [The former swimming pool in Roubaix](https://note.com/clean_echium3/n/n3a15cc4d467c) informed the relationship between colored glass, ornament and water in the final hall.

Code constructs the building, props and damaged lining. Missing tiles expose a continuous mortar bed 24 mm behind the glaze. The sculpted fountain loads from a local Blender export. Eight original image maps in `public/baths` supply surface patterns, wall art, glass and the distant park. A textured lawn and planted foreground meet the window sills. The lawn uses the [Leafy Grass scan from Poly Haven](https://polyhaven.com/a/leafy_grass), converted to WebP from the 1K diffuse map.

## Rendering and interaction glossary

- **Plan** refers to the metre-scale floor heights and boundaries shared by construction and walking. A **footprint** is the space a solid object occupies, including room for the visitor. Doors use three spans that turn with the leaf.
- **Target** means one usable prop or assembly. A cupboard and its supplies each have their own identities. The first visible surface stops the selection ray, so a closed door hides its contents. Bolts, connected components, architectural surfaces and the outdoor planting belong to their assembly or surroundings.
- **Batch** means meshes sharing a draw call. Three.js provides geometry and WebGL 2 device access. The custom scene renderer keeps the target identity per vertex and looks up live transforms for moving pieces.
- **HDR** means the custom WebGL 2 renderer stores light in half-float buffers before filmic tone mapping to the standard browser canvas. A device without `EXT_color_buffer_float` uses eight-bit buffers and lower precision normals.
- **Global illumination** here estimates two diffuse bounces and a glossy return from wet surfaces. A reflective shadow map stores depth, color, normal and wetness as seen from the sun. For each of six directions in a 32 × 16 × 44 grid, the GPU samples 1,024 points on the map. A second pass samples 48 directions weighted toward the receiving normal. It intersects simplified walls, ceiling, deck and basin. Separate glossy paths test the wet slope and horizontal surfaces, including occlusion by the pool rim. This approximation can miss fine indirect shadows.
- **Cached lighting** is computed when each pool hall is first visited. Settling a shutter recomputes the reflected light. Sun depth updates as fittings move. Carried objects and the torch have separate depth passes. The walk, lighting and water follow the same floor plan.
- **Real-time reflections** use separate mirrored views at the water and wet deck heights. Waves update at 60 simulation steps per second. Transmission, depth-dependent absorption, angular reflectance, ripples and underwater light patterns respond to the view, moving toys and footfalls. In the Glass Baths the mosaic receives colored light on the basin floor. Refracted rays sample that lit floor in the current frame. When a sample falls outside the image or behind another surface, the shader blends back to the visible scene beneath the water. The camera integrates light scattering over 36 steps.
- **Room sound** uses the project's recorded water, slide and duck sounds. Input starts the audio device. Distance, intervening rooms and facing affect level and stereo position. Swimming speed fades a continuous recording in and out. Footsteps generate ripples without retriggering a short noise on every stride. A thrown toy makes one splash when it lands. Dry steps and hinges have no dedicated recordings.

## Repeating the checks

Run `node --test tests/afterhours.test.mjs tests/baths-*.test.mjs` and `npm run build` in this project. From the repository root run `npm run verify`. The Chrome drives in `.claude/skills/verify/drive/afterhours*.js` exercise pointer capture, walking, touch audio, mute and the shadow under the kicked ball. Use the touch drive with a mobile viewport.

### Shaded wall comparison

Use a 960 × 640 drawing buffer and set the eye to x = 7.23 m and y = 1.61 m, with yaw −π/2 and pitch 0.48 radians. For six frames at each position, average the central 260 × 120 pixels using RGB weights of 0.2126, 0.7152 and 0.0722. The values below are encoded display brightness on a 0–255 scale. They depend on exposure and tone mapping.

| Wall sample | Indirect off | Diffuse bounce | Full render |
| --- | ---: | ---: | ---: |
| Deep-end side, z = −3.10 m | 32.680 | 48.657 | 57.354 |
| Shallow-end side, z = 6.36 m | 32.483 | 46.212 | 58.352 |

For the first comparison build, zero the indirect term in the surface shader. For the second, leave both diffuse passes active, disable the wet-source lobe in the first pass and omit the glossy contribution from the horizontal and inclined surfaces in the second. Keep the sunlight, camera, room geometry and exposure identical. The third column of measurements uses the production shaders.

### Glass Baths comparison

The stone vault receives some of the light reflected by the water. The colored patch on the submerged tiles comes directly through the roof. To see each effect separately, use the same buffer, standing eye height and six-frame sample as above. Each row disables only the named path. Angles are in radians.

| Surface | X, Z in metres | Yaw, pitch | Path disabled | With path disabled | Full render |
| --- | --- | --- | --- | ---: | ---: |
| Submerged tiles | −4.8, −79 | −π/2, −0.795 | Direct stained-glass projection below −1.60 m | 72.537 | 128.336 |
| Stone vault | 4.8, −81.6 | π/2, 0.548 | Glossy water return to the lighting grid | 101.693 | 103.019 |

The smaller change on the vault is consistent with the steep angle of the light striking the water. These readings measure the displayed image on the same 0–255 scale.

### Stationary frame timing

Headless Chrome 159 on an Apple M4 Pro used WebGL 2 with floating-point targets and a 1360 × 800 drawing buffer. Each run sampled 90 frame intervals after ten warm-up frames.

| View | Frames per second | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| Opening view | 60.0 | 16.7 ms | 16.7 ms |
| Lido | 60.0 | 16.7 ms | 16.7 ms |
| Glass Baths | 60.0 | 16.7 ms | 16.8 ms |

These readings cover a stationary camera on one machine. Entering a room for the first time also computes its lighting grid.
