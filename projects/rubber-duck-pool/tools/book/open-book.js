// The open logbook, seen from above, with nothing on its pages: the page's own shading stays under whatever is drawn on it.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const W = 2000, H = 1360, r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping
const s = new T.Scene(), cam = new T.PerspectiveCamera(17.4, W / H, .1, 50); cam.position.set(0, 9.2, .9); cam.lookAt(0, 0, .02)
s.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .10
let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
const tex = (w, h, f, srgb = true) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; return t }
const weave = tex(256, 256, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 4) for (let j = 0; j < 256; j += 4) { const v = 96 + 90 * rnd() + ((i / 4 + j / 4) % 2 ? 26 : -26); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 4, 4) } }, false); weave.repeat.set(16, 11)
const paper = tex(1024, 1024, (x, w, h) => { x.fillStyle = '#f7f1e3'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const a = rnd(); x.fillStyle = a < .5 ? `rgba(120,98,60,${.02 + .035 * rnd()})` : `rgba(255,255,250,${.05 + .10 * rnd()})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 1.5) } })
const cloth = new T.MeshStandardMaterial({ color: '#1c6a70', roughness: .92, bumpMap: weave, bumpScale: 1.4 }), page = new T.MeshStandardMaterial({ map: paper, roughness: .96, side: T.DoubleSide })
const add = (g, m, p = [0, 0, 0], q = [0, 0, 0]) => { const o = new T.Mesh(g, m); o.position.set(...p); o.rotation.set(...q); o.castShadow = o.receiveShadow = true; s.add(o); return o }
const PW = 1.62, PH = 2.02 // one page
for (const e of [-1, 1]) add(new RoundedBoxGeometry(PW + .10, .05, PH + .14, 4, .022), cloth, [e * (PW / 2 + .085), .025, 0])
add(new RoundedBoxGeometry(.16, .034, PH + .14, 4, .016), cloth, [0, .018, 0])
const rise = (u, k) => .05 + k * (1 - Math.exp(-u * 11)) * (1 - .42 * u * u) // a page climbs out of the fold, then lies down toward its edge
const sheet = (e, k, w, h, dz = 0, yaw = 0) => { const n = 60, m = 8, P = [], U = [], I = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = (i / n) ** 1.5; P.push(e * (u * w + .004), rise(u, k), (j / m - .5) * h + dz); U.push(u, 1 - j / m); if (i < n && j < m) { const q = j * (n + 1) + i; I.push(...(e > 0 ? [q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2] : [q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1])) } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return add(g, page, [0, 0, 0], [0, yaw, 0]) }
for (const e of [-1, 1]) for (let i = 0; i < 22; i++) sheet(e, .03 + i * .0085, PW + .0034 * (21 - i) + .004 * rnd(), PH - .004 * rnd(), .006 * (rnd() - .5), .0022 * (rnd() - .5))
const rib = new T.Shape(); rib.moveTo(-.032, 0); rib.lineTo(.032, 0); rib.lineTo(.036, -.30); rib.lineTo(0, -.265); rib.lineTo(-.030, -.30); rib.closePath(); add(new T.ShapeGeometry(rib), new T.MeshStandardMaterial({ color: '#eeb422', roughness: .55, side: T.DoubleSide }), [.05, .062, PH / 2 - .02], [-Math.PI / 2 + .05, 0, .10])
const floor = add(new T.PlaneGeometry(12, 12), new T.ShadowMaterial({ opacity: .5, color: '#03181c' }), [0, 0, 0], [-Math.PI / 2, 0, 0]); floor.castShadow = false
s.add(new T.HemisphereLight('#f2f4ff', '#cdbb94', 1.75)); const sun = new T.DirectionalLight('#ffedcf', 1.75); sun.position.set(-4.4, 3.9, -2.2); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 7; sun.shadow.bias = -.0005; sun.shadow.normalBias = .006; s.add(sun)
r.setClearColor(0, 0); r.render(s, cam); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); c.getContext('2d').drawImage(r.domElement, 0, 0); await save('open.webp', c, .9)
const px = (x, z) => { const p = new T.Vector3(x, .15, z).project(cam); return [+((p.x + 1) / 2).toFixed(4), +((1 - p.y) / 2).toFixed(4)] }
await fetch('/log', { method: 'POST', body: JSON.stringify({ L: [px(-PW, -PH / 2), px(0, PH / 2)], R: [px(0, -PH / 2), px(PW, PH / 2)] }) }); await fetch('/done', { method: 'POST' })
