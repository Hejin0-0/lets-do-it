// The clouds' renders (tools/resort/clouds.py) packed into the sky's two pictures:
//   node tools/book/bake.mjs clouds.js from=RENDERS to=public/sky
import { ATLAS, CELLS } from '../../src/pool/clouds.js'
for (const k of ['a', 'b']) {
  const c = Object.assign(document.createElement('canvas'), { width: ATLAS[0], height: ATLAS[1] }), x = c.getContext('2d')
  for (const [name, [X, Y, W]] of Object.entries(CELLS)) { const im = new Image(); im.src = `/${name}-${k}.png`; await im.decode(); x.drawImage(im, X, Y, W, W / 2) }
  await save(`clouds-${k}.webp`, c, .9)
}
await fetch('/done', { method: 'POST' })
