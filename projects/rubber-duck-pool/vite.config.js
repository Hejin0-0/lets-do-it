import { defineConfig } from 'vite';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { weave } from './src/pool/weave.js';
import { RESORT_SHAPES } from './src/pool/resort-shapes.js';
import { DUCK_SHAPE } from './src/pool/duck-shape.js';

// The meshes (39 MB) go out woven (weave.js) and gzipped, a fifth of that: hosts do not compress application/octet-stream.
// The page knows a file that comes so by its length; the dev server and the tests read them as they are.
const sum = (a) => a.reduce((x, y) => x + y, 0);
const MESHES = { 'props/resort.bin': { ...RESORT_SHAPES, stride: 20 }, 'flock/flock.bin': { stride: DUCK_SHAPE.stride, vertices: sum(DUCK_SHAPE.vertices), indices: sum(DUCK_SHAPE.indices) } };
function packMeshes() {
  let dir, written = false;
  return {
    name: 'pack-meshes', apply: 'build',
    configResolved: (c) => { dir = resolve(c.root, c.build.outDir); },
    writeBundle: () => { written = true; },
    closeBundle() {
      if (!written) return; // the build failed: what is there is the last one, packed already
      for (const f of ['props', 'flock'].flatMap((d) => readdirSync(resolve(dir, d)).filter((n) => n.endsWith('.bin')).map((n) => `${d}/${n}`))) {
        const raw = readFileSync(resolve(dir, f)), bytes = MESHES[f] ? weave(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), MESHES[f]) : raw;
        writeFileSync(resolve(dir, f), gzipSync(bytes, { level: 9 }));
      }
    },
  };
}

// base './': the hub serves the build from /p/<slug>/ inside an iframe.
export default defineConfig({
  base: './',
  plugins: [packMeshes()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        sanctuary: resolve(import.meta.dirname, 'sanctuary.html'),
        afterhours: resolve(import.meta.dirname, 'afterhours.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/')) return 'three-addons';
          if (id.includes('node_modules/three/build/three.webgpu') || id.includes('node_modules/three/build/three.tsl')) return 'three-webgpu';
          if (id.includes('node_modules/three/build/three.core')) return 'three-core';
          if (id.includes('node_modules/three/build/')) return 'three-webgl';
          if (id.includes('/src/sanctuary/watercolor/')) return 'watercolor';
        },
      },
    },
  },
});
