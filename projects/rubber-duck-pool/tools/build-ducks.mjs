// npm run assets:ducks: the pool's ducks from their models (assets/02_models/ducks, or DUCKS=<folder>; made in Blender,
// not in git). Blender packs the meshes into public/flock/flock.bin and writes src/pool/duck-shape.js
// (tools/build_duck_assets.py); cwebp makes each design's two pictures. BLENDER overrides the macOS path.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'public', 'flock'), tmp = mkdtempSync(join(tmpdir(), 'ducks-'))
try {
  execFileSync(process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender', ['-b', '--factory-startup', '-P', join(root, 'tools', 'build_duck_assets.py')],
    { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, DUCK_TMP_DIR: tmp } })
  const made = readdirSync(tmp).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4))
  for (const f of made) execFileSync('cwebp', ['-quiet', '-q', f.endsWith('-skin') ? '86' : '88', '-alpha_q', '80', '-sharp_yuv', '-exact', join(tmp, `${f}.png`), '-o', join(out, `${f}.webp`)])
  console.log(`ducks: ${made.length} pictures in public/flock`)
} finally { rmSync(tmp, { recursive: true, force: true }) }
