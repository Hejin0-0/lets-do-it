// probe.mjs — run index.html in real Chrome, report console errors + runtime stats + a screenshot.
// Zero dependencies: drives Chrome over CDP using Node 22's global WebSocket.
//
// usage: node tools/probe.mjs [--wait 6000] [--until "expr": then on till it holds, a minute at most] [--shot out.png] [--url file://...] [--eval "expr"]
//        [--w 1600] [--h 900] [--mobile] [--headful] [--webgpu] [--reduced-motion] [--serve dist --path '#11']
// --serve serves a built folder (a project's dist/) on a free local port for this run only, and --path is
// appended to its address. --webgpu turns WebGPU on (the Mac's GPU, headless). --mobile is a 390x844 phone.
// --shot's name says the format: .png, or .webp for a large detailed view (over 4 MB sent, Node drops the connection).
// --reduced-motion makes the page see prefers-reduced-motion: reduce from its first load.
// An --eval script can `await window.__input(steps)` for the browser's own input (see below).
// Exit code 1 when the page logs an error or throws, or the --eval script throws.

import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, extname } from 'node:path'

const argv = process.argv.slice(2)
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i === -1 ? d : argv[i + 1] }
const flag = (k) => argv.includes('--' + k)

const WAIT = +arg('wait', 6000)
const UNTIL = arg('until', '')
const MOBILE = flag('mobile')
const W = +arg('w', MOBILE ? 390 : 1600)
const H = +arg('h', MOBILE ? 844 : 900)
const SHOT = arg('shot', 'screenshots/probe.png')
const EVAL = arg('eval', 'JSON.stringify(window.__PROBE ? window.__PROBE() : null)')
const SERVE = arg('serve', null)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' }
const server = SERVE && createServer((q, r) => {
  let p = join(resolve(SERVE), decodeURIComponent(q.url.split(/[?#]/)[0]))
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html')
  if (!p.startsWith(resolve(SERVE)) || !existsSync(p)) { r.writeHead(q.url === '/favicon.ico' ? 204 : 404); r.end(); return }   // (a missing favicon is the browser's ask, not the page's error)
  r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(readFileSync(p))
})
if (server) await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const URL_ = server ? `http://127.0.0.1:${server.address().port}/${arg('path', '')}` : arg('url', 'file://' + resolve('index.html'))

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
].find(existsSync)
if (!CHROME) { console.error('no Chrome found'); process.exit(2) }

const profile = mkdtempSync(join(tmpdir(), 'probe-'))
const chrome = spawn(CHROME, [
  flag('headful') ? '--no-first-run' : '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--allow-file-access-from-files',
  '--enable-unsafe-swiftshader',        // permit software WebGL when there is no GPU
  '--use-angle=default',
  '--hide-scrollbars', '--mute-audio',
  ...(flag('webgpu') ? ['--enable-unsafe-webgpu', '--enable-gpu'] : []),
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] })

const wsUrl = await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('timed out waiting for DevTools port')), 20000)
  let buf = ''
  chrome.stderr.on('data', (d) => {
    buf += d
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
    if (m) { clearTimeout(t); res(m[1]) }
  })
  chrome.on('exit', (c) => { clearTimeout(t); rej(new Error('chrome exited early, code ' + c)) })
})

// --- minimal CDP client -------------------------------------------------
const ws = new WebSocket(wsUrl)
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
ws.onclose = (e) => { console.error(`probe: Chrome's connection closed before the end (${e.code} ${e.reason || 'a picture over 4 MB? give --shot a .webp name'})`); chrome.kill('SIGKILL'); process.exit(1) }   // or what waits for an answer waits for ever
let seq = 0
const pending = new Map()
const events = []
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id); pending.delete(msg.id)
    msg.error ? rej(new Error(msg.error.message)) : res(msg.result)
  } else if (msg.method) events.push(msg)
}
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id = ++seq
    pending.set(id, { res, rej })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

// attach to a page target
const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
const S = (m, p) => send(m, p, sessionId)

const logs = []
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.sessionId !== sessionId) return
  if (m.method === 'Runtime.consoleAPICalled') {
    logs.push({ kind: m.params.type, text: m.params.args.map(a => a.value ?? a.description ?? a.type).join(' ') })
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails
    logs.push({ kind: 'exception', text: (d.exception?.description || d.text) + (d.url ? ` @${d.url}:${d.lineNumber}` : '') })
  } else if (m.method === 'Log.entryAdded') {
    logs.push({ kind: m.params.entry.level, text: m.params.entry.text + (m.params.entry.url ? ` <${m.params.entry.url}>` : '') })
  }
})

await S('Runtime.enable'); await S('Log.enable'); await S('Page.enable')
await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: MOBILE ? 2 : 1, mobile: MOBILE })
if (MOBILE) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
if (flag('reduced-motion')) await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })

// --- real input for an --eval script: `await window.__input(steps)` sends each step as the browser's own input (CDP
// Input.*), which the page's dispatchEvent cannot be: Tab moves focus, Enter and Space press the focused button, a tap is
// a touch. Steps: { key: 'Tab', shift } (down and up), { down: 'w', repeat } (repeat: the key's auto-repeat), { up: 'w' }, { click: [x, y] }, { tap: [x, y] },
// { drag: [x0, y0, x1, y1], button } (button: 'left' by default, or 'right' or 'middle'), { swipe: [x0, y0, x1, y1] } (a drag by a finger).
const KEYS = { Tab: [9, 'Tab'], Enter: [13, 'Enter', '\r'], Escape: [27, 'Escape'], ' ': [32, 'Space', ' '], ArrowLeft: [37, 'ArrowLeft'], ArrowUp: [38, 'ArrowUp'], ArrowRight: [39, 'ArrowRight'], ArrowDown: [40, 'ArrowDown'], PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], End: [35, 'End'], Home: [36, 'Home'] }
const keyOf = (k) => KEYS[k] || [k.toUpperCase().charCodeAt(0), 'Key' + k.toUpperCase(), k]
const key = (type, k, shift, repeat) => { const [vk, code, text] = keyOf(k); return S('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers: shift ? 8 : 0, autoRepeat: !!repeat, ...(type === 'keyDown' && text ? { text } : {}) }) }
async function input(step) {
  if (step.key) { await key('keyDown', step.key, step.shift); await key('keyUp', step.key, step.shift) }
  else if (step.down) await key('keyDown', step.down, false, step.repeat)
  else if (step.up) await key('keyUp', step.up)
  else if (step.click) for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await S('Input.dispatchMouseEvent', { type, x: step.click[0], y: step.click[1], button: 'left', clickCount: 1 })
  else if (step.drag) {
    const [x0, y0, x1, y1] = step.drag, button = step.button || 'left', buttons = { left: 1, right: 2, middle: 4 }[button]
    await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 })
    await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button, buttons, clickCount: 1 })
    for (let i = 1; i <= 8; i++) await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8, button, buttons })
    await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button, buttons: 0, clickCount: 1 })
  }
  else if (step.swipe) {
    const [x0, y0, x1, y1] = step.swipe, touch = (type, ...touchPoints) => S('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', { x: x0, y: y0 })
    for (let i = 1; i <= 8; i++) await touch('touchMove', { x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 })
    await touch('touchEnd')
  }
  else if (step.tap) { await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: step.tap[0], y: step.tap[1] }] }); await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
}
await S('Runtime.addBinding', { name: '__probeInput' })
await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__input = (steps) => new Promise((done) => { const id = (window.__inputN = (window.__inputN || 0) + 1); (window.__inputDone ||= {})[id] = done; __probeInput(JSON.stringify({ id, steps })) })' })
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data)
  if (m.sessionId !== sessionId || m.method !== 'Runtime.bindingCalled' || m.params.name !== '__probeInput') return
  const { id, steps } = JSON.parse(m.params.payload)
  for (const step of steps) await input(step)
  await S('Runtime.evaluate', { expression: `window.__inputDone[${id}]()` })
})

const t0 = Date.now()
await S('Page.navigate', { url: URL_ })
await new Promise(r => setTimeout(r, WAIT))
if (UNTIL) for (const end = Date.now() + 60000; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if ((await S('Runtime.evaluate', { expression: `!!(${UNTIL})`, returnByValue: true })).result.value) break

let stats = null, evalErr = null
try {
  const r = await S('Runtime.evaluate', { expression: EVAL, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) evalErr = r.exceptionDetails.exception?.description || r.exceptionDetails.text
  else stats = r.result.value
} catch (e) { evalErr = String(e) }

try {
  const { data } = await S('Page.captureScreenshot', SHOT.endsWith('.webp') ? { format: 'webp', quality: 100 } : { format: 'png' })
  writeFileSync(SHOT, Buffer.from(data, 'base64'))
} catch (e) { logs.push({ kind: 'error', text: 'screenshot failed: ' + e.message }) }

// --- report -------------------------------------------------------------
const bad = logs.filter(l => l.kind === 'exception' || l.kind === 'error')
const warns = logs.filter(l => l.kind === 'warning')
console.log(`--- probe ${URL_}`)
console.log(`elapsed ${Date.now() - t0}ms  waited ${WAIT}ms  viewport ${W}x${H}  shot ${SHOT}`)
console.log(`\nERRORS (${bad.length}):`)
for (const l of bad.slice(0, 40)) console.log('  ✖ ' + l.text.split('\n').slice(0, 6).join('\n    '))
console.log(`\nWARNINGS (${warns.length}):`)
for (const l of warns.slice(0, 15)) console.log('  ! ' + l.text.slice(0, 300))
const notes = logs.filter(l => l.kind === 'log' || l.kind === 'info')
if (notes.length) { console.log(`\nLOG (${notes.length}):`); for (const l of notes.slice(0, 25)) console.log('  · ' + l.text.slice(0, 300)) }
console.log('\nPROBE STATS:'); console.log(typeof stats === 'string' ? stats : JSON.stringify(stats))
if (evalErr) console.log('probe eval error: ' + evalErr)

ws.onclose = null; ws.close(); chrome.kill('SIGKILL'); server?.close()
process.exit(bad.length || evalErr ? 1 : 0)
