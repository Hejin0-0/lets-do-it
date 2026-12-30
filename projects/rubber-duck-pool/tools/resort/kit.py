"""The mesh kit the resort's models are built with (tools/resort/build.py): soft, rounded shapes in the page's own axes
(x right, y up, z toward you; one unit is two metres), a colour and a kind of surface (renderer.js fsProp) for every
face, shade baked into the vertices, and the files the page reads. Nothing here is random: a caller passes its seed."""
import json, math, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TAU = math.pi * 2
VINYL, WOOD, METAL, CLOTH, PLASTIC, LEAF, PLASTER, TINT, STONE, LAMP, WATER, PAINT = range(12)
ACRYLIC, BRASS, WOODX, WOODZ = 13, 17, 18, 19   # wood's grain runs up y; WOODX and WOODZ along x and z
CAST = 23   # cast iron under dark bronze paint: the lamps
PALM_BARK = 24

def lin(h):
    if not isinstance(h, str): return np.array(h, float)
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# the sheets' palette
HONEY, HONEY2, CREAM, TEAL, GOLD, IVORY = '#d0935a', '#ab7340', '#f4e8d2', '#3bada8', '#f2b632', '#faf3e4'
TERRA, IRON = '#cf7a4c', '#4a3c34'

def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def rng(seed): return np.random.default_rng(seed)

def rot(x=0, y=0, z=0):
    """Turned about x, then y, then z (radians), as a matrix for column vectors."""
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Z @ Y @ X
def unit(v):
    v = np.asarray(v, float); return v / max(1e-12, np.linalg.norm(v))
def frame(d, up=(0, 1, 0)):
    """A matrix whose y column looks along d (its z as near up as it can be)."""
    y = unit(d); u = np.array(up, float)
    if abs(y @ u) > .98: u = np.array([0, 0, 1.0])
    x = unit(np.cross(y, u)); return np.stack([x, y, np.cross(x, y)], 1)

def smooth(pts, n):
    """Catmull-Rom through pts, n steps a span."""
    p = np.asarray(pts, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        for j in range(n):
            t = j / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-1]); return np.array(out)

def fillet(pts, r, n=3, closed=False):
    """A polyline's corners rounded: r one radius or one a point."""
    p = [np.asarray(q, float) for q in pts]; rs = r if hasattr(r, '__len__') else [r] * len(p); out = []; m = len(p)
    for i, b in enumerate(p):
        if (not closed and i in (0, m - 1)) or rs[i] <= 0: out.append(b); continue
        a, c = p[i - 1], p[(i + 1) % m]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); k = min(rs[i], lu * .48, lv * .48)
        s, e = b + u / lu * k, b + v / lv * k
        for j in range(n + 1): t = j / n; out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return np.array(out)

# ----- shapes: each returns (vertices, faces) -----
def rbox(sx, sy, sz, r=.01, n=1, cuts=(0, 0, 0)):
    """A box with rounded edges, its middle at the origin; cuts add loops along an axis."""
    h = np.array([sx, sy, sz]) / 2; r = min(r, *(h * .98)); ax = []
    for k in range(3):
        a = [-h[k] + r * (1 - math.cos(math.pi / 2 * j / n)) if n > 1 else -h[k] + r * j for j in range(n + 1)]
        mid = list(np.linspace(a[-1], -a[-1], cuts[k] + 2)[1:-1]) if h[k] - r > 1e-6 else []
        ax.append(np.array(a + mid + [-q for q in reversed(a)]))
    V, F, ids = [], [], {}
    def vid(p):
        key = tuple(np.round(p, 6))
        if key not in ids:
            q = np.array(p); inner = np.clip(q, -h + r, h - r); d = q - inner; l = np.linalg.norm(d)
            ids[key] = len(V); V.append(inner + d / l * r if l > 1e-9 else q)
        return ids[key]
    for k in range(3):
        u, w = (k + 1) % 3, (k + 2) % 3
        for s in (-1, 1):
            for i in range(len(ax[u]) - 1):
                for j in range(len(ax[w]) - 1):
                    f = []
                    for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                        p = [0, 0, 0]; p[k] = s * h[k]; p[u] = ax[u][a]; p[w] = ax[w][b]; f.append(vid(p))
                    F.append(f if s > 0 else f[::-1])
    return np.array(V), F

def lathe(profile, seg=24, sweep=TAU, start=0.0, wobble=None):
    """A profile [(r, y), ...] from the bottom up turned round y; r of 0 closes it."""
    V, F, rings = [], [], []; closed = abs(sweep - TAU) < 1e-6; m = seg if closed else seg + 1
    for r, y in profile:
        if r < 1e-7: rings.append([len(V)] * m); V.append((0, y, 0)); continue
        rings.append(list(range(len(V), len(V) + m)))
        for i in range(m):
            a = start + sweep * i / seg; q = r * (wobble(a, y) if wobble else 1); V.append((q * math.cos(a), y, -q * math.sin(a)))
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % m; f = [a[i], a[j], b[j], b[i]]; g = [v for k, v in enumerate(f) if v != f[k - 1]]
            if len(set(g)) > 2: F.append(g)
    return np.array(V, float), F

def cyl(r, h, seg=20, bevel=.006, n=2, r2=None):
    """A cylinder standing on the origin with rounded rims (r2: its top's radius)."""
    r2 = r if r2 is None else r2
    return lathe(fillet([(0, 0), (r, 0), (r2, h), (0, h)], [0, bevel, bevel, 0], n), seg)

def ball(r, seg=16, rings=10, sy=1.0):
    return lathe([(r * math.sin(math.pi * i / rings) if 0 < i < rings else 0, -r * sy * math.cos(math.pi * i / rings)) for i in range(rings + 1)], seg)

def tube(path, r, seg=10, cap=True, flat=None, up=(0, 1, 0)):
    """A round bar along a path; r a number or one a point; flat squashes it across (width, height factors)."""
    p = np.asarray(path, float); m = len(p); rs = np.full(m, r, float) if np.isscalar(r) else np.asarray(r, float)
    T = np.gradient(p, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]
    u = np.array(up, float); x = np.cross(T[0], u)
    if np.linalg.norm(x) < .05: x = np.cross(T[0], [0, 0, 1.0])
    x = unit(x); V, F = [], []; fw, fh = flat or (1, 1)
    def ring(c, t, x, q):
        y = np.cross(x, t)
        return [c + (x * math.cos(a) * fw + y * math.sin(a) * fh) * q for a in np.linspace(0, TAU, seg, endpoint=False)]
    rows = []
    for i in range(m):
        x = unit(x - T[i] * (x @ T[i])); rows.append((p[i], T[i], x.copy(), rs[i]))
    if cap:   # a dome at each end
        a, b = rows[0], rows[-1]; k = min(fw, fh)
        rows = [(a[0] - a[1] * a[3] * k * s, a[1], a[2], a[3] * c) for s, c in ((.92, .38), (.6, .8))] + rows + [(b[0] + b[1] * b[3] * k * s, b[1], b[2], b[3] * c) for s, c in ((.6, .8), (.92, .38))]
    for c, t, xx, q in rows: V += ring(c, t, xx, q)
    for i in range(len(rows) - 1):
        for j in range(seg): k = (j + 1) % seg; F.append([i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k])
    if cap:
        for i, c in ((0, rows[0]), (len(rows) - 1, rows[-1])):
            V.append(c[0] + c[1] * c[3] * (-.25 if i == 0 else .25)); o = len(V) - 1
            for j in range(seg): k = (j + 1) % seg; F.append([o, i * seg + j, i * seg + k] if i == 0 else [o, i * seg + k, i * seg + j])
    return np.array(V), F

def torus(R, r, seg=32, rs=10, flat=(1, 1)):
    V, F = [], []
    for i in range(seg):
        a = TAU * i / seg
        for j in range(rs): b = TAU * j / rs; q = R + r * flat[0] * math.cos(b); V.append((q * math.cos(a), r * flat[1] * math.sin(b), -q * math.sin(a)))
    for i in range(seg):
        for j in range(rs): F.append([i * rs + j, (i + 1) % seg * rs + j, (i + 1) % seg * rs + (j + 1) % rs, i * rs + (j + 1) % rs])
    return np.array(V), F

def grid(fn, nu, nv, closeu=False):
    """A sheet fn(u, v) -> point, u and v in 0..1."""
    mu = nu if closeu else nu + 1
    V = np.array([fn(i / nu, j / nv) for i in range(mu) for j in range(nv + 1)], float); w = nv + 1
    return V, [[i * w + j, (i + 1) % mu * w + j, (i + 1) % mu * w + j + 1, i * w + j + 1] for i in range(nu) for j in range(nv)]

def slab(fn, nu, nv, t):
    """A sheet given thickness t (its rim closed and rounded): cloth, cushions' piping, tiles."""
    V, F = grid(fn, nu, nv); w = nv + 1; N = np.zeros_like(V)
    for f in F:
        n = np.cross(V[f[1]] - V[f[0]], V[f[3]] - V[f[0]]) + np.cross(V[f[2]] - V[f[1]], V[f[0]] - V[f[1]])
        for i in f: N[i] += n
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; k = len(V)
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    rid = [i * w + j for i, j in rim]; C = V.mean(0); W = np.vstack([V + N * t / 2, V - N * t / 2]); extra = []
    for a, i in enumerate(rid):
        d = V[rid[a - 1]] - V[rid[(a + 1) % len(rid)]]; o = unit(np.cross(d, N[i]))
        if o @ (V[i] - C) < 0: o = -o
        extra.append(V[i] + o * t * .5)
    G = [list(f) for f in F] + [[i + k for i in reversed(f)] for f in F]; m = len(rid); e = 2 * k
    up = np.sign(sum((np.cross(V[f[1]] - V[f[0]], V[f[3]] - V[f[0]]) @ N[f[0]]) for f in F[:4])) or 1
    for a in range(m):
        b = (a + 1) % m
        for q in ([rid[a], e + a, e + b, rid[b]], [e + a, rid[a] + k, rid[b] + k, e + b]): G.append(q)
    return np.vstack([W, extra]), G

def prism(outline, depth, bevel=.006, n=2):
    """A flat outline (x, y) given depth along z about 0, its rims rounded; the outline runs anticlockwise."""
    import bmesh
    o = np.asarray(outline, float); a = sum(o[i - 1][0] * o[i][1] - o[i][0] * o[i - 1][1] for i in range(len(o)))
    if a < 0: o = o[::-1]
    bm = bmesh.new(); vs = [bm.verts.new((x, y, -depth / 2)) for x, y in o]; f = bm.faces.new(vs)
    g = bmesh.ops.extrude_face_region(bm, geom=[f]); top = [v for v in g['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, depth)); bm.normal_update()
    if bevel > 0:
        es = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-7]
        bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=n, profile=.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    V = np.array([v.co[:] for v in bm.verts]); out = []
    for f in bm.faces:
        if len(f.verts) <= 4: out.append([v.index for v in f.verts]); continue
        tri = f.calc_tangent_edge(); ids = [v.index for v in f.verts]
        from mathutils.geometry import tessellate_polygon
        out += [[ids[i] for i in t] if (np.cross(V[ids[t[1]]] - V[ids[t[0]]], V[ids[t[2]]] - V[ids[t[0]]]) @ np.array(f.normal)) > 0 else [ids[i] for i in reversed(t)] for t in tessellate_polygon([[v.co for v in f.verts]])]
    bm.free(); return V, out

def cushion(sx, sy, sz, puff=.5, nu=8, nv=8):
    """A stuffed pillow lying flat: full in the middle, its corners drawn out a little."""
    V, F = [], []; top = {}
    for s in (1, -1):
        for i in range(nu + 1):
            for j in range(nv + 1):
                u, v = i / nu * 2 - 1, j / nv * 2 - 1; edge = i in (0, nu) or j in (0, nv)
                if edge and s < 0: top[(s, i, j)] = top[(1, i, j)]; continue
                pin = 1 - .07 * (1 - u * u) * abs(v) ** 6 - .07 * (1 - v * v) * abs(u) ** 6
                h = ((1 - u ** 4) * (1 - v ** 4)) ** puff * sy / 2
                top[(s, i, j)] = len(V); V.append((u * sx / 2 * (1 - .06 * (1 - v * v) * abs(u) ** 6), s * h, v * sz / 2 * (1 - .06 * (1 - u * u) * abs(v) ** 6)))
        for i in range(nu):
            for j in range(nv):
                f = [top[(s, i, j)], top[(s, i, j + 1)], top[(s, i + 1, j + 1)], top[(s, i + 1, j)]]; F.append(f if s > 0 else f[::-1])
    return np.array(V), F

class Model:
    """Parts put together: vertices, faces, and for each face a colour and a kind; each vertex a shade of its own."""
    def __init__(self): self.V, self.F, self.C, self.K, self.A, self.S, self.B, self.U, self.n = [], [], [], [], [], [], [], [], 0
    def add(self, shape, color, kind, at=(0, 0, 0), R=None, scale=1, angle=48, shade=None, bend=None, vein=None):
        """color: one, or one a face, or fn(face's middle) -> colour; shade: a factor (N or Nx3) a vertex, or fn(points in the model) -> one;
        vein: for a leaf, which of its side veins each vertex lies on, 1 to 31 (0: none are drawn)."""
        V, F = shape; V = np.asarray(V, float) * scale
        if callable(color): color = [color(V[f].mean(0)) for f in F]   # in the shape's own axes
        if R is not None: V = V @ np.asarray(R).T
        V = V + np.asarray(at, float)
        cs = [lin(c) for c in color] if isinstance(color, list) else [lin(color)] * len(F)
        kinds = kind if isinstance(kind, list) else [kind] * len(F)
        s = np.ones((len(V), 3)) if shade is None else np.asarray(shade(V) if callable(shade) else shade, float)
        if s.ndim == 1: s = np.repeat(s[:, None], 3, 1)
        self.V.append(V); self.S.append(s); self.B.append(np.zeros((len(V), 3)) if bend is None else np.array([unit(p - np.asarray(bend[0])) for p in V]) * bend[1]); self.F += [[i + self.n for i in f] for f in F]; self.C += cs; self.K += kinds; self.A += [math.cos(math.radians(angle))] * len(F)
        self.U.append(np.zeros(len(V)) if vein is None else np.asarray(vein, float)); self.n += len(V); return self
    def join(self, other, at=(0, 0, 0), R=None, scale=1):
        for i, V in enumerate(other.V):
            W = V * scale
            if R is not None: W = W @ np.asarray(R).T
            self.V.append(W + np.asarray(at, float))
        self.B += other.B if R is None else [b @ np.asarray(R).T for b in other.B]
        self.S += other.S; self.U += other.U; self.F += [[i + self.n for i in f] for f in other.F]; self.C += other.C; self.K += other.K; self.A += other.A; self.n += other.n; return self

def finish(m, ground=True, reach=None, strength=.8, rays=56, size=None, buried=True):
    """Normals (each face's corner smoothed with its neighbours within its angle, weighted by area, so a flat keeps flat
    and only its rounded rim turns), then how much of the sky each vertex sees, tinted by its own colour as light bounced
    in a crease is. -> dict(P, N, C, K, I, U: the leaves' veins)"""
    V = np.vstack(m.V); S = np.vstack(m.S); B = np.vstack(m.B); U = np.concatenate(m.U); F = m.F; fn = np.zeros((len(F), 3))
    for i, f in enumerate(F):
        p = V[f]; fn[i] = np.cross(p[1] - p[0], p[2] - p[0]) + (np.cross(p[2] - p[0], p[3] - p[0]) if len(f) > 3 else 0)
    l = np.linalg.norm(fn, axis=1); u = fn / np.maximum(l, 1e-14)[:, None]; around = [[] for _ in range(len(V))]
    for i, f in enumerate(F):
        if l[i] < 1e-13: continue
        for v in f: around[v].append(i)
    P, N, C, K, src, I, seen = [], [], [], [], [], [], {}
    for i, f in enumerate(F):
        if l[i] < 1e-13: continue
        ids = []
        for v in f:
            n = np.zeros(3)
            for j in around[v]:
                if u[i] @ u[j] > m.A[i]: n += fn[j]
            n = n / max(1e-14, np.linalg.norm(n)); w = B[v] @ B[v]
            if w > 0: n = unit((n if n @ B[v] > 0 else -n) * (1 - math.sqrt(w)) + B[v])   # leaned toward its clump's
            key = (v, *np.round(n, 2), *np.round(m.C[i], 3), m.K[i])
            if key not in seen: seen[key] = len(P); src.append(v); P.append(V[v]); N.append(n); C.append(m.C[i] * S[v]); K.append(m.K[i])
            ids.append(seen[key])
        I.append(ids[:3])
        if len(ids) > 3: I.append([ids[0], ids[2], ids[3]])
    P, N, C, I = np.array(P), np.array(N), np.array(C), np.array(I); K = np.array(K)
    back = np.einsum('ij,ij->i', np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), N[I].sum(1)) < 0; I[back] = I[back][:, ::-1]   # wound the way its normals look
    lo, hi = P.min(0), P.max(0); size = size or float(np.linalg.norm(hi - lo)); reach = reach or size * .22
    if strength > 0:
        vs, ts = [Vector(p) for p in P], [tuple(int(a) for a in t) for t in I]
        if ground:
            y = lo[1] if ground is True else ground; b = len(vs); g = size * 2; c = (lo + hi) / 2
            vs += [Vector((c[0] + sx * g, y - 1e-4, c[2] + sz * g)) for sx, sz in ((-1, -1), (-1, 1), (1, 1), (1, -1))]; ts += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
        tree = BVHTree.FromPolygons(vs, ts, all_triangles=True, epsilon=0.0); ga = math.pi * (3 - math.sqrt(5)); ds = []
        for i in range(rays): r = math.sqrt((i + .5) / rays); ds.append((r * math.cos(i * ga), r * math.sin(i * ga), math.sqrt(1 - r * r)))
        ds = np.array(ds); ao = np.empty(len(P)); eps = size * 7e-4; cache = {}
        for i in range(len(P)):
            key = (*np.round(P[i], 5), *np.round(N[i], 1))
            if key in cache: ao[i] = cache[key]; continue
            M = frame(N[i]); D = ds[:, :1] * M[:, 0] + ds[:, 1:2] * M[:, 2] + ds[:, 2:] * M[:, 1]; o = Vector(P[i] + N[i] * eps); occ = 0.0; within = 0
            for d in D:
                _, hn, _, h = tree.ray_cast(o, Vector(d), reach)
                if h is not None: occ += 1 - h / reach; within += hn.dot(Vector(d)) > 0
            ao[i] = cache[key] = 1 - occ / rays if not buried or within < rays * .6 else np.nan
        for _ in range(6):   # a point inside another shape is never seen: it takes its neighbours' shade, not the dark
            bad = np.isnan(ao)
            if not bad.any(): break
            s, k = np.zeros(len(P)), np.zeros(len(P))
            for a in range(3):
                for b in range(3): ok = ~bad[I[:, b]]; np.add.at(s, I[ok, a], ao[I[ok, b]]); np.add.at(k, I[ok, a], 1)
            ao = np.where(bad & (k > 0), s / np.maximum(k, 1), ao)
        ao = np.nan_to_num(ao, nan=1.0)
        ao = np.clip(1 - (1 - ao) * strength, 0, 1)[:, None]
        a = np.clip(C, 0, 1) * np.where(K[:, None] == TINT, .72, 1); A, B, D = 2.0404 * a - .3324, -4.7951 * a + .6417, 2.7552 * a + .6903   # a crease keeps its own colour (Jimenez's fit of light bounced in it)
        C = C * np.maximum(ao, ((ao * A + B) * ao + D) * ao)   # (a tinted part's is guessed: petals and cloth are pale, mostly)
    return dict(P=P, N=N, C=np.clip(C, 0, 1), K=K, I=I, U=U[src])

def duck(m, at=(0, 0, 0), R=None, scale=1, flat=.45, color=GOLD, beak='#ee8a2c', kind=PLASTIC, eye='#3a2a20', fine=1):
    """The resort's little rubber duck in relief, facing -x, about one unit wide, its back on z = 0."""
    R = np.eye(3) if R is None else np.asarray(R); at = np.asarray(at, float); d = Model(); few = fine * (1 if scale > .2 else .72 if scale > .06 else .5)   # a charm on a lamp needs no more
    def blob(c, s, col, rz=0, kd=None, seg=14, ring=8):
        V, F = ball(1, max(6, round(seg * few)), max(4, round(ring * few))); V = V * np.array(s); V = V @ rot(0, 0, rz).T; d.add((V, F), col, kind if kd is None else kd, c, angle=80)
    blob((.04, -.13, 0), (.43, .285, .30 * flat), color, 0, None, 18, 10)
    tail = grid(lambda u, v: (.30 + .185 * u - .05 * (1 - u ** 3) ** .5 * math.sin(TAU * v), -.12 + .235 * u ** 1.3 + .155 * (1 - u ** 2.4) ** .6 * math.sin(TAU * v), .24 * flat * (1 - u ** 2.4) ** .6 * math.cos(TAU * v)), max(3, round(6 * few)), max(6, round(12 * few))); d.add(tail, color, kind, angle=80)
    blob((-.20, .235, .02 * flat), (.225, .215, .26 * flat), color, 0, None, 16, 10)
    blob((-.43, .20, .03 * flat), (.115, .055, .16 * flat), beak, .12, None, 10, 6)
    blob((.13, -.13, .20 * flat), (.21, .125, .16 * flat), lin(color) * .93 if isinstance(color, str) else color, .22, None, 12, 6)
    blob((-.255, .285, .21 * flat), (.032, .042, .06 * flat), eye, 0, None, 12, 7)
    return m.join(d, at, R, scale)

def medal(m, at, R=None, r=.05, ring=GOLD, face=IVORY, kind=PLASTIC, ringkind=None, duckcolor=GOLD):
    """A round plaque with a rolled rim and the duck on it; its face looks along +z."""
    R = np.eye(3) if R is None else np.asarray(R); q = R @ rot(math.pi / 2); at = np.asarray(at, float)
    g = 32 if r > .09 else 22; m.add(cyl(r * .93, r * .2, g, r * .04), face, kind, at, q)
    m.add(torus(r * .94, r * .13, g, 10 if r > .09 else 6), ring, kind if ringkind is None else ringkind, at + R @ np.array([0, 0, r * .19]), q, angle=80)
    return duck(m, at + R @ np.array([r * .06, -r * .03, r * .2]), R, r * 1.18, .24, duckcolor)

def save(path, d): np.savez_compressed(path, **d)
def load(path):
    z = np.load(path); return {k: z[k] for k in z.files}

def bar(path, w, h, r=None, up=(0, 1, 0), cap=True):
    """A squared bar with rounded edges swept along a path: w across, h along up."""
    p = np.asarray(path, float); m = len(p); r = min(w, h) * .28 if r is None else r; a, b = w / 2, h / 2; T = np.gradient(p, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]
    sec = [(a, b - r), (a - r * .29, b - r * .29), (a - r, b), (-a + r, b), (-a + r * .29, b - r * .29), (-a, b - r), (-a, -b + r), (-a + r * .29, -b + r * .29), (-a + r, -b), (a - r, -b), (a - r * .29, -b + r * .29), (a, -b + r)]; k = len(sec); V, F = [], []
    rows = [(i, 0, 1.0) for i in range(m)]
    if cap: rows = [(0, -r, 1 - 2 * r / min(w, h) * .55)] + rows + [(m - 1, r, 1 - 2 * r / min(w, h) * .55)]
    for i, off, s in rows:
        t = T[i]; x = np.cross(t, up); x = unit(x if np.linalg.norm(x) > .05 else np.cross(t, [0, 0, 1.0])); y = np.cross(x, t); V += [p[i] + t * off + x * (q[0] - np.sign(q[0]) * (a * (1 - s))) + y * (q[1] - np.sign(q[1]) * (b * (1 - s))) for q in sec]
    for i in range(len(rows) - 1):
        for j in range(k): n = (j + 1) % k; F.append([i * k + j, (i + 1) * k + j, (i + 1) * k + n, i * k + n])
    if cap:
        for i in (0, len(rows) - 1):
            V.append(np.mean(V[i * k:(i + 1) * k], 0)); o = len(V) - 1
            for j in range(k): n = (j + 1) % k; F.append([o, i * k + j, i * k + n] if i == 0 else [o, i * k + n, i * k + j])
    return np.array(V), F

def grain(d):
    a = int(np.argmax(np.abs(np.asarray(d, float)))); return (WOODX, WOOD, WOODZ)[a]
def beam(m, a, b, w=.03, h=.03, color=HONEY, up=(0, 1, 0), r=None, cuts=1, kind=None):
    a, b = np.asarray(a, float), np.asarray(b, float); return m.add(bar(np.linspace(a, b, cuts + 2), w, h, r, up), color, grain(b - a) if kind is None else kind, angle=40)
def bolt(m, at, R=None, r=.008, color=GOLD, kind=BRASS):
    return m.add(ball(r, 8, 4, .6), color, kind, at, R, angle=100)
def ropes(m, at, r, t=.009, n=3, color=CREAM):
    for i in range(n): m.add(torus(r + t * .5, t, 26, 8), color, CLOTH, np.asarray(at, float) + [0, i * t * 1.8, 0], angle=100)
    return m

def plate(outer, holes=(), t=.1, bevel=.01, most=.3):
    """An outline (x, y) with holes through it, t thick about z = 0, its rims eased."""
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    def turn(o, ccw):
        o = np.asarray(o, float); a = sum(o[i - 1][0] * o[i][1] - o[i][0] * o[i - 1][1] for i in range(len(o))); return o if (a > 0) == ccw else o[::-1]
    def inset(o, d):
        a, b = o - np.roll(o, 1, 0), np.roll(o, -1, 0) - o; n = lambda e: np.stack([-e[:, 1], e[:, 0]], 1) / np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]; p, q = n(a), n(b); return o + d * (p + q) / np.maximum(1 + (p * q).sum(1), .3)[:, None]
    loops = [turn(outer, True)] + [turn(h, False) for h in holes]; V, F, at = [], [], []
    for o in loops:
        i = inset(o, bevel); k = len(o); at.append((len(V), k))
        for p, z in ((i, t / 2), (o, t / 2 - bevel), (o, bevel - t / 2), (i, -t / 2)): V += [(x, y, z) for x, y in p]
        b = at[-1][0]
        for r in range(3): F += [[b + r * k + j, b + (r + 1) * k + j, b + (r + 1) * k + (j + 1) % k, b + r * k + (j + 1) % k] for j in range(k)]
    # each face: triangles among the rim's points and a grid of points between them (shade needs points to sit on)
    rim = [inset(o, bevel) for o in loops]; ix = [b + j for b, k in at for j in range(k)]; far = [b + 3 * k + j for b, k in at for j in range(k)]; co = [tuple(p) for o in rim for p in o]; ed, b = [], 0
    for o in rim: k = len(o); ed += [(b + j, b + (j + 1) % k) for j in range(k)]; b += k
    def within(p, o):
        x, y = p; a, b = o, np.roll(o, -1, 0); hit = (a[:, 1] > y) != (b[:, 1] > y); return int((hit & (x < a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / np.where(hit, b[:, 1] - a[:, 1], 1))).sum()) % 2 == 1
    inside = lambda p: within(p, rim[0]) and not any(within(p, h) for h in rim[1:]); S0 = np.array(co); S1 = np.array([co[e[1]] for e in ed]) - S0
    near = lambda p: np.linalg.norm(S0 + S1 * np.clip(((p - S0) * S1).sum(1) / np.maximum((S1 ** 2).sum(1), 1e-12), 0, 1)[:, None] - p, axis=1).min(); lo, hi = rim[0].min(0), rim[0].max(0)
    for x in np.arange(lo[0] + most / 2, hi[0], most):
        for y in np.arange(lo[1] + most / 2, hi[1], most):
            if inside((x, y)) and near(np.array([x, y])) > most * .3: co.append((x, y)); ix.append(len(V)); V.append((x, y, t / 2)); far.append(len(V)); V.append((x, y, -t / 2))
    P, _, T, src, *_ = delaunay_2d_cdt([Vector(c) for c in co], ed, [], 0, 1e-7); src = [q[0] for q in src]
    for a in T:
        p, q, r = (np.array(P[i]) for i in a); c = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
        if abs(c) < 1e-10 or not inside((p + q + r) / 3): continue
        a = [src[i] for i in (a if c > 0 else a[::-1])]; F += [[ix[i] for i in a], [far[i] for i in a[::-1]]]
    return np.array(V, float), F
def ring(r, n, cx=0, cy=0, a0=0.0, a1=TAU):
    k = n if abs(a1 - a0 - TAU) < 1e-9 else n + 1; return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(k)]

def volume(shape):
    """Six times the volume a closed shape holds: below 0 when its faces look inward."""
    V, F = shape; return sum(float(np.dot(V[f[0]], np.cross(V[f[i]], V[f[i + 1]]))) for f in F for i in range(1, len(f) - 1))
if __name__ == '__main__':   # every closed shape looks outward: shade is baked on the side its faces look to
    for k, s in dict(rbox=rbox(1, 1, 1, .1), cyl=cyl(1, 1), ball=ball(1), torus=torus(1, .2), tube=tube([(0, 0, 0), (0, 1, 0), (.2, 2, 0)], .1), tubex=tube([(0, 0, 0), (1, 0, 0)], .1), bar=bar([(0, 0, 0), (1, 0, 0), (2, .3, 0)], .1, .2), prism=prism([(0, 0), (1, 0), (1, 1), (0, 1)], .2, .02), cushion=cushion(1, .4, 1), slab=slab(lambda u, v: (u, 0, v), 3, 3, .1), plate=plate([(0, 0), (2, 0), (2, 1), (0, 1)], [ring(.3, 12, 1, .5)], .2, .02)).items(): print(k, round(volume(s), 4)); assert volume(s) > 0, k

def word(m, text, w, h, at, R=None, color=IVORY, kind=PLASTIC, flat=.55):
    """Lettering painted or inlaid on a face: its strokes (sign-letters.json) as large as fit in w by h, laid at `at`, a hair proud of it."""
    global WORDS
    if WORDS is None: WORDS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sign-letters.json')))
    W = WORDS[text]; k = min(w / W['w'], h / W['h']); A = Model()
    for path in W['paths']:
        P = np.array([((x - W['w'] / 2) * k, (W['h'] / 2 - y) * k, 0) for x, y in path]); keep = [0] + [i for i in range(1, len(P)) if np.linalg.norm(P[i] - P[i - 1]) > 1e-6]
        r = W['line'] * k * .5; dot = np.ptp(P, 0).max() < r   # a full stop
        A.add(ball(r * 1.25, 10, 6) if dot else tube(P[keep], r, 8, flat=(1, flat), up=(0, 0, 1)), color, kind, P[0] if dot else (0, 0, 0), np.diag([1, 1, flat]) if dot else None, angle=100)
    return m.join(A, at, R)
WORDS = None
