# Verification map

What a user can do on the pages this repo verifies, and how to drive it. Read this, then the feature file.

## Baseline

- Build the project (`npm run build` in `projects/<slug>`), then probe its `dist/` with `--serve` and `--webgpu` (see `../SKILL.md`).
- jelly opens the jelly named by the hash (`--path '#11'`); with none it opens 01.
- rubber-duck-pool starts with one duck (another, of a design not there yet, drops in every 10 to 20 s till all twelve classic designs are; one arrival in four is one of the unexpected designs not there yet), the radio off and the hourglass part run down.

| Feature | Page | Script |
|---|---|---|
| [jelly-switcher](jelly-switcher.md) | projects/jelly | `drive/jelly-tour.js` |
| [page-frames](page-frames.md) | every page with a masthead and a panel (jelly; the pool has none for now) | `drive/overlap.js` |
| [pool-ducks](pool-ducks.md) | projects/rubber-duck-pool | `drive/pool-ducks.js` |
| [pool-props](pool-props.md) | projects/rubber-duck-pool | `drive/pool-props.js` |
| pool title, signpost and loading page | projects/rubber-duck-pool | `drive/pool-title.js` |
| pool settings (in the logbook) | projects/rubber-duck-pool | `drive/pool-settings.js` |
| [pool-seats](pool-seats.md) | projects/rubber-duck-pool | `drive/pool-seats.js` |
| [pool-time](pool-time.md) | projects/rubber-duck-pool | `drive/pool-time.js` |
| [pool-flyer](pool-flyer.md) | projects/rubber-duck-pool | `drive/pool-flyer.js` |
| [pool-names](pool-names.md) | projects/rubber-duck-pool | `drive/pool-names.js` |
| [pool-sea](pool-sea.md) | projects/rubber-duck-pool | `drive/pool-sea.js` |
| [pool-tap](pool-tap.md) | projects/rubber-duck-pool | `drive/pool-tap.js` |
| [pool-fuzz](pool-fuzz.md) | projects/rubber-duck-pool | `drive/pool-fuzz.js` |
