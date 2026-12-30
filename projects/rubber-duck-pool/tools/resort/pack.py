"""The built models (build.py's folder) as the page reads them: public/props/resort.bin, 20 bytes a vertex (decodeProps in
src/pool/props.js), and its table src/pool/resort-shapes.js. Blender -b --factory-startup -P tools/resort/pack.py -- DIR"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, kit
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HARD = (kit.WOOD, kit.METAL, kit.PLASTIC, kit.PLASTER, kit.BRASS, kit.WOODX, kit.WOODZ, kit.CAST)   # what wears and gathers dirt (weather, renderer.js)
def hollows(P, N, K, I, rays=16):
    """How closed in each hard vertex is within a hand's breadth, 0 to 1: where dirt gathers and no hand rubs it off."""
    out = np.zeros(len(P)); hard = np.isin(K, HARD)
    if not hard.any(): return out
    reach = float(np.clip(np.linalg.norm(P.max(0) - P.min(0)) * .05, .008, .07)); eps = reach * .02; ga = math.pi * (3 - math.sqrt(5)); r = np.sqrt((np.arange(rays) + .5) / rays); t = np.arange(rays) * ga
    ds = np.stack([r * np.cos(t), r * np.sin(t), np.sqrt(1 - r * r)], 1); tree = BVHTree.FromPolygons([Vector(p) for p in P], I.tolist(), all_triangles=True, epsilon=0.0); seen = {}
    def shut(p, n):
        key = (*np.round(p, 4), *np.round(n, 1))
        if key not in seen:
            M = kit.frame(n); o = Vector(p + n * eps); s = 0.0
            for d in ds[:, :1] * M[:, 0] + ds[:, 1:2] * M[:, 2] + ds[:, 2:] * M[:, 1]:
                h = tree.ray_cast(o, Vector(d), reach)[3]
                if h is not None: s += 1 - h / reach
            seen[key] = s / rays
        return seen[key]
    for i in np.flatnonzero(hard): out[i] = shut(P[i], N[i])
    # a long face has corners only: what is shut in at its ends would dirty the whole of it, so those of its ends count for less
    E = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); E = np.unique(np.sort(E, 1), axis=0); far = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) > reach * 2; less = np.ones(len(P))
    for a, b in E[far & (out[E].max(1) > .12)]:
        n = N[a] + N[b]; l = np.linalg.norm(n)
        if l > .5 and (out[a] + out[b]) / 2 - shut((P[a] + P[b]) / 2, n / l) > .1: less[a] = less[b] = .3
    return np.clip(out * less * 1.7, 0, 1)
src = sys.argv[sys.argv.index('--') + 1]; root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); vs, ix, models, nv, ni = [], [], {}, 0, 0
for f in sorted(os.listdir(src)):
    d = kit.load(os.path.join(src, f)); P, N, C, K, I = d['P'], d['N'], d['C'], d['K'], d['I'].astype('<u4'); a = np.zeros(len(P), dtype=[('p', '<f4', 3), ('n', 'i1', 3), ('k', 'u1'), ('c', 'u1', 3), ('_', 'u1')])
    a['p'], a['n'], a['k'] = P, np.clip(np.round(N * 127), -127, 127), K;
    if not f.startswith(('collectible', 'hat_')): a['_'] = np.round(np.where(K == kit.LEAF, d['U'] / 32, hollows(P, N, K, d['I'])) * 255)   # (a leaf's: its veins)
    a['c'] = np.clip(np.round(np.where(C <= .0031308, C * 12.92, 1.055 * np.maximum(C, 1e-9) ** (1 / 2.4) - .055) * 255), 0, 255)
    m = models[f[:-4]] = dict(vertex=nv, vertices=len(P), index=ni, indices=I.size, bounds=[[round(float(v), 4) for v in g] for g in (P.min(0), P.max(0))])
    if f.startswith('palm') and f != 'palmring.npz':   # its fronds' lowest tip, and the farthest out from its middle (props.js: what the sea chair looks past)
        L = P[K == 5]; c = (P.min(0) + P.max(0)) / 2; m['fronds'] = dict(low=round(float(L[:, 1].min()), 4), reach=round(float(np.hypot(L[:, 0] - c[0], L[:, 2] - c[2]).max()), 4))
    vs.append(a.tobytes()); ix.append(I.tobytes()); nv += len(P); ni += I.size
open(os.path.join(root, 'public/props/resort.bin'), 'wb').write(b''.join(vs + ix))
open(os.path.join(root, 'src/pool/resort-shapes.js'), 'w').write('// The resort\'s models in public/props/resort.bin (tools/resort: npm run assets:resort)\nexport const RESORT_SHAPES = ' + json.dumps(dict(vertices=nv, indices=ni, models=models), indent=2) + ';\n')
print('PACK', len(models), 'models', nv, 'vertices', ni // 3, 'triangles')
