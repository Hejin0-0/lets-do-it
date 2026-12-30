// node tools/book/bake.mjs PAGE.js to=DIR [from=DIR] [name=value ...]: bundles PAGE.js, opens it in headless Chrome and
// saves what it sends (save(name, canvas)) into `to`; the pictures it reads are served from `from`. What it made:
//   paint.js      a picture as a pencil drawing and as a watercolour: public/sketch (sketch.sh), the finds and the
//                 places in public/book (list=[[name, "/picture.jpg", width, [crop x, y, w, h], no torn edge, line weight]]);
//                 the finds' pictures are the models by tools/resort/view.py
//   open-book.js  the open logbook with empty pages: public/book/open.webp
import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { createRequire } from 'node:module'
const P = resolve(import.meta.dirname, '../..'), require = createRequire(P + '/package.json'), { rolldown } = createRequire(require.resolve('vite'))('rolldown')
const [page, ...args] = process.argv.slice(2), here = import.meta.dirname
const opt = Object.fromEntries(args.map((a) => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)] })), from = resolve(opt.from ?? '.'), to = resolve(opt.to)
const bundle = await rolldown({ input: join(here, page), resolve: { modules: [P + '/node_modules'] }, transform: { define: { ARGS: JSON.stringify(opt) } }, logLevel: 'silent' })
const js = (await bundle.generate({ format: 'esm' })).output[0].code
const T = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const html = `<!doctype html><meta charset=utf-8><body style="margin:0"><script>window.save=async(n,c,q)=>{const b=await new Promise(r=>c.toBlob(r,/png$/.test(n)?'image/png':/webp$/.test(n)?'image/webp':'image/jpeg',q??.9));await fetch('/save/'+n,{method:'POST',body:b})};window.img=(s)=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(new Error('no '+s));i.src=s});window.addEventListener('error',e=>fetch('/fail',{method:'POST',body:e.message+' '+(e.error?.stack||'')}));window.addEventListener('unhandledrejection',e=>fetch('/fail',{method:'POST',body:String(e.reason?.stack||e.reason)}))</script><script type=module src=/page.js></script>`
let end; const over = new Promise((r) => { end = r })
const s = createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (q.method === 'POST') { const b = []; for await (const c of q) b.push(c); const d = Buffer.concat(b); if (u.startsWith('/save/')) { writeFileSync(join(to, u.slice(6)), d); console.log(u.slice(6), (d.length / 1024 | 0) + ' KB') } else if (u === '/log') console.log(String(d)); else if (u === '/fail') { console.log('FAIL', String(d).slice(0, 600)); end(1) } else end(0); return r.end() }
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(html); if (u === '/page.js') return r.writeHead(200, { 'content-type': 'text/javascript' }).end(js)
  const f = join(from, u); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }).end(readFileSync(f)) })
await new Promise((r) => s.listen(0, '127.0.0.1', r))
const prof = mkdtempSync(join(tmpdir(), 'bake-')), c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--user-data-dir=${prof}`, '--no-first-run', '--use-angle=metal', `http://127.0.0.1:${s.address().port}/`], { stdio: 'ignore' })
const code = await Promise.race([over, new Promise((r) => setTimeout(() => { console.log('TIMEOUT'); r(3) }, 90000))]); c.kill('SIGKILL'); s.close(); try { rmSync(prof, { recursive: true, force: true, maxRetries: 3 }) } catch {} process.exit(code)
