// node scripts/check.mjs [--root <dir>]
// The repo's rules as code. Each breach names the file and says what to do instead, so fixing it needs no
// reading of CLAUDE.md. archive/ is frozen and not checked. --root runs the rules over another tree, such as an old commit unpacked somewhere.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname, sep } from 'node:path'

const argRoot = process.argv.indexOf('--root')
const root = resolve(argRoot > 0 ? process.argv[argRoot + 1] : new URL('..', import.meta.url).pathname)
const SKIP = new Set(['node_modules', 'dist', 'build', 'test-results', 'playwright-report', 'public'])
const CODE = /\.(m?js|tsx?|jsx)$/

const read = (rel) => readFileSync(join(root, rel), 'utf8')
const exists = (rel) => existsSync(join(root, rel))
const dirs = (rel) => (exists(rel) ? readdirSync(join(root, rel)).filter((n) => !n.startsWith('.') && statSync(join(root, rel, n)).isDirectory()) : [])
function files(rel, test = CODE) {
  const out = []
  const walk = (d) => { for (const n of readdirSync(join(root, d))) { if (SKIP.has(n) || n.startsWith('.')) continue; const p = join(d, n); statSync(join(root, p)).isDirectory() ? walk(p) : test.test(n) && out.push(p) } }
  if (exists(rel)) walk(rel)
  return out
}
/** Each line with its comments blanked, so a rule never fires on prose. */
const codeLines = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).split('\n').map((l) => l.replace(/(^|[^:'"\\])\/\/.*$/, '$1'))
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/g

const projects = dirs('projects'), packages = dirs('packages')

/** @type {{ id: string, check(): { file: string, line?: number, message: string }[] }[]} */
const RULES = [
  {
    id: 'boundaries',   // projects never reach into each other; packages are imported by name
    check() {
      const out = []
      for (const [kind, names] of [['projects', projects], ['packages', packages]]) for (const name of names) {
        const home = join(kind, name)
        for (const f of files(home)) codeLines(f).forEach((line, i) => {
          for (const [, spec] of line.matchAll(IMPORT)) {
            if (!spec.startsWith('.')) continue
            const to = relative(root, resolve(root, dirname(f), spec))
            if (to === home || to.startsWith(home + sep)) continue
            const [top, pkg, ...rest] = to.split(sep)
            out.push({ file: f, line: i + 1, message: `'${spec}' reaches outside ${home}/. ` + (top === 'packages'
              ? `Import it by name, '@lid/${pkg}${rest.length ? '/' + rest.join('/') : ''}', with "@lid/${pkg}": "file:../../packages/${pkg}" in ${home}/package.json.`
              : kind === 'projects' ? 'Projects never import from each other. Copy it, or move it into packages/ once two projects carry it (docs/patterns.md).' : 'A package imports only its own files and other @lid packages by name.') })
          }
        })
      }
      return out
    },
  },
  {
    id: 'hub-contract',   // what the hub needs from every project (scripts/build-projects.mjs, apps/hub)
    check() {
      const out = [], order = new Map()
      const snaps = exists('snapshots') ? readdirSync(join(root, 'snapshots')) : []
      for (const p of projects) {
        const at = `projects/${p}`
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p)) out.push({ file: at, message: `"${p}" is not a kebab-case slug. The folder name is the public URL /p/<slug>, so rename it.` })
        let hub = null
        try { hub = JSON.parse(read(`${at}/hub.json`)) } catch { out.push({ file: `${at}/hub.json`, message: 'Missing or not JSON. Copy templates/project/hub.json and fill it in.' }) }
        const FIELDS = { title: (v) => typeof v === 'string' && v.length > 0, year: Number.isInteger, tags: Array.isArray, mode: (v) => v === 'iframe' || v === 'module', build: (v) => typeof v === 'string', output: (v) => typeof v === 'string', entry: (v) => typeof v === 'string' }
        if (hub) for (const [k, ok] of Object.entries(FIELDS)) if (!ok(hub[k])) out.push({ file: `${at}/hub.json`, message: `"${k}" is missing or wrong (${JSON.stringify(hub[k])}). See templates/project/hub.json.` })
        const vite = ['vite.config.js', 'vite.config.ts', 'vite.config.mjs'].map((n) => `${at}/${n}`).find(exists)
        if (!vite) out.push({ file: at, message: 'No vite.config. The hub copies a static build, so copy templates/project/vite.config.ts.' })
        else if (!/\bbase\s*:\s*['"]\.\/['"]/.test(read(vite))) out.push({ file: vite, message: "Set base: './'. The hub serves the build from /p/<slug>/ inside an iframe, so every URL must be relative." })
        const mine = snaps.map((n) => n.match(new RegExp(`^(\\d\\d)_${p}_0([1-3])\\.webp$`))).filter(Boolean)
        const nn = new Set(mine.map((m) => m[1]))
        if (mine.length !== 3 || nn.size !== 1) out.push({ file: 'snapshots', message: `${p} needs exactly three snapshots NN_${p}_01..03.webp sharing one NN (1600x900 WebP q85, NN = the order the project was made). Found ${mine.length}.` })
        else { const n = [...nn][0]; if (order.has(n)) out.push({ file: 'snapshots', message: `${p} and ${order.get(n)} share the order number ${n}. Give ${p} the next free number.` }); order.set(n, p) }
        if (exists('README.md') && !read('README.md').includes(`](projects/${p})`)) out.push({ file: 'README.md', message: `The Projects table has no row for ${p}. Add | [${p}](projects/${p}) | what it is | stack |.` })
      }
      return out
    },
  },
  {
    id: 'seeded-sim',   // a world replays the same run from the same seed, so its tests are deterministic
    check() {
      const out = []
      const page = (f) => /(^|\/)(sound|index|main)\.js$/.test(f) || f.includes(`${sep}shell${sep}`)
      for (const dir of ['projects/rubber-duck-pool/src', 'packages/diorama']) for (const f of files(dir)) {
        if (page(f) || /\.test\./.test(f)) continue
        codeLines(f).forEach((line, i) => {
          const m = line.match(/\b(Math\.random|Date\.now)\b/)
          if (m) out.push({ file: f, line: i + 1, message: `${m[1]}() in simulation code. Take a seeded rng and the time from the caller (the world's R = rng(seed), the step's dt). ${m[1]} belongs in sound.js or the page module (index.js), which passes a seed in.` })
        })
      }
      return out
    },
  },
  {
    id: 'timing-budget',   // a wall-clock limit in a test goes through budget(), so a slower machine (CI) never turns it red
    check() {
      const out = []
      for (const dir of [...projects.map((p) => `projects/${p}`), ...packages.map((p) => `packages/${p}`)]) for (const f of files(dir, /\.test\.(m?js|ts)$/)) {
        codeLines(f).forEach((line, i) => {
          for (const m of line.matchAll(/\b((?:[\w]+\.)?(?:ms|\w*Ms))\s*<=?\s*([\d.]+)/g)) out.push({ file: f, line: i + 1, message: `${m[1]} < ${m[2]} is a wall-clock limit. Write ${m[1]} < budget(${m[2]}) (tests/budget.mjs): CI machines are slower, and there the limit is four times as long.` })
        })
      }
      return out
    },
  },
]

let breaches = 0
for (const rule of RULES) for (const b of rule.check()) {
  breaches++
  console.log(`${b.file}${b.line ? ':' + b.line : ''}  [${rule.id}] ${b.message}`)
}
console.log(breaches ? `\n${breaches} breach${breaches > 1 ? 'es' : ''} of the repo's rules (scripts/check.mjs)` : `repo rules hold: ${RULES.map((r) => r.id).join(', ')}`)
process.exitCode = breaches ? 1 : 0
