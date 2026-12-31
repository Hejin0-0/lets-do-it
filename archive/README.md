# Archive

Finished projects, kept as they were on 2026-12-31. Nothing checks or builds them any more, so a later change in
`packages/` may break one. The tag `before-archive` is the last state where all of them passed.

| Project | What it is | Stack |
|---|---|---|
| [jelly](jelly) | **Jelly — Material Studies** — thirteen soft-body jellies on one page, from a gummy bear and a melon you can cut to jelly-block dioramas of an island, a harbour, a canal lock and an iceberg | WebGPU · Vite · JavaScript |
| [ink-and-iron](ink-and-iron) | **Ink & Iron** — a WW1 hex wargame on the real 1917 Yser front, played with tin miniatures on a diorama war-table in a candle-lit gothic library; an alternate-history campaign whose every fact cites a source | Three.js · Vite · TypeScript |
| [inkbound-isle](inkbound-isle) | A first-person dinosaur-survival expedition across a procedurally generated island: gathering, crafting, building, companions, local saves and LAN multiplayer | Three.js · Vite · TypeScript · WebSocket |
| [night-street](night-street) | A first-person walk down one procedurally generated city block at 21:00 — every texture, mesh, light and sound generated in code | Three.js · Vite · TypeScript |
| [wobble-rush-3d](wobble-rush-3d) | **Wobble Rush 3D** — a single-player obstacle course: five stages, four game types, six characters, with a bot that plays every level | Three.js · Vite · JavaScript |
| [dominions-2100](dominions-2100) | **Dominions 2100** — a browser RTS spanning 1800 to 2100: economy, construction, combat, AI and fog of war | Three.js · Vite · JavaScript |
| [infra-diorama](infra-diorama) | A dark B2B scrolling story through a five-stage construction process, as one continuous scene | React · React Three Fiber · GSAP · Lenis |

The projects other than jelly and ink-and-iron came from
[`ai-playground/prompt-test`](https://github.com/Hejin0-0/ai-playground/tree/main/prompt-test), where their commit
history stays (there as `call-guys` and `empires-rts` for wobble-rush-3d and dominions-2100).

- Run one: `cd archive/<slug> && npm install && npm run dev`
- Bring one back: `git mv archive/<slug> projects/<slug>`, then add its row to the main README
- See them all as they worked: `git switch --detach before-archive`
