#!/bin/sh
# The four pictures of the loading page (public/sketch, src/pool/sketch.js): the game's own opening views, wide and tall,
# from the title and through a portal, drawn in pencil and in watercolour. Run it again when the opening view changes.
set -eu
cd "$(dirname "$0")/../.."
views=$(mktemp -d)
npm run build
gone="(async () => { while (document.querySelector('#sketch')) await new Promise((r) => setTimeout(r, 200)); await new Promise((r) => setTimeout(r, 2500)); })()"   # the picture drawn while loading is off the page
shot() { node ../../packages/dev-kit/probe.mjs --serve dist --webgpu --wait 3000 --w "$2" --h "$3" --path "$4" --shot "$views/$1.webp" --eval "$gone" > /dev/null; }
shot wide 2200 1000 '' & shot door-wide 2200 1000 '?hour=15.09' & wait
shot tall 1240 1796 '' & shot door-tall 1240 1796 '?hour=15.09' & wait
for k in wide tall door-wide door-tall; do test -s "$views/$k.webp"; done
node tools/book/bake.mjs paint.js from="$views" to=public/sketch white=1 \
  'list=[["wide","/wide.webp",2200],["tall","/tall.webp",1240],["door-wide","/door-wide.webp",2200],["door-tall","/door-tall.webp",1240]]'
