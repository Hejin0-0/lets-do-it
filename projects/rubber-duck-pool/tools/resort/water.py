"""The pools and what joins them (sheets 50, 51, 52, 54, 58), in the block's own coordinates: they are fitted to the layout the
ducks swim by (tools/map-layout.json and src/pool/map-kit.js), so nothing here says where the water is, only what holds it."""
import json, os, subprocess
from kit import *
TILE, LED = 20, 16
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); L = json.load(open(os.path.join(ROOT, 'tools/map-layout.json')))
KIT = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import {POOL_KIT, BOWL_KIT} from './src/pool/map-kit.js'; import {P} from './src/pool/layout.js'; const e = (s) => Array.from({length: 25}, (_, i) => { const z = P.PLANTER[0] + (P.PLANTER[1] - P.PLANTER[0]) * i / 24; return [P.planterEdge(s, z), z]; }); console.log(JSON.stringify({pool: POOL_KIT, bowl: BOWL_KIT, TER: P.TER, LAWN: P.LAWN, LU: P.LU, LL: P.LL, out: P.K * 2.5, edge: [e(-1), e(1)], ladder: -0.6 * P.K, lawn: P.LAWN_R}))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
TER, LAWN, LU = KIT['TER'], KIT['LAWN'], KIT['LU']; X0, Z0, X1, Z1 = L['main']; MX = L['mouth'][0]; BX, BY, BZ = L['bowl']['at']; FLOOR = L['pool']['at'][1] + KIT['pool']['floor'] * L['pool']['scale'][1]
AQUA, STEP, COPE, POST = '#83dcd3', '#a9e8df', '#f3e6cf', '#f6eee0'
PIPE = np.array(L['tube'])

SLIDE = np.array(L['slide']); W = 11   # its corners eased: the ducks' own path is a run of straight pieces
SLIDE = np.array([SLIDE[max(0, i - w):i + w + 1].mean(0) if (w := min(W, i, len(SLIDE) - 12 - i)) > 0 else p for i, p in enumerate(SLIDE)])

RUN = SLIDE[(SLIDE[:, 2] > Z1 + .20) & (SLIDE[:, 0] > .075)]

def around(d, n=9, rc=.27):
    """The pool's edge, d outside it, from the slide's mouth round (by the right, the back and the left) to the mouth again."""
    P = [(MX, Z1 + d)]
    for cx, cz, a0 in ((X1 - rc, Z1 - rc, math.pi / 2), (X1 - rc, Z0 + rc, 0), (X0 + rc, Z0 + rc, -math.pi / 2), (X0 + rc, Z1 - rc, -math.pi)): P += [(cx + (rc + d) * math.cos(a0 - math.pi / 2 * i / n), cz + (rc + d) * math.sin(a0 - math.pi / 2 * i / n)) for i in range(n + 1)]
    return np.array(P + [(MX, Z1 + d)])
def along(P, step):
    """A path's points every step of its length (its corners kept near enough), with the length of each."""
    P = np.array(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1)); return np.stack([np.interp(t, s, P[:, k]) for k in range(P.shape[1])], 1), t
def stones(m, P, y, w, h, length=.34, gap=.007, color=COPE, r=.022, seed=1, kind=PLASTER):
    """A course of cut stones laid along a path (x, z), its top at y (a number, or one a point of the path)."""
    q = rng(seed); D, t = along(np.column_stack([P, np.broadcast_to(y, len(P))]), length / 6); n = max(1, round(t[-1] / length)); cut = t[-1] / n
    for i in range(n):
        a, b = i * cut + gap / 2, (i + 1) * cut - gap / 2; u = np.linspace(a, b, 5); Q = np.stack([np.interp(u, t, D[:, k]) for k in range(3)], 1); turn = max(np.linalg.norm(Q[2, :2] - (Q[0, :2] + Q[4, :2]) / 2), 0)
        m.add(bar([(x, yy - h / 2, z) for x, z, yy in (Q if turn > 1e-3 else Q[[0, 4]])], w, h, r), lin(color) * q.uniform(.955, 1.035), kind, angle=50)

def pool_structure():
    m = Model(); W, t = along(around(0), .10); keep = (np.abs(W[:, 0] - MX) > .150) | (W[:, 1] < Z1 - .1); W = np.array([(MX + .150, Z1), *W[keep], (MX - .150, Z1)])   # up to the mouth's very edge on both sides
    ys = [FLOOR, FLOOR + .05, FLOOR + .2, FLOOR + .36, TER - .03]; V = np.array([(x, y, z) for x, z in W for y in ys]); k = len(ys); F = [[i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(len(W) - 1) for j in range(k - 1)]; m.add((V, F), AQUA, TILE, angle=60)
    m.add(grid(lambda u, v: (MX - .152 + .304 * u, FLOOR + (1.145 - FLOOR) * v, Z1), 2, 3), AQUA, TILE); m.add(grid(lambda u, v: (MX - .152 + .304 * u, 1.147, Z1 - .001 + .235 * v), 2, 2), AQUA, TILE)
    m.add(grid(lambda u, v: (X0 + (X1 - X0) * u, FLOOR + .002, Z0 + (Z1 - Z0) * v), 22, 14), AQUA, TILE)
    cx, cz = X1, Z0; R = KIT['pool']['steps'] + [[.0, 0]]
    for low, (r, h), (r2, _) in zip([FLOOR + .003] + [FLOOR + h * L['pool']['scale'][1] + .001 for _, h in R], R, R[1:]):   # quarter-round steps down from the back right corner, a pale nosing on each
        y = FLOOR + h * L['pool']['scale'][1]; arc = lambda rr, a: (cx - rr * math.cos(a * math.pi / 2), cz + rr * math.sin(a * math.pi / 2)); n = max(8, int(r * 16))
        m.add(grid(lambda u, v: (arc(mix(max(r2 - .02, 0), r, v), u)[0], y, arc(mix(max(r2 - .02, 0), r, v), u)[1]), n, 2), STEP, TILE); m.add(grid(lambda u, v: (arc(r, u)[0], low + (y - low) * v, arc(r, u)[1]), n, 2), AQUA, TILE, angle=80)
        m.add(tube([(arc(r - .010, a)[0], y - .004, arc(r - .010, a)[1]) for a in np.linspace(.0, 1, n + 1)], .013, 6, flat=(1.3, .7)), '#f2fbf6', PLASTIC, angle=100)
    C = around(.11); D, t = along(C, .02); on = np.abs(D[:, 0] - MX) > .215; on |= D[:, 1] < Z1 - .2; stones(m, D[on], TER + .018, .262, .078)
    A = around(.20).tolist(); front = [(MX + .19, Z1 + .20), *A[1:11]], [*A[31:41], (MX - .19, Z1 + .20)]   # the wall under it, round both front corners and in under the terrace
    for i, f in enumerate(front): stones(m, f, TER - .058, .06, .16, .40, .007, '#eadabf', .012, 7 + i)
    low = RUN[0][1] + .020
    for s in (-1, 1):   # the mouth's cheeks: one carved stone a side, the coping's height by the pool, sunk to the flume's curb in front
        V, F = rbox(.106, .240, .300, .020, 3, (0, 3, 14)); V = np.array(V) + [MX + s * .1665, TER + .018 - .120, Z1 + .129]; q = np.clip((V[:, 2] - Z1 - .10) / .17, 0, 1); q = q * q * (3 - 2 * q)
        up = np.clip((V[:, 1] - (TER - .10)) / .10, 0, 1); V[:, 1] -= up * q * (TER + .018 - low); V[:, 2] = np.where((V[:, 1] < TER - .062) & (V[:, 2] < Z1), Z1 - .003, V[:, 2]); m.add((V, F), COPE, PLASTER, angle=50)
    m.add(cyl(.052, .010, 20, .004), POST, PLASTIC, (X0 + .002, LU - .11, -1.0), rot(0, 0, -math.pi / 2)); m.add(cyl(.034, .014, 16, .003), '#3f8f88', PLASTIC, (X0 + .002, LU - .11, -1.0), rot(0, 0, -math.pi / 2))   # where the water comes back in
    for x, z, a in ((X0 - .11, -.55, -math.pi / 2), (X1 + .11, -.55, math.pi / 2), (-1.75, Z1 + .11, 0), (1.75, Z1 + .11, 0), (-1.75, Z0 - .11, math.pi), (1.05, Z0 - .11, math.pi)):   # how deep it is, on glazed tiles let into the coping, read from the stone
        R = rot(0, a) @ rot(-math.pi / 2); m.add(rbox(.176, .096, .010, .004, 2), '#f6f1e4', PAINT, (x, TER + .0165, z), R); word(m, '0.9 m', .130, .046, (x, TER + .0218, z), R, '#1d6f7c', PAINT, .14)
        m.add(tube(fillet([(-.076, 0, 0), (-.076, .036, 0), (.076, .036, 0), (.076, -.036, 0), (-.076, -.036, 0), (-.076, 0, 0)], .008, 2) @ R.T + [x, TER + .0216, z], .0018, 5, cap=False, flat=(1, .3), up=(0, 1, 0)), '#1d6f7c', PAINT, angle=100)
    at = around(.11); medal(m, ((X1 - .02), TER + .021, (Z0 + .02)), rot(-math.pi / 2, 0) , .082, COPE, '#fbf1de', PLASTER, PLASTER); return m, dict(ground=False, reach=.30, strength=.55)

def whirlpool_bowl():
    m = Model(); s = L['bowl']['scale']; B = [(r * s, BY + y * s + .002) for r, y in KIT['bowl']['inner']]; prof = smooth([(0.05, B[0][1])] + B[:-1], 3).tolist() + [[.932, 1.215]]; gap = .165
    def bowl(u, v): i = v * (len(prof) - 1); j = min(int(i), len(prof) - 2); r, y = np.array(prof[j]) + (np.array(prof[j + 1]) - prof[j]) * (i - j); a = u * TAU; return (BX + r * math.cos(a), min(y, 1.158) if min(a, TAU - a) < gap else y, BZ + r * math.sin(a))
    m.add(grid(bowl, 64, len(prof) - 1, True), AQUA, TILE, angle=100); arc = [(BX + .990 * math.cos(a), BZ + .990 * math.sin(a)) for a in np.linspace(gap + .045, TAU - gap - .045, 90)]; stones(m, arc, 1.262, .142, .074, .245, .006, seed=3)
    n = 52
    for i in range(n):   # teal and cream under the rim
        a0, a1 = [gap + .01 + (TAU - 2 * gap - .02) * (i + k) / n for k in (0, 1)]; m.add(grid(lambda u, v: (BX + 1.030 * math.cos(mix(a0, a1, u)), 1.115 + .078 * v, BZ + 1.030 * math.sin(mix(a0, a1, u))), 2, 1), TEAL if i % 2 else COPE, PLASTIC, angle=60)
    y = B[0][1] + .004; m.add(cyl(.150, .012, 28, .004), '#d8d4c8', METAL, (BX, y, BZ)); m.add(cyl(.026, .018, 14, .004), '#e8e2d4', METAL, (BX, y, BZ))
    for i in range(12): a = TAU * i / 12; m.add(rbox(.070, .006, .013, .003), '#1f4a4c', PLASTIC, (BX + .085 * math.cos(a), y + .011, BZ + .085 * math.sin(a)), rot(0, -a))
    return m, dict(ground=False, reach=.25, strength=.6)

def track(P, off, dy=0):
    """A path moved sideways (off, to its right) and up."""
    T = np.gradient(P, axis=0); T[:, 1] = 0; T /= np.linalg.norm(T, axis=1)[:, None]; return P + off * np.stack([-T[:, 2], 0 * T[:, 0], T[:, 0]], 1) + [0, dy, 0]
def slide_flume():
    m = Model()
    for s in (-1, 1): Q = track(RUN, s * .142); stones(m, Q[:, [0, 2]], Q[:, 1] + .012, .062, .140, .19, .005, r=.018, seed=11 + s)
    G = SLIDE[(SLIDE[:, 2] > Z1 + .12) & (SLIDE[:, 0] > .055)][::2]; A = track(G, 0); T = np.gradient(A, axis=0); T[:, 1] = 0; T /= np.linalg.norm(T, axis=1)[:, None]; S = np.stack([-T[:, 2], 0 * T[:, 0], T[:, 0]], 1); prof = [(-.118, -.02), (-.104, -.070), (-.06, -.086), (0, -.089), (.06, -.086), (.104, -.070), (.118, -.02)]; k = len(prof)
    V = np.array([p + s * o + [0, h, 0] for p, s in zip(A, S) for o, h in prof]); m.add((V, [[i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(len(A) - 1) for j in range(k - 1)]), AQUA, TILE, angle=80)
    e = RUN[-1]
    for s in (-1, 1): m.add(rbox(.115, .150, .070, .024, 2), COPE, PLASTER, (e[0] - .012, 1.222, e[2] + s * .150))   # where it meets the round pool's rim
    m.add(grid(lambda u, v: (.090 - .030 * u, 1.166 - .012 * u * u, BZ - .118 + .236 * v), 3, 2), AQUA, TILE); medal(m, (e[0] + .33, 1.198, e[2] + .176), None, .046, COPE, '#fbf1de', PLASTER, PLASTER); return m, dict(ground=False, reach=.10, strength=.45)

def flume_water():   # a thin sheet down the channel, over the rim and into the round pool
    G = SLIDE[::3]; T = np.gradient(G, axis=0); T[:, 1] = 0; T /= np.linalg.norm(T, axis=1)[:, None]; S = np.stack([-T[:, 2], 0 * T[:, 0], T[:, 0]], 1); k = 9; V = np.array([p + s * .101 * o + [0, -.043 + .003 * o * o, 0] for p, s in zip(G, S) for o in np.linspace(-1, 1, k)])
    return Model().add((V, [[i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(len(G) - 1) for j in range(k - 1)]), (.04, .55, .62), 14, angle=100), dict(ground=False, strength=0)

def return_glass():   # its colour says where on it a place is, for the water that runs up inside (renderer.js): how far along, and which way round
    V, F = tube(PIPE[::2], L['tubeRadius'], 48, cap=False); n = len(V) // 48; a = np.tile(np.linspace(0, TAU, 48, endpoint=False), n)
    return Model().add((V, F), (1, 1, 1), ACRYLIC, shade=np.stack([np.repeat(np.linspace(0, 1, n), 48), .5 + .25 * np.cos(a), .5 + .25 * np.sin(a)], 1), angle=100), dict(ground=False, strength=0)
def return_fittings():
    m = Model(); r = L['tubeRadius']; T = np.gradient(PIPE, axis=0); near = [int(np.argmin(np.linalg.norm(PIPE[:, [0, 2]] - np.array(s)[[0, 2]], axis=1) + 9 * (np.abs(PIPE[:, 1] - s[1]) > .1))) for s in L['supports']]
    free = [i for i in (0, 9, 18, 27, 36, 50, 66, len(PIPE) - 1) if all(abs(i - n) > 5 for n in near)]
    for i in sorted(near + free):
        p, R = PIPE[i], frame(T[i]); big = i in (0, len(PIPE) - 1) or i in near; w = .034 if big else .020; o = r + (.026 if big else .018)
        m.add(lathe(fillet([(r - .004, -w), (o, -w), (o, w), (r - .004, w), (r - .004, -w)], [0, .009, .009, 0, 0], 2), 64), POST, PLASTIC, p, R, angle=60); m.add(torus(o - .001, .0062, 64, 6), '#dff4f2', LED, p, R, angle=100)
        if big:
            for s in (-1, 1): m.add(torus(o - .004, .0060, 64, 6), TEAL, PLASTIC, p + R @ np.array([0, s * (w - .010), 0]), R, angle=100)
            for j in range(6): a = TAU * (j + .5) / 6; bolt(m, p + R @ np.array([o * math.cos(a), w * .45, o * math.sin(a)]), R @ rot(0, -a) @ rot(0, 0, -math.pi / 2), .0075, POST, PLASTIC)
    for (x, y, z, g), i in zip(L['supports'], near):   # slim posts (52), a teal band at the foot, an arm reaching under the collar
        d = max(X0 - x, z - Z1); foot = np.array([x, z]) + (np.array([-1, 0]) if X0 - x > z - Z1 else np.array([0, 1])) * max(0, .125 - d) * (d < .125)   # its foot wholly on the coping, not over the water
        top = y - r - .012; h = top - g; q = np.array([x, z]) - foot; off = np.linalg.norm(q)
        m.add(lathe(fillet([(0, g - .01), (.052, g - .01), (.052, g + .020), (.034, g + .030), (.030, g + .085), (.026, g + h * .5), (.022, top - .05), (.032, top - .02), (.036, top + .010), (0, top + .010)], [0, .006, .008, .008, .02, 0, .01, .008, .006, 0], 3), 24), POST, PLASTIC, (foot[0], 0, foot[1]), angle=60)
        m.add(lathe(fillet([(.0315, g + .040), (.037, g + .040), (.036, g + .078), (.030, g + .078)], [0, .004, .004, 0], 2), 24), TEAL, PLASTIC, (foot[0], 0, foot[1]), angle=60); m.add(torus(.026, .005, 24, 7), TEAL, PLASTIC, (foot[0], top - .06, foot[1]), angle=100)
        t = unit(T[i] * [1, 0, 1]); arm = np.array([x, y - r * .80, z]) + t * .125 * (1 if i < 30 else -1); m.add(tube(smooth([(foot[0], top - .26, foot[1]), (mix(foot[0], arm[0], .25), top - .10, mix(foot[1], arm[2], .25)), (mix(foot[0], arm[0], .8), top - .02, mix(foot[1], arm[2], .8)), tuple(arm)], 5), .0095, 8), TEAL, PLASTIC, angle=100)
        if off > .01: m.add(tube([(foot[0], top - .005, foot[1]), (x, top + .012, z)], .017, 10), POST, PLASTIC, angle=100)
    i = 118; p, R = PIPE[i], frame(T[i]); o = r + .018; g = L['supports'][-1][3]   # before the mouth a saddle on the coping, and a rail from it along under the tube that holds the mouth's collar
    m.add(lathe(fillet([(r - .004, -.020), (o, -.020), (o, .020), (r - .004, .020), (r - .004, -.020)], [0, .009, .009, 0, 0], 2), 64), POST, PLASTIC, p, R, angle=60); a = np.array([X0 - .075, 0, p[2]])
    m.add(lathe(fillet([(0, g - .01), (.050, g - .01), (.050, g + .018), (.030, g + .028), (.024, p[1] - r - .02), (.034, p[1] - r + .012), (0, p[1] - r + .012)], [0, .006, .008, .012, .01, .006, 0], 3), 24), POST, PLASTIC, tuple(a), angle=60)
    N = [np.cross(np.cross(unit(T[k]), [0, 1, 0]), unit(T[k])) for k in range(i, len(PIPE))]; m.add(tube([PIPE[i + k] - unit(n) * (r + .015) for k, n in enumerate(N)][::3], .0105, 8), TEAL, PLASTIC, angle=100)
    i = 27; p = PIPE[i]; f = unit(np.array([.35, .15, 1])); f = unit(f - unit(T[i]) * (f @ unit(T[i]))); medal(m, p + f * (r + .030), frame_z(f), .060, POST, IVORY, PLASTIC, PLASTIC); return m, dict(ground=False, reach=.10, strength=.5)
def frame_z(f):
    """A matrix whose z column looks along f, its y as near up as it can be."""
    x = unit(np.cross([0, 1, 0], f)); return np.stack([x, np.cross(f, x), f], 1)

def architecture_lights():
    m = Model(); line = lambda P, r: m.add(tube(P, r, 5, cap=False), '#e8f6f4', LED, angle=100)
    for s in (-1, 1): Q = track(RUN, s * .112, .002); line(along(Q, .06)[0], .0075)
    D, _ = along(around(-.012), .07); D = D[(np.abs(D[:, 0] - MX) > .19) | (D[:, 1] < Z1 - .2)]; line([(x, 1.250, z) for x, z in D], .0085); line([(BX + .922 * math.cos(a), 1.196, BZ + .922 * math.sin(a)) for a in np.linspace(.20, TAU - .20, 84)], .0075)
    for x, y, z, _ in L['poolLights']:
        d = np.array([x - BX, 0, z - BZ])
        if np.linalg.norm(d) < 1: m.add(cyl(.040, .010, 24, .004), '#9ad6d0', LED, (x, y, z), frame(unit(np.array([0, 1, 0]) - unit(d) * .755)), angle=60); continue
        nx = 1 if abs(x - X0) < .1 else -1 if abs(x - X1) < .1 else 0; f = np.array([nx, 0, 0 if nx else (1 if z < -1 else -1)], float); m.add(cyl(.046, .010, 30, .003), '#b9c2c4', METAL, (x, y, z), frame(f), angle=60); m.add(cyl(.037, .012, 26, .002), '#3f6f74', PLASTIC, (x, y, z), frame(f), angle=60); m.add(cyl(.031, .017, 24, .006), '#9ad6d0', LED, (x, y, z), frame(f), angle=60)   # a steel ring, a dark gap, the lens
        for a in (0, math.pi / 2): m.add(rbox(.078, .005, .006, .002), '#b9c2c4', METAL, np.array([x, y, z]) + f * .0105, np.stack([np.cross([0, 1, 0], f), np.array([0., 1, 0]), f], 1) @ rot(0, 0, a))
    return m, dict(ground=False, strength=0)

def pool_ladder():   # 58
    m = Model(); z = KIT['ladder']; S = '#cfd2d4'
    for s in (-1, 1):
        zz = z + s * .130; P = smooth([(X1 + .155, TER + .012, zz), (X1 + .155, TER + .16, zz), (X1 + .135, TER + .262, zz), (X1 + .055, TER + .310, zz), (X1 - .030, TER + .262, zz), (X1 - .052, TER + .15, zz), (X1 - .052, 1.10, zz), (X1 - .052, FLOOR + .06, zz)], 4); m.add(tube(P, .0165, 12), S, METAL, angle=100); m.add(ball(.0195, 12, 8, 1.4), TEAL, PLASTIC, (X1 - .052, FLOOR + .052, zz), angle=100)
        m.add(lathe(fillet([(0, 0), (.046, 0), (.046, .010), (.026, .024), (.018, .040), (0, .040)], [0, .003, .004, .006, 0, 0], 2), 20), S, METAL, (X1 + .155, TER + .016, zz), angle=60); [bolt(m, (X1 + .155 + .035 * math.cos(a), TER + .028, zz + .035 * math.sin(a)), None, .0055, S, METAL) for a in np.arange(4) * TAU / 4 + .6]
    for y in (1.235, 1.120, 1.005, .890): m.add(rbox(.078, .020, .236, .008, 2), POST, PLASTIC, (X1 - .080, y, z)); m.add(rbox(.060, .006, .200, .002, 1), TEAL, PLASTIC, (X1 - .080, y + .011, z)); [m.add(rbox(.005, .003, .196, .001), lin(TEAL) * .7, PLASTIC, (X1 - .080 + d, y + .0148, z)) for d in (-.02, 0, .02)]
    return m, dict(ground=False, reach=.08)

def planters():
    m = Model()
    for s, E in zip((-1, 1), KIT['edge']): o = s * KIT['out']; stones(m, fillet([(o, E[0][1])] + [tuple(e) for e in E] + [(o, E[-1][1])], [0, .10] + [0] * (len(E) - 2) + [.10, 0], 4), TER + .118, .105, .16, .30, .006, seed=31 + s)
    lx, _, rx, F = KIT['lawn']   # a kerb where the stone steps down to the lawn and the sand
    for i, run in enumerate(([(X1 + .17, Z1 + .02), (rx - .02, Z1 + .02), (rx - .02, F + .04), (5.16, F + .04)], [(lx + .06, Z1 + .02), (X0 - .24, Z1 + .02)])): stones(m, fillet([(x, z) for x, z in run], [0, .09, .09, 0], 4) if len(run) > 2 else run, TER + .014, .17, .24, .36, .006, seed=41 + i)
    return m, dict(ground=False, reach=.10, strength=.5)
MODELS = dict(pool_structure=pool_structure, whirlpool_bowl=whirlpool_bowl, slide_flume=slide_flume, flume_water=flume_water, return_glass=return_glass, return_fittings=return_fittings, architecture_lights=architecture_lights, pool_ladder=pool_ladder, planters=planters)
