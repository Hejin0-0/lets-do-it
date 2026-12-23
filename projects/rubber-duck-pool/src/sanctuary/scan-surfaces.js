import * as THREE from 'three';

// CC0 scans over the GLBs' near-blank surfaces (sources in THIRD_PARTY.md). `mean` is a scan's average linear colour:
// dividing a surface's `tone` by it keeps the sanctuary's palette, so the scan adds grain and relief, not its own hue.
const SCANS = {
  'stone-blocks': { mean: [0.2053, 0.1924, 0.1629] },
  'stone-plain': { mean: [0.0820, 0.0798, 0.0663] },
  'wood-grain': { mean: [0.0542, 0.0350, 0.0279] },
  soil: { mean: [0.1335, 0.0947, 0.0354] },
  terracotta: { mean: [0.2989, 0.1393, 0.0848] },
};
/** Scans that finishes.js lays on what the page builds itself: slope and roughness share one picture, `-relief`. */
const BUILT = { limestone: 1, ironpaint: 1, boulder: 1, bark: 1 };

// First match wins. `repeat` is scan tiles per UV unit (about 2.2 m on the architecture).
export const SURFACES = [
  { chunks: ['core'], match: 'M_Basalt_PBR__CE_terraces', scan: 'stone-blocks', tone: [0.040, 0.047, 0.050], repeat: 0.9, relief: 1.0 },
  { chunks: ['core', 'onsen'], match: 'M_Basalt_PBR', scan: 'stone-plain', tone: [0.036, 0.043, 0.046], repeat: 0.8, relief: 0.9 },
  { chunks: ['core'], match: 'M_Stone_Coping', scan: 'stone-plain', tone: [0.055, 0.057, 0.048], repeat: 1.0, relief: 0.9 },
  { chunks: ['onsen', 'book'], match: 'M_AAA_Keyaki_Dark', scan: 'wood-grain', tone: [0.0668, 0.0221, 0.0068], repeat: 1.2, relief: 0.8 },
  { chunks: ['onsen', 'book', 'stations'], match: 'M_AAA_Hinoki_Warm', scan: 'wood-grain', tone: [0.1175, 0.0361, 0.0093], repeat: 1.2, relief: 0.8 },
  { chunks: ['core'], match: 'M_Rich_Soil', scan: 'soil', tone: [0.050, 0.035, 0.013], repeat: 0.9, relief: 1.0 },
  { chunks: ['core'], match: 'M_Terracotta', scan: 'terracotta', repeat: 1.0, relief: 0.8 },
];

export const scansFor = (chunk) => [...new Set([...SURFACES.filter((s) => s.chunks.includes(chunk)).map((s) => s.scan), ...(chunk === 'core' ? [...Object.keys(BUILT), 'wood-grain'] : [])])];

/** Lays the loaded scans over a chunk's materials, before they are stylized. A surface whose scan is missing stays as authored. */
export function applyScans(root, scans) {
  const done = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    for (const m of [obj.material].flat()) {
      if (!m || done.has(m)) continue;
      const surface = SURFACES.find((s) => m.name.startsWith(s.match));
      const scan = surface && scans[surface.scan];
      if (!scan) continue;
      done.add(m);
      const lay = (tex) => {
        const t = tex.clone();
        t.repeat.setScalar(surface.repeat);
        return t;
      };
      const tone = surface.tone ?? m.color.toArray();
      m.color.setRGB(...tone.map((c, i) => c / SCANS[surface.scan].mean[i]));
      m.map = lay(scan.color);
      m.normalMap = lay(scan.normal);
      m.normalScale.setScalar(surface.relief);
    }
  });
  return done.size;
}

/** Loads a chunk's scans. Never rejects, and gives up after `timeoutMs`, so a lost texture cannot hold the scene back. */
export function createScanLoader(assetUrl, { loader = new THREE.TextureLoader(), timeoutMs = 6000 } = {}) {
  const cache = new Map();
  const texture = async (name, map) => {
    const t = await loader.loadAsync(assetUrl(`sanctuary/scans/${name}-${map}.webp`));
    if (map === 'color') t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const scan = (name) => {
    if (!cache.has(name)) {
      let timer;
      const late = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, null); });
      const both = Promise.all([texture(name, 'color'), texture(name, BUILT[name] ? 'relief' : 'normal')]).then(
        ([color, normal]) => ({ color, normal }),
        (err) => (console.warn(`Sanctuary scan "${name}" did not load:`, err), null),
      );
      cache.set(name, Promise.race([both, late]).finally(() => clearTimeout(timer)));
    }
    return cache.get(name);
  };
  return async (chunk) => {
    const names = scansFor(chunk);
    const got = await Promise.all(names.map(scan));
    return Object.fromEntries(names.map((n, i) => [n, got[i]]));
  };
}
