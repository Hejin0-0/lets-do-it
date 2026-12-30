"""The coast's stones (sheets 64, 26, 60): boulders of a few shallow faces worn round, alone or fused in a heap."""
from kit import *
import bmesh

SAND, WARM, GREY, WORN = lin('#c8b8a2'), lin('#a5968a'), lin('#7f7b80'), lin('#e6dccf')

class Boulder:
    """A worn stone: the solid that many planes round it leave, rubbed down until its faces are only shallow. planes: how many (doubled); p: how sharp the edges between them stay; sub: 4 fine, less coarser."""
    def __init__(self, seed, at, size, planes=13, p=46, sub=4):
        q = rng(seed); self.at, self.size, self.sub, self.p = np.array(at, float), np.array(size, float), sub, p; planes = int(planes * (1.7 if sub > 3 else 1.4)); n = q.normal(size=(planes, 3)); n /= np.linalg.norm(n, axis=1)[:, None]
        for _ in range(9):   # spread them, but not evenly: broad faces beside small ones
            d = n[:, None] - n[None]; l = np.linalg.norm(d, axis=2) + np.eye(planes); n = n + (d / l[..., None] ** 3).sum(1) * .012; n /= np.linalg.norm(n, axis=1)[:, None]
        self.n, self.h, self.k, self.tone = n, q.uniform(.86, 1.06, planes), q.uniform(0, 9, 3), q.random(planes)
    def reach(self, d):
        """How far out the stone goes each way (in its own size), and how much each face has of the place there."""
        t = np.maximum(d @ self.n.T / self.h, 0) ** self.p; s = t.sum(1); wob = 1 + .035 * np.sin(d @ [2.3, 1.7, 2.9] + self.k[0]) + .025 * np.sin(d @ [-3.1, 2.2, 1.6] + self.k[1]); return s ** (-1 / self.p) * wob * 1.03, t / s[:, None]
    def inside(self, P): X = (P - self.at) / self.size; r = np.maximum(np.linalg.norm(X, axis=1), 1e-6); return r < self.reach(X / r[:, None])[0] * .985
    def mesh(self):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5 if self.sub > 3 else 3, radius=1); bm.verts.index_update(); D = np.array([v.co[:] for v in bm.verts]); D /= np.linalg.norm(D, axis=1)[:, None]; F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
        r, w = self.reach(D); V = D * r[:, None] * self.size + self.at; t = w @ self.tone; up = ss(-.2, .85, w @ self.n[:, 1]); edge = ss(.50, .30, w.max(1))   # edge: where no one face has the place
        c = mix(mix(GREY, WARM, t[:, None]), SAND, (up * (.45 + .45 * t))[:, None]); return V, F, mix(c * (.93 + .12 * t)[:, None], WORN, (.30 * edge * (.25 + .75 * up))[:, None])

def heap(m, stones, floor=-.3, foot=None):
    """Stones fused where they meet; foot (y0, y1): green over this height, where they stand in the wet."""
    for i, s in enumerate(stones):
        V, F, c = s.mesh(); hid = V[:, 1] < floor
        for j, o in enumerate(stones):
            if i != j:
                hid |= o.inside(V); X = (V - o.at) / o.size; r = np.maximum(np.linalg.norm(X, axis=1), 1e-6); gap = (r / o.reach(X / r[:, None])[0] - 1) * o.size.mean()
                c = c * (1 - .62 * np.exp(-np.maximum(gap, 0) / (.055 * s.size.mean() + .006)))[:, None]   # where it meets the next the light does not reach
        if foot: y = V[:, 1] + .018 * np.sin(V[:, 0] * 37 + 2 * np.sin(V[:, 2] * 29)); c = mix(c, lin('#8f9a45') * (.8 + .4 * c.mean(1, keepdims=True)), (.55 * ss(foot[1], mix(*foot, .45), y))[:, None]); c = mix(c, lin('#4f7d68'), (.70 * ss(mix(*foot, .5), foot[0], y))[:, None])
        F = [list(f) for f in F if not hid[f].all()]; used = sorted({i for f in F for i in f}); at = {v: k for k, v in enumerate(used)}
        m.add((V[used], [[at[v] for v in f] for f in F]), (1, 1, 1), STONE, shade=c[used], angle=100)
    return m
def carve(m, at, R, s): return duck(m, at, R, s, .22, WARM * .80, WARM * .80, STONE, WARM * .5)

def rock():
    m = Model(); heap(m, [Boulder(21, (0, .10, 0), (.28, .31, .25))], foot=(-.04, .11)); return m, dict(ground=.0)
def rock2():
    m = Model(); heap(m, [Boulder(22, (0, .045, 0), (.24, .17, .20), 13)], foot=(-.04, .07)); return m, dict(ground=.0)
def ledge():   # sheet 64: three fused, the duck pressed into the tallest
    m = Model(); heap(m, [Boulder(23, (.10, .13, -.06), (.27, .31, .23), 15), Boulder(24, (-.17, .07, .02), (.25, .21, .22), 14), Boulder(25, (.045, .045, .17), (.16, .16, .14), 12)], foot=(-.04, .10)); return m, dict(ground=.0)
def pebbles():   # small stones at a boulder's foot
    m = Model(); q = rng(26)
    for i in range(6): a = i * 1.05 + q.random() * .5; r = .10 + .11 * q.random(); s = q.uniform(.035, .075); heap(m, [Boulder(40 + i, (r * math.cos(a), s * .20, r * math.sin(a)), (s * 1.25, s * .85, s), 11, 14, 3)])
    return m, dict(ground=.0)
def rockpool():
    m = Model(); st = [Boulder(51, (0, .10, -.15), (.17, .15, .11), 14)]; n = 9
    for i in range(n):
        a = -math.pi / 2 + TAU * (i + 1) / (n + 1); s = .055 + .022 * ((i * 7) % 5) / 4; st.append(Boulder(60 + i, (.27 * math.cos(a), s * .45, .185 * math.sin(a)), (s * 1.35, s * 1.05, s * 1.15), 11, 14, 3))
    heap(m, st, -.03)
    V, F = grid(lambda u, v: (.27 * v * math.cos(TAU * u), .042, .185 * v * math.sin(TAU * u)), 36, 9, True); r = np.hypot(V[:, 0] / .27, V[:, 2] / .185)[:, None]; m.add((V, F), (1, 1, 1), WATER, shade=np.where(r < .62, mix(lin('#2a9a9c'), lin('#6fbfae'), r / .62), mix(lin('#6fbfae'), lin('#d8c394'), np.clip((r - .62) / .33, 0, 1))) * 1.35, angle=100)   # deep in the middle, sand showing through at its rim
    q = rng(5)
    for i in range(7): a = q.random() * TAU; r = q.random() ** .5 * .8; s = q.uniform(.012, .026); heap(m, [Boulder(80 + i, (.24 * r * math.cos(a), .036, .16 * r * math.sin(a)), (s * 1.3, s, s), 10, 10, 2)], -9)
    from plants import leaf
    for x, z in ((-.17, .05), (.16, -.04)):
        for i in range(6): a = i * 1.1; leaf(m, (x, .03, z), (math.cos(a) * .35, 1, math.sin(a) * .35), (math.cos(a), .2, math.sin(a)), .09 + .02 * (i % 3), .010, .7, .3, 4, 1, '#4d7a2c', '#a5c64a', wide=.6)
    for i in range(26):   # weed over the tall stone's shoulder
        d = unit([-.75 + .5 * q.random(), .35 + .55 * q.random(), .15 + .75 * q.random()]); r, _ = st[0].reach(d[None]); p = st[0].at + d * r[0] * st[0].size * .99
        leaf(m, p, unit(np.array([d[0] * .5, -.55, d[2] * .8]) + d * .5), d, .075, .012, .35, .3, 4, 1, '#66852a', '#b4c84c', wide=.6)
    return carve(m, (.05, .165, -.045), rot(-.5), .075), dict(ground=.0, size=.5)
def stepstone():   # sheet 60
    q = rng(27); ph = q.uniform(0, TAU, 3); O = lambda a: 1 + .07 * math.sin(3 * a + ph[0]) + .05 * math.sin(5 * a + ph[1]) + .02 * math.sin(9 * a + ph[2]); prof = fillet([(0, -.02), (.140, -.02), (.152, .016), (.143, .036), (0, .038)], [0, .004, .012, .010, 0], 3)
    prof = np.vstack([prof[:-1], [[.09, .0375]], prof[-1:]]); V, F = lathe(prof, 30, wobble=lambda a, y: O(a)); V = V * [1.0, 1, .84]; c = lin('#cbb098') * (1.04 + .05 * np.sin(V @ [40, 0, 31]))[:, None]; rim = np.hypot(V[:, 0] / .15, V[:, 2] / .126); c = mix(c, lin('#8f9a45'), (.7 * ss(.86, 1.02, rim) * ss(.25, .75, .5 + .5 * np.sin(np.arctan2(V[:, 2], V[:, 0]) * 3 + ph[0])))[:, None]); m = Model().add((V, F), (1, 1, 1), STONE, shade=c, angle=60)
    return m, dict(ground=False, strength=.4)
MODELS = dict(rock=rock, rock2=rock2, ledge=ledge, pebbles=pebbles, rockpool=rockpool, stepstone=stepstone)
