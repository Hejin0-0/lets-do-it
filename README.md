# lets-do-it — FFF hub

**The main project is [Rubber Duck Pool](projects/rubber-duck-pool).** What grows out of it becomes a project beside it.

**One hub, many independent worlds.** A rotating navigation of posters; click one and you
enter its project. The hub stays light; every project lives on its own and never affects
another.

The hub's design is in [`docs/FFF-hub-design.md`](docs/FFF-hub-design.md) (draft — the folder
layout there is not final). Only the *structure* of the reference site is borrowed; every
visual, asset and line of code is our own.

## Projects

| Project | What it is | Stack |
|---|---|---|
| [rubber-duck-pool](projects/rubber-duck-pool) | **Rubber Duck Pool** — a walled pool courtyard full of rubber ducks to add, dress and follow down the slide and back out of the fountain; an hourglass, a radio, water to stir | WebGPU · Vite · JavaScript |

Finished projects are in [`archive/`](archive/README.md). They are kept as they were and no longer checked.

## Running a project

Each project is self-contained:

```bash
cd projects/<project>
npm install
npm run dev
```

and open the URL it prints. Several have their own checks (`npm run check`,
`npm run test:rules`, Playwright e2e) — see each project's README.

## Layout

```
lets-do-it/
├─ apps/hub/                 # the FFF hub (main page — not built yet)
├─ projects/<slug>/          # one independent app per project, own lockfile and node_modules
│  └─ hub.json               # how the hub lists and opens it: title, year, tags, mode, build, entry
├─ archive/<slug>/           # finished projects, frozen: not checked, not built into the hub
├─ packages/                 # shared code (@lid/loop, random, storage, diorama, dev-kit) — docs/patterns.md
├─ templates/project/        # starting point for a new project
├─ scripts/build-projects.mjs  # builds each project → apps/hub/public/p/<slug>/ (git-ignored)
├─ scripts/new-project.mjs   # node scripts/new-project.mjs <slug> "Title"
├─ snapshots/                # play snapshots, <order>_<project>_01.webp … (order = when it was made), for the hub posters
└─ docs/                     # the hub design, patterns
```

Shared code lives in `packages/` as TypeScript source; a project links what it uses
(`"@lid/random": "file:../../packages/random"`). Which Game Programming Patterns are shared,
and which still live in one project, is in [`docs/patterns.md`](docs/patterns.md).

```bash
npm run test:packages                  # the packages' own tests
node scripts/new-project.mjs my-slug "My Title"   # a new project from the template
```

Every project opens in the hub as a sandboxed **iframe** (`"mode": "iframe"`), so each keeps
its own toolchain untouched. A project can later move to the mount contract
(`"mode": "module"`, `packages/project-contract`) when its entry transition needs it.

```bash
npm run build:projects                 # build every project into the hub
node scripts/build-projects.mjs rubber-duck-pool   # or just one
```
