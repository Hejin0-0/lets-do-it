"""The sky's clouds, heaped up here out of rounded puffs and shaded six times each, lit from the right, the left, above,
below, the front and behind. The page lights them again from those six by where its sun stands (renderer.js clouds), so
one set does for noon, dusk and night. (Shaded here, not by Cycles: along a grid's own axes the light through a cloud is
a running sum. Blender only brings the numpy and writes the pictures.)

  Blender -b --factory-startup -P tools/resort/clouds.py -- OUT_DIR [name ...] [--scale 1]
Then tools/book/clouds.js packs OUT_DIR/*.png into public/sky/clouds.webp.
"""
import bpy, math, os, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SCALE = float(args.pop(args.index('--scale') + 1)) if '--scale' in args else 1.0
args = [a for a in args if a != '--scale']
OUT, ONLY = args[0], args[1:]

# name: seed, width : height (the frame is 2 wide, 1 high), its heaps (x, radius, height), how ragged, how thick, pixels across
CLOUDS = {
    'tower':  (11, [(-.52, .20, .10), (-.22, .30, .22), (.10, .36, .30), (.40, .26, .16), (.66, .16, .06)], .9, 1.0, 1024),
    'heap':   (23, [(-.70, .15, .04), (-.42, .25, .12), (-.10, .27, .20), (.20, .31, .15), (.52, .22, .10), (.76, .12, .03)], 1.0, 1.0, 1024),
    'bank':   (37, [(-.78, .13, .02), (-.55, .20, .06), (-.28, .23, .12), (.02, .21, .07), (.28, .25, .13), (.56, .19, .05), (.79, .12, .02)], 1.1, .9, 1024),
    'anvil':  (41, [(-.60, .17, .05), (-.34, .22, .14), (-.05, .33, .20), (.26, .22, .26), (.50, .19, .08), (.70, .12, .03)], 1.0, 1.0, 1024),
    'puff':   (53, [(-.34, .17, .03), (-.05, .26, .08), (.27, .20, .04)], 1.0, .9, 512),
    'pair':   (61, [(-.52, .15, .03), (-.28, .21, .07), (.26, .13, .02), (.47, .18, .05)], 1.2, .8, 512),
    'scrap':  (71, [(-.44, .10, .02), (-.18, .15, .03), (.12, .13, .02), (.40, .09, .01)], 1.7, .55, 512),
    'streak': (83, [(-.80, .05, .0), (-.62, .08, .0), (-.42, .10, .01), (-.20, .12, .02), (.02, .10, .01), (.22, .12, .02), (.44, .10, .01), (.64, .07, .0), (.82, .05, .0)], 1.8, .45, 512),
}
BASE = 0.16   # the flat foot, up from the frame's bottom
DEEP = 0.36   # half how deep a cloud may be, front to back
TILT = math.tan(math.radians(6))   # seen from a little below

def lattice(rng, shape, cells):
    """Smooth noise, 0..1, on a grid: a random lattice with so many cells across the frame's width."""
    nx, ny, nz = shape; L = rng.random([int(cells * s / nx) + 3 for s in shape]).astype(np.float32)
    out = L
    for axis, n in enumerate(shape):
        t = np.arange(n, dtype=np.float32) * cells / nx; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f)
        f = f.reshape([-1 if a == axis else 1 for a in range(3)])
        out = np.take(out, i, axis) * (1 - f) + np.take(out, i + 1, axis) * f
    return out


def puffs(rng, heaps, ragged):
    """Heaps on heaps: each ball carries smaller ones over its upper side, three times over."""
    out = []
    def grow(c, r, depth):
        out.append((c, r))
        if depth == 0 or r < 0.02: return
        for _ in range([0, 7, 9, 11][depth]):
            a, up = rng.uniform(0, 2 * math.pi), rng.uniform(-0.15, 1.0)
            s = math.sqrt(1 - up * up); d = np.array([math.cos(a) * s, math.sin(a) * s, up])
            grow(c + d * r * rng.uniform(.72, .95), r * rng.uniform(.30, .52), depth - 1)
    for x, r, h in heaps:
        grow(np.array([x, rng.uniform(-.08, .08), BASE + h + r * .35]), r * .82, 3)
        for _ in range(3): grow(np.array([x + rng.uniform(-.10, .10), rng.uniform(-.14, .14), BASE + rng.uniform(.0, h + .02) + r * .2]), r * rng.uniform(.45, .65), 2)
    for (x0, r0, _), (x1, r1, _) in zip(heaps, heaps[1:]):   # one low foot under them all, no sky between the heaps
        r = min(r0, r1) * .75
        for k in (.3, .5, .7): grow(np.array([x0 + (x1 - x0) * k, rng.uniform(-.05, .05), BASE + r * rng.uniform(.3, .6)]), r, 1)
    return out


def density(seed, heaps, ragged, thick, width):
    """The cloud on a grid (x right, y away, z up), a voxel a pixel, and that voxel's size."""
    rng = np.random.default_rng(seed); n = int(width * SCALE); h = 2 / n; shape = (n, int(2 * DEEP / h), n // 2)
    X = ((np.arange(n) + .5) * h - 1).astype(np.float32); Y = ((np.arange(shape[1]) + .5) * h - DEEP).astype(np.float32); Z = ((np.arange(shape[2]) + .5) * h).astype(np.float32)
    D = np.full(shape, .3, np.float32); low = (-1, -DEEP, 0)
    for c, r in puffs(rng, heaps, ragged):
        c = np.array([c[0] * .86, c[1], BASE + (c[2] - BASE) * .90 - c[1] * TILT]); r = r * .90; m = r + .08   # (clear of the frame on every side)
        s = tuple(slice(max(0, int((c[a] - m - low[a]) / h)), max(0, min(shape[a], int((c[a] + m - low[a]) / h) + 2))) for a in range(3))
        if any(q.start >= q.stop for q in s): continue
        d = np.sqrt((X[s[0]][:, None, None] - c[0]) ** 2 + (Y[s[1]][None, :, None] - c[1]) ** 2 + (Z[s[2]][None, None, :] - c[2]) ** 2) - r
        a, k = D[s], .012; t = np.clip(.5 + .5 * (a - d) / k, 0, 1); D[s] = a * (1 - t) + d * t - k * t * (1 - t)
    for w, c in ((.50, 24), (.28, 52), (.22, 120)): D += .040 * ragged * w * (np.abs(2 * lattice(rng, shape, c) - 1) - .42)   # billows: creases between rounds
    slow = lattice(rng, shape, 7); D += .030 * ragged * (slow - .5)
    # its underside is level only from far off: it sags in bellies, lifts toward its ends, and frays into mist
    ends = np.clip((np.abs(X) - .35) / .55, 0, 1)[:, None, None] ** 2
    foot = BASE - Y[None, :, None] * TILT + .115 * (lattice(rng, (n, shape[1], 2), 6)[:, :, :1] - .5) + .060 * (np.abs(2 * lattice(rng, (n, shape[1], 2), 15)[:, :, :1] - 1) - .5) + .022 * (np.abs(2 * lattice(rng, (n, shape[1], 2), 38)[:, :, :1] - 1) - .5) + .10 * ends
    cut = (foot - Z[None, None, :]) * .8; t = np.clip(.5 + .5 * (cut - D) / .085, 0, 1); D = D * (1 - t) + cut * t + .085 * t * (1 - t); del cut, t
    soft = .014 + .050 * np.clip((slow - .42) * 2.2, 0, 1) * min(ragged, 1.6)   # crisp heads, here and there an edge gone to mist
    soft = soft + .045 * np.clip((BASE + .16 - Z[None, None, :]) / .22, 0, 1) * (.4 + 1.2 * slow)
    edge = np.minimum(np.minimum(X + 1, 1 - X)[:, None, None], (1 - Z)[None, None, :]) / .03
    return np.clip(-D / soft, 0, 1) * np.clip(edge, 0, 1) * thick, h


SIDES = {'right': (0, -1), 'left': (0, 1), 'top': (2, -1), 'under': (2, 1), 'front': (1, 1), 'back': (1, -1)}   # the axis its light runs along, and which way


def shade(name):
    seed, heaps, ragged, thick, width = CLOUDS[name]
    S, h = density(seed, heaps, ragged, thick, width); S *= 30 * h   # how much light a voxel stops
    through = np.cumsum(S, 1); alpha = 1 - np.exp(-through[:, -1])
    seen = np.exp(-(through - S)) * (1 - np.exp(-S)); del through   # how much of each voxel the eye gets
    out = {}
    for side, (axis, way) in SIDES.items():
        T = np.cumsum(S if way > 0 else np.flip(S, axis), axis); T = T if way > 0 else np.flip(T, axis)
        # light scattered on and on goes deeper and comes out softer: each round half as strong, its cloud half as thick
        L = sum(.62 ** k * np.exp(-T * .38 ** k) for k in range(5)) / sum(.62 ** k for k in range(5))
        lit = (seen * L).sum(1)
        out[side] = lit if side == 'back' else alpha * (1 - np.exp(-1.9 * lit / np.maximum(alpha, 1e-4))) / (1 - math.exp(-1.9))   # a thick white body as bright as its thin rim, but for light from behind
    return out, alpha


def save(path, rgb, alpha):
    w, h = alpha.shape; px = np.zeros((h, w, 4), np.float32)
    for k in range(3): px[..., k] = np.clip(rgb[k] / np.maximum(alpha, 1e-3), 0, 1).T
    px[..., 3] = alpha.T
    im = bpy.data.images.new('c', w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(px.ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)


for name in ONLY or CLOUDS:
    s, alpha = shade(name)
    save(os.path.join(OUT, name + '-a.png'), (s['right'], s['left'], s['top']), alpha)      # straight colour: the page multiplies it by its alpha
    save(os.path.join(OUT, name + '-b.png'), (s['under'], s['front'], s['back']), alpha)
    print('CLOUD', name, alpha.shape, [f'{k} {v.max():.2f}' for k, v in s.items()])
