"""The duck mural on the left wall, after the owner's picture (.loop ref-user/mural.webp): puffed painted boards with a dark line round
each, ribbons of sea flowing over one another, curling breakers, ducks riding them, a sea floor painted below and a sky above.
Drawn on (u to the right, y up, d out of the wall) as one sees it from the courtyard; u = -z."""
from kit import *
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
INK, GLINT = '#1f2c3d', '#e4f6fd'
DEEP, MID, SKYB, TURQ, PALE = '#1b70bf', '#2f86d6', '#76b8ee', '#3fc0d0', '#93dbe8'
YEL, BEAK = '#fcc41c', '#f0812a'
R = rot(0, math.pi / 2)
def at(u, y, d): return R @ np.array([u, y, d])
def dense(o, step):
    """A closed outline with points no further apart than step."""
    o = np.asarray(o, float); out = []
    for a, b in zip(o, np.roll(o, -1, 0)): n = max(1, int(math.ceil(np.linalg.norm(b - a) / step))); out += [a + (b - a) * i / n for i in range(n)]
    return np.array(out)
def round_(pts, n=5):
    """A closed smooth outline through pts."""
    p = np.asarray(pts, float); q = np.vstack([p[-2:], p, p[:3]]); s = smooth(np.c_[q, np.zeros(len(q))], n)[:, :2]; return s[2 * n:2 * n + n * len(p)]
def gaps(p, o):
    """How far points p lie from the outline o."""
    a, e = o, np.roll(o, -1, 0) - o; l = np.maximum((e ** 2).sum(1), 1e-12); out = []
    for c in np.array_split(p, max(1, len(p) // 400)): w = c[:, None] - a[None]; k = np.clip((w * e).sum(2) / l, 0, 1); out.append(np.linalg.norm(w - e * k[:, :, None], axis=2).min(1))
    return np.concatenate(out)
def inside(p, o):
    a, b = o, np.roll(o, -1, 0); x, y = p[:, :1], p[:, 1:]; hit = (a[:, 1] > y) != (b[:, 1] > y); dy = b[:, 1] - a[:, 1]
    return ((hit & (x < a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / np.where(np.abs(dy) < 1e-12, 1, dy))).sum(1) % 2) == 1
def pillow(o, t, puff, w, most):
    """A board with this outline, t thick, its face swelling by puff within w of the rim. No back: it is on the wall."""
    a = sum(o[i - 1][0] * o[i][1] - o[i][0] * o[i - 1][1] for i in range(len(o))); o = o if a > 0 else o[::-1]
    e = np.roll(o, -1, 0) - np.roll(o, 1, 0); n = np.stack([-e[:, 1], e[:, 0]], 1) / np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]; pts = []
    for k in (.14, .42, .80):   # rings along the rim, where the face curves
        q = (o + n * w * k)[::1 if k < .2 else 2]; g = gaps(q, o); pts.append(q[(g > w * k * .93) & inside(q, o)])
    lo, hi = o.min(0), o.max(0); gx, gy = np.meshgrid(np.arange(lo[0] + most / 2, hi[0], most), np.arange(lo[1] + most / 2, hi[1], most)); q = np.stack([gx.ravel(), gy.ravel()], 1)
    if len(q): q = q[inside(q, o)]
    if len(q): pts.append(q[gaps(q, o) > w * .95])
    co = np.vstack([o] + pts); k = len(o); P, _, T, src, *_ = delaunay_2d_cdt([Vector(c) for c in co], [(i, (i + 1) % k) for i in range(k)], [], 0, 1e-7); P = np.array([tuple(p) for p in P]); odd = [i for i, q in enumerate(src) if not q]
    if odd: print('MODEL mural: an outline crosses itself near', np.round(P[odd[0]], 2)); co = np.vstack([co, P[odd]])   # (a crossing: a point of its own)
    src = np.array([q[0] if q else len(co) - len(odd) + odd.index(i) for i, q in enumerate(src)])
    h = lambda p: t + puff * (1 - (1 - np.clip(gaps(np.atleast_2d(p), o) / w, 0, 1)) ** 2) ** .5
    V = np.vstack([np.c_[co, h(co)], np.c_[o, np.zeros(k)]]); T = np.array(T); c = P[T].mean(1); T = T[inside(c, o)]; F = []
    for a in T: p, q, r = P[a[0]], P[a[1]], P[a[2]]; s = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); F += [[int(src[i]) for i in (a if s > 0 else a[::-1])]] if abs(s) > 1e-11 else []
    b = len(co); F += [[b + i, b + (i + 1) % k, (i + 1) % k, i] for i in range(k)]; return (V, F), h
class Mural:
    def __init__(s): s.m = Model()
    def line(s, pts, d, r=.0072, color=INK, taper=0.0, seg=4, flat=.75):
        """A painted line over the relief: d a depth or a function of the points; taper thins its ends."""
        p = np.asarray(pts, float); z = d(p) if callable(d) else np.full(len(p), d); k = np.linspace(0, 1, len(p)); w = r * (1 - taper * (1 - np.sin(math.pi * k) ** .6))
        s.m.add(tube([at(u, y, q) for (u, y), q in zip(p, z)], np.maximum(w, .0012), seg, flat=(1, flat), up=R @ np.array([0, 0, 1.0])), color, PAINT, angle=180)
    def board(s, o, d, color, t=.012, puff=.012, w=.045, most=.075, ink=.0072, step=.035, shade=None):
        """One painted board, its dark line on the rim; returns the depth of its face at points (u, y)."""
        o = dense(o, step); shape, h = pillow(o, t, puff, w, most); s.m.add(shape, color, PAINT, at(0, 0, d), R, angle=62, shade=shade and (lambda q: shade(np.stack([-q[:, 2], q[:, 1]], 1))))
        if ink: s.line(np.vstack([o, o[:2]]), d + t, ink)
        return lambda p: d + h(p)
    def dot(s, u, y, d, r, color, flat=.5, ry=None): V, F = ball(1, *((12, 6) if r > .005 else (6, 4))); s.m.add((V * [r, ry or r, r * flat], F), color, PAINT, at(u, y, d), R, angle=100)
    # ----- what is painted -----
    def duck(s, u, y, k, side, d, puff=.034, tilt=0.0):
        """k wide, facing side (1: to the right), traced off the picture's first duck."""
        c, q = math.cos(tilt), math.sin(tilt); to = lambda p: np.array([[u + side * (c * a - q * b) * k, y + (q * a + c * b) * k] for a, b in (np.asarray(p, float) - [615, 430]) * [1 / 132, -1 / 132]])
        body = round_(to([(640, 366), (661, 374), (673, 392), (672, 410), (662, 426), (657, 438), (665, 454), (666, 471), (655, 485), (630, 491), (600, 488), (575, 478), (561, 460), (556, 437), (552, 409), (564, 413), (580, 425), (600, 430), (611, 420), (601, 403), (600, 385), (611, 372), (626, 366)]), 4)
        lift = lambda p: 1.0 + .10 * ss(y - .35 * k, y + .45 * k, p[:, 1]); warm = lambda p: np.stack([lift(p), lift(p) * (.93 + .07 * ss(y - .4 * k, y, p[:, 1])), lift(p) * .92], 1)
        on = s.board(body, d, YEL, .010, puff, .21 * k, .05 * max(k, .2) / .3, shade=warm, step=.030)
        s.line(smooth(np.c_[to([(618, 437), (594, 432), (572, 434), (581, 444), (576, 451), (589, 457), (590, 465), (606, 470), (622, 462), (629, 447)]), np.zeros(10)], 5)[:, :2], lambda p: on(p) + .001, .0058, INK, .55)
        b = s.board(round_(to([(655, 399), (666, 392), (684, 407), (689, 414), (673, 420), (662, 430), (654, 422)]), 4), d + .014, BEAK, .010, puff * .55, .06 * k, .05, ink=.0056, step=.02); s.line(smooth(np.c_[to([(657, 411), (670, 411), (686, 413)]), np.zeros(3)], 4)[:, :2], lambda p: b(p) + .001, .0040, INK, .5)
        e = to([(646, 394)])[0]; z = on(e)[0]; s.dot(e[0], e[1], z, .034 * k, INK, .4, .046 * k); s.dot(e[0] + .010 * k, e[1] + .018 * k, z + .012 * k, .012 * k, '#ffffff', .5)
        s.line(to([(622, 374), (613, 380), (609, 391)]), lambda p: on(p) + .0005, .0062, '#fff0a8', .7)   # the light on its head
    def board_(s, u, y, l, a, d, color, stripe):   # a surfboard, seen from its side
        t = np.linspace(0, TAU, 40, endpoint=False); p = np.stack([np.cos(t) * l / 2, np.sin(t) * l * .085 * (1 - .25 * np.cos(t))], 1); r = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]); on = s.board(p @ r + [u, y], d, color, .012, .014, .04, .06, step=.03)
        for k in (-.022, .012): s.line(np.array([(x, k * (1 - (2 * x / l) ** 2)) for x in np.linspace(-l * .43, l * .43, 12)]) @ r + [u, y], lambda q: on(q) + .0004, .0075, stripe, .5)
    def spiral(s, c, r, a0, turns, on, side=1, color=GLINT):
        k = np.linspace(0, 1, int(22 * turns)); a = a0 + side * TAU * turns * k; q = r * (1 - k * .93) ** 1.25; p = np.stack([c[0] + q * np.cos(a), c[1] + q * np.sin(a)], 1); s.line(p, lambda x: on(x) + .001, .0068, INK, 0)
        g = np.linspace(.12, .46, 14); a = a0 + side * TAU * turns * g; q = r * (1 - g * .93) ** 1.25 * 1.0 + r * .13 * (1 - g); s.line(np.stack([c[0] + q * np.cos(a), c[1] + q * np.sin(a)], 1), lambda x: on(x) + .001, .0062, color, .8)
    def roller(s, cu, cy, r, l, tail, d, color=DEEP, inner=TURQ, side=1):
        """A long wave running in from its thin tail and rolling up into a hook of radius r, a paler one curling inside it."""
        f = lambda p: [(cu + side * (x - cu), y) for x, y in p]; g = lambda a, q: (cu + r * q * math.cos(math.radians(a)), cy + r * q * math.sin(math.radians(a))); z = lambda p: smooth(np.c_[np.array(p), np.zeros(len(p))], 6)[:, :2]
        low = z([(cu - l, tail), (cu - .82 * l, tail + .050), (cu - .60 * l, tail + .030), (cu - .38 * l, (tail + cy) / 2 - .62 * r), (cu - .92 * r, cy - .93 * r), g(-90, 1)]); arc = np.array([g(q, 1) for q in np.linspace(-90, 158, 30)][1:]); lip = np.array([g(q, w) for q, w in ((166, .93), (166, .82), (150, .74), (120, .67), (85, .61), (45, .57), (5, .55), (-35, .54), (-75, .55), (-110, .60))]); p = g(-132, .68)
        crest = lambda up: z([(cu - 1.02 * r, cy - .30 * r + up * .52 * r), (cu - .40 * l, (tail + cy) / 2 + .26 * r + up * .60 * r), (cu - .62 * l, tail + .115 + up * .075), (cu - .82 * l, tail + .110 + up * .040), (cu - l, tail + .012)])
        o = [g(q, .70) for q in np.linspace(-125, 158, 26)]; inn = s.board(f(np.vstack([z([(cu - l * .96, tail), (cu - .5 * l, tail), g(-140, .8), o[0]]), o[1:], crest(1.0)[:-6]])), d - .009, inner, .014, .012, .040, .06, step=.034, shade=lambda q: .90 + .22 * ss(cy - .5 * r, cy + r, q[:, 1])); s.spiral((cu, cy), r * .66, math.radians(158) if side > 0 else math.pi - math.radians(158), 1.5, inn, side)
        on = s.board(f(np.vstack([low, arc, lip, [p], crest(0)])), d, color, .016, .018, .050, .07, step=.034, shade=lambda q: .90 + .26 * ss(cy - r, cy + r, q[:, 1])); q = lambda a, b, n: (np.linspace(a, b, n) * (len(low) - 1)).astype(int)
        s.line(f(low[q(.40, .74, 14)] + [0, .034]), lambda x: on(x) + .001, .0088, GLINT, .85); s.line(f(low[q(.80, .87, 5)] + [0, .034]), lambda x: on(x) + .001, .0078, GLINT, .85); s.line(f([g(a_, .84) for a_ in np.linspace(-38, 34, 10)]), lambda x: on(x) + .001, .0078, GLINT, .85); s.line(f([g(a_, .86) for a_ in np.linspace(62, 118, 9)]), lambda x: on(x) + .001, .0075, GLINT, .85)
    def curl(s, c, r, a0, d, color, side=1):   # a round curl on its own, rising out of the ribbons
        on = s.board([(c[0] + r * math.cos(a), c[1] + r * math.sin(a)) for a in np.linspace(0, TAU, 44, endpoint=False)], d, color, .014, .016, .06, .07, shade=lambda q: .92 + .22 * ss(c[1] - r, c[1] + r, q[:, 1])); s.spiral(c, r * .97, a0, 2.4, on, side)
    def breaker(s, u, y, k, d, side=1):
        """The great wave: a blue back rearing up, its pale cap folding over to a tip with a second small curl under it."""
        to = lambda p: np.array([[u + side * a * k, y + b * k] for a, b in (np.asarray(p, float) - [450, 440]) * [1 / 170, -1 / 170]])
        s.board(round_(to([(372, 392), (374, 340), (392, 304), (430, 280), (470, 288), (462, 322), (444, 350), (440, 384), (450, 412), (470, 436), (490, 462), (494, 520), (440, 540), (366, 530), (350, 480), (366, 434)]), 4), d, MID, .014, .014, .05, .08, shade=lambda q: .88 + .26 * ss(y - .2 * k, y + .9 * k, q[:, 1]))
        on = s.board(round_(to([(370, 384), (374, 334), (398, 297), (438, 275), (482, 272), (516, 290), (531, 318), (526, 344), (506, 353), (488, 343), (466, 324), (438, 323), (410, 334), (388, 356)]), 4), d + .013, PALE, .014, .022, .06, .06, step=.028); s.line(smooth(np.c_[to([(392, 330), (414, 303), (450, 289), (486, 290)]), np.zeros(4)], 6)[:, :2], lambda p: on(p) + .001, .0085, '#ffffff', .8)
        o2 = s.board(round_(to([(446, 400), (447, 374), (462, 360), (484, 361), (500, 372), (507, 388), (498, 398), (486, 390), (474, 394), (472, 410), (484, 436), (462, 440)]), 4), d + .012, SKYB, .012, .014, .04, .05, step=.022, ink=.0058)
        for q in ([(384, 420), (386, 380), (398, 352)], [(404, 446), (402, 408), (410, 376)], [(424, 452), (420, 420), (424, 392)]): s.line(smooth(np.c_[to(q), np.zeros(3)], 6)[:, :2], d + .0285, .0062, GLINT, .85)
        for a, b, z, an in ((342, 327, .26, .5), (556, 297, .20, 0), (546, 330, .22, -.5), (528, 366, .16, 0)): p = to([(a, b)])[0]; s.drop(p[0], p[1], z * k, d - .004, side * an)
    def drop(s, u, y, k, d, a=0.0):
        t = np.linspace(0, TAU, 18, endpoint=False); p = np.stack([np.sin(t) * .19 * (1 - .55 * ss(-.2, 1, np.cos(t))), np.cos(t) * .5], 1) * k; r = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]); s.board(p @ r + [u, y], d, SKYB, .008, .008, .03, .05, ink=.0052, step=.02)
    def cloud(s, u, y, k, d=.004):
        bumps = [(-.27, -.03, .10), (-.15, .035, .125), (.01, .085, .155), (.17, .03, .125), (.29, -.03, .095), (0, -.05, .115), (.13, -.055, .10), (-.13, -.055, .10)]; o = []
        for a in np.linspace(0, TAU, 84, endpoint=False):   # the outermost of the bumps, all round
            e = np.array([math.cos(a), math.sin(a) * .62]); e /= np.linalg.norm(e); best = 0
            for x, z, q in bumps: b = e @ [x, z]; g = b * b - (x * x + z * z - q * q); best = max(best, b + math.sqrt(g)) if g >= 0 else best
            o.append((u + e[0] * best * k, y + e[1] * best * k))
        s.board(o, d, '#f7fcff', .012, .020, .07 * k / .8, .06, step=.022, shade=lambda q: mix(np.array([.70, .87, .98]), np.ones(3), ss(y - .13 * k, y + .02 * k, q[:, 1] + .05 * k * np.sin((q[:, 0] - u) * 20 / k))[:, None]))
    def sun(s, u, y, r, d=.004):
        o = [(u + q * math.cos(a), y + q * math.sin(a)) for i in range(20) for a, q in [(math.pi / 2 + TAU * i / 20, r * (1.62 if i % 2 == 0 else 1.12))]]; s.board(o, d, '#f28a24', .012, .008, .04, .06, step=.04)
        on = s.board([(u + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, TAU, 48, endpoint=False)], d + .012, '#fdc62c', .012, .038, r * .8, .045, shade=lambda q: .96 + .12 * ss(y - r, y + r, q[:, 1])); z = lambda a, b: on(np.array([[a, b]]))[0]
        for k in (-1, 1): s.dot(u + k * .30 * r, y + .16 * r, z(u + k * .30 * r, y + .16 * r), .062 * r, INK, .4, .092 * r); s.dot(u + k * .58 * r, y - .14 * r, z(u + k * .58 * r, y - .14 * r) - .002, .135 * r, '#f58a58', .22)
        s.line([(u + .24 * r * math.sin(a), y - .06 * r - .22 * r * math.cos(a)) for a in np.linspace(-1.15, 1.15, 12)], lambda p: on(p) + .001, .0062, INK, .4)
    def star(s, u, y, r, d, color, a0=.2):
        on = s.board(round_([(u + q * math.cos(a), y + q * math.sin(a)) for i in range(10) for a, q in [(math.pi / 2 + a0 + TAU * i / 10, r * (1 if i % 2 == 0 else .46))]], 4), d, color, .010, .018, r * .32, .05, step=.022)
        for i in range(5):
            for q in (.24, .46, .66): a = math.pi / 2 + a0 + TAU * i / 5; p = (u + q * r * math.cos(a), y + q * r * math.sin(a)); s.dot(*p, on(np.array([p]))[0], .034 * r, lin(color) * .62, .4)
    def fish(s, u, y, k, side, color, fin, d=.003):
        f = lambda p: [(u + side * a * k, y + b * k) for a, b in p]; z = lambda p, on, r=.0050: s.line(smooth(np.c_[np.array(f(p)), np.zeros(len(p))], 5)[:, :2], lambda q: on(q) + .001, r, INK, .4)
        t = s.board(round_(f([(-.30, 0), (-.40, .09), (-.55, .17), (-.50, .02), (-.56, -.13), (-.41, -.08)]), 4), d, fin, .008, .008, .03, .05, ink=.0056, step=.02); s.board(round_(f([(-.10, .16), (.02, .27), (.17, .25), (.16, .14)]), 4), d, fin, .008, .008, .03, .05, ink=.0056, step=.02); s.board(round_(f([(-.06, -.15), (-.13, -.27), (.02, -.24), (.07, -.15)]), 4), d, fin, .008, .008, .03, .05, ink=.0056, step=.02)
        on = s.board(round_(f([(.46, .01), (.38, .11), (.20, .18), (0, .18), (-.20, .10), (-.34, .02), (-.34, -.03), (-.20, -.11), (0, -.18), (.20, -.17), (.38, -.08)]), 4), d + .006, color, .010, .022, .10 * k / .3, .05, ink=.0062, step=.022, shade=lambda q: .90 + .20 * ss(y - .15 * k, y + .15 * k, q[:, 1]))
        z([(.18, .15), (.12, .02), (.17, -.13)], on); z([(.04, .04), (-.09, .05), (-.13, -.02), (-.03, -.06), (.04, -.02)], on); z([(.44, -.02), (.37, -.045), (.32, -.03)], on, .0042); p = f([(.29, .055)])[0]; s.dot(*p, on(np.array([p]))[0], .026 * k, INK, .5, .034 * k)
        for a, b, r in ((.56, .16, .030), (.50, .27, .020), (.62, .30, .040)): p = f([(a, b)])[0]; s.board([(p[0] + r * k * math.cos(q), p[1] + r * k * math.sin(q)) for q in np.linspace(0, TAU, 14, endpoint=False)], d, SKYB, .006, .006, .02, .05, ink=.0042, step=.02)
    def shell(s, u, y, k, color, d=.003):
        o = [(u + k * .5 * math.sin(a) * (1 + .035 * math.cos(9 * a)), y + k * (.52 * math.cos(a) * (1 + .035 * math.cos(9 * a)) - .06)) for a in np.linspace(-2.0, 2.0, 46)] + [(u + .13 * k, y - .42 * k), (u + .16 * k, y - .52 * k), (u - .16 * k, y - .52 * k), (u - .13 * k, y - .42 * k)]; on = s.board(o, d, color, .010, .022, .16 * k, .05, step=.02, shade=lambda q: .88 + .22 * ss(y - .4 * k, y + .4 * k, q[:, 1]))
        for a in np.linspace(-1.25, 1.25, 6): s.line([(u + .05 * k * math.sin(a) + b * k * .44 * math.sin(a), y - .36 * k + b * k * (.40 + .40 * math.cos(a))) for b in np.linspace(.06, 1, 7)], lambda p: on(p) + .001, .0045, INK, .5)
    def conch(s, u, y, k, color, d=.003):
        on = s.board(round_([(u + a * k, y + b * k) for a, b in ((-.48, -.02), (-.36, .15), (-.12, .22), (.08, .17), (.13, .13), (.26, .12), (.29, .06), (.40, .05), (.42, -.01), (.54, -.04), (.41, -.08), (.29, -.09), (.26, -.13), (.12, -.14), (-.02, -.23), (-.24, -.24), (-.42, -.14))], 4), d, color, .010, .024, .12 * k / .3, .05, step=.022)
        for q in ([(.11, .14), (.06, .0), (.10, -.14)], [(.27, .10), (.235, 0), (.26, -.11)], [(.41, .035), (.385, -.02), (.40, -.075)], [(-.44, -.03), (-.26, -.06), (-.06, -.02), (.04, .08)]): s.line(smooth(np.c_[np.array([(u + a * k, y + b * k) for a, b in q]), np.zeros(len(q))], 5)[:, :2], lambda p: on(p) + .001, .0046, INK, .4)
    def weed(s, u, y, k, color='#79c25a', d=.003, seed=1):
        g = rng(seed)
        for i, (x, h, lean) in enumerate(((-.17, .62, -.16), (.17, .56, .17), (-.07, .86, -.05), (.08, 1.0, .05))):
            t = np.linspace(0, 1, 17); c = np.stack([x * .35 + (x * .65 + lean) * t ** .8 + .042 * np.sin(t * 11 + g.uniform(0, 6)) * ss(0, .3, t), t * h], 1); n = np.gradient(c, axis=0); n = np.stack([-n[:, 1], n[:, 0]], 1) / np.linalg.norm(n, axis=1)[:, None]; w = (.050 * (1 - .30 * t) * (1 - ss(.86, 1.02, t)))[:, None] + .006
            on = s.board(np.vstack([c + n * w, (c - n * w)[::-1]]) * k + [u, y], d + .004 * i, lin(color) * (.90 + .06 * i), .008, .012, .04 * k, .06, ink=.0060, step=.036); s.line((c * k + [u, y])[2:-3], lambda p: on(p) + .001, .0044, lin(color) * .62, .5)
    def turtle(s, u, y, k, side, d):
        f = lambda p: [(u + side * a * k, y + b * k) for a, b in p]; g, sh = '#8fce63', '#4f9a4e'
        for p in ([(.12, -.06), (.24, -.16), (.36, -.38), (.30, -.42), (.18, -.30), (.05, -.16)], [(-.30, -.14), (-.42, -.24), (-.50, -.36), (-.38, -.33), (-.20, -.20)], [(-.10, -.20), (-.12, -.32), (-.20, -.40), (-.04, -.36), (.03, -.22)], [(.18, .02), (.34, .10), (.40, .24), (.52, .30), (.64, .24), (.66, .12), (.56, .02), (.42, -.02), (.26, -.12)]): on = s.board(round_(f(p), 4), d, g, .012, .018, .07 * k / .4, .05, ink=.0060, step=.022)
        p = f([(.55, .19)])[0]; s.dot(*p, on(np.array([p]))[0], .020 * k, INK, .5, .028 * k); s.line(np.array(f([(.64, .11), (.58, .075), (.52, .085)])), lambda q: on(q) + .001, .0042, INK, .4); s.board(round_(f([(-.42, -.14), (-.10, -.24), (.22, -.14), (.25, -.08), (-.44, -.08)]), 4), d + .005, '#e9c56c', .012, .010, .03, .05, ink=.0056, step=.024)
        on = s.board(round_(f([(-.44, -.10), (-.38, .10), (-.20, .25), (0, .27), (.17, .18), (.25, .02), (.24, -.08), (0, -.15), (-.24, -.15)]), 4), d + .009, sh, .012, .036, .16 * k, .05, step=.024, shade=lambda q: .86 + .30 * ss(y - .1 * k, y + .3 * k, q[:, 1]))
        for q in ([(-.20, .12), (-.02, .15), (.08, .04), (.0, -.07), (-.18, -.07), (-.27, .03), (-.20, .12)], [(-.20, .12), (-.23, .23)], [(-.02, .15), (.02, .26)], [(.08, .04), (.24, .04)], [(.0, -.07), (.02, -.15)], [(-.18, -.07), (-.22, -.15)], [(-.27, .03), (-.42, .02)]): s.line(dense_open(f(q)), lambda p: on(p) + .001, .0050, INK, 0)
    def isle(s, u, y, k, d):
        s.board(round_([(u + a * k, y + b * k) for a, b in ((-.62, -.06), (-.44, .12), (-.18, .22), (.10, .23), (.36, .14), (.60, -.06), (.3, -.12), (-.3, -.12))], 4), d, '#f6cf83', .010, .016, .06, .06, step=.03)
        for x, h, lean in ((-.14, .52, -.10), (.16, .72, .06)):
            t = np.linspace(0, 1, 11); c = np.stack([x + lean * t ** 1.6, .16 + h * t], 1); w = (.036 - .012 * t)[:, None] * [1, 0]; on = s.board(np.vstack([c - w, (c + w)[::-1]]) * k + [u, y], d + .010, '#c98a4b', .010, .010, .03, .05, ink=.0056, step=.03)
            for q in range(1, 10, 2): s.line((c[q] + np.array([(-.03, .008), (0, -.004), (.03, .008)])) * k + [u, y], lambda p: on(p) + .001, .0036, INK, .3)
            for i, a in enumerate((2.95, 2.25, 1.35, .75, .12, -.35, 3.5)):
                e = np.array([math.cos(a), math.sin(a)]); n = np.array([-e[1], e[0]]) * (1 if e[0] < 0 else -1); l = .30 if i < 5 else .24; q = np.linspace(0, 1, 9); mid = c[-1] + np.outer(q * l, e) - np.outer(np.zeros(9), n) + np.stack([np.zeros(9), -.17 * q ** 2], 1); z = (.050 * np.sin(math.pi * np.clip(q * .92 + .08, 0, 1)) ** .7)[:, None] * n
                jag = np.where(np.arange(9) % 2 == 1, .55, 1.0)[:, None]; on = s.board(np.vstack([mid + z * .8, (mid - z * 1.15 * jag)[::-1]]) * k + [u, y], d + .018 + .002 * i, lin('#47ad4b') * (.88 + .05 * (i % 4)), .008, .010, .03, .05, ink=.0052, step=.03)
            for a in (-.028, .030): s.dot(*((c[-1] + [a, -.03]) * k + [u, y]), d + .036, .032 * k, '#a5652f', .6)
def dense_open(p): p = np.asarray(p, float); return np.vstack([p[i] + (p[i + 1] - p[i]) * k for i in range(len(p) - 1) for k in (0, .34, .67)] + [p[-1:]])

def mural():
    s = Mural(); L, H = -3.52, 3.62
    top = lambda k, u: .800 - .094 * k + (.058 + .016 * np.sin(u * .9 + k)) * np.sin(u * 3.55 - .95 * k + .55) + .030 * np.sin(u * 1.55 + .8 * k + 1.0) + .010 * np.sin(u * 8.3 + 1.7 * k)
    tones = [(MID, 1), (TURQ, 1), (SKYB, 1), (MID, .96), (SKYB, .94), (DEEP, 1.02)]; g = rng(6)
    for k, (color, f) in enumerate(tones):   # ribbons of sea, each over the last, their ends rounded and none level with the next
        a, b = L + (.06, .0, .10, .03, .13, .05)[k], H - (.05, .12, .0, .09, .04, .14)[k]; us = np.linspace(a, b, 132); t = top(k, us); low = .42 * top(k + 1, us) + .58 * top(k + 2, us) if k < 4 else top(k + 1, us) - (.045 if k == 4 else -.012 + .020 * np.sin(us * 2.9 + 1)); low = np.minimum(low, t - .035); end = lambda i, sg: [(us[i] + sg * .075 * math.sin(q), (t[i] + low[i]) / 2 + (t[i] - low[i]) / 2 * math.cos(q)) for q in np.linspace(.32, math.pi - .32, 8)]
        on = s.board(np.vstack([np.c_[us, t], end(-1, 1), np.c_[us, low][::-1], end(0, -1)[::-1]]), .009 * k, color, .014, .012, .040, .095, step=.056, shade=(lambda k: lambda q: f * (.84 + .28 * ss(-.15, .0, q[:, 1] - top(k, q[:, 0]))))(k))
        for c in np.arange(a + .20 + .35 * (k % 3) / 3, b - .5, .92 if k % 2 else 1.06):   # strokes of light under the crest
            u0 = c + g.uniform(-.12, .12); w = g.uniform(.18, .40); q = np.linspace(u0, u0 + w, 11); s.line(np.c_[q, top(k, q) - .032], lambda p: on(p) + .0008, .0078, GLINT, .85, 5); q = np.linspace(u0 + w + .045, u0 + w + .085, 3); s.line(np.c_[q, top(k, q) - .032], lambda p: on(p) + .0008, .0066, GLINT, .7, 5)
    y = lambda k, u: float(top(k, u))
    s.breaker(-2.72, y(0, -2.72) + .03, .47, -.013); s.breaker(.78, y(0, .78) + .02, .40, -.013)
    s.curl((-1.06, y(3, -1.06) + .10), .160, math.pi, .040, MID); s.curl((3.24, y(1, 3.24) + .09), .170, math.pi * .9, .024, SKYB); s.curl((2.06, y(3, 2.06) + .10), .165, math.pi, .042, SKYB)
    s.roller(-1.72, .275, .185, 1.55, .27, .064); s.roller(-.12, .245, .170, 1.25, .25, .066, MID, SKYB); s.roller(1.46, .265, .190, 1.30, .27, .064); s.roller(3.00, .250, .180, 1.35, .24, .066, DEEP, TURQ)
    for u, v, z, side, d, puff, tilt in ((-2.10, y(0, -2.10) + .13, .37, 1, .010, .026, .04), (-2.44, y(2, -2.44) + .085, .34, 1, .034, .040, -.05), (-2.12, .345, .33, 1, .080, .042, .06), (-.40, y(1, -.40) + .165, .36, -1, .034, .044, .06), (-.50, .330, .32, 1, .080, .042, -.03), (1.26, y(0, 1.26) + .115, .30, -1, .010, .026, -.05), (1.04, .350, .33, 1, .080, .042, .04),
            (1.72, y(1, 1.72) + .160, .34, -1, .034, .044, -.10), (2.60, .325, .32, 1, .080, .042, .05), (2.72, y(1, 2.72) + .09, .29, -1, .022, .036, .03)): s.duck(u, v, z, side, d, puff, tilt)
    s.board_(-.42, y(1, -.42) + .005, .58, .10, .030, '#fbd35a', '#f08a3c'); s.board_(1.74, y(1, 1.74) + .005, .54, .24, .030, '#f58a9c', '#d2476a'); s.turtle(-3.10, y(3, -3.10) + .06, .42, 1, .042)
    s.isle(2.66, y(0, 2.66) + .02, .44, -.004); s.star(-1.10, y(0, -1.10) + .05, .110, .016, '#f4684f', .1)
    for u, dy, k, a in ((-1.86, .24, .10, -.9), (-1.80, .16, .085, -1.2), (-1.88, .11, .07, -1.4), (-.93, .11, .085, -.6), (-.90, .04, .07, -1.0), (1.02, .19, .085, .8), (1.06, .12, .07, 1.1), (3.50, .16, .10, -.6), (3.54, .06, .08, -1.1)): s.drop(u, y(0, u) + dy, k, .002, a)
    s.sun(-1.46, 1.170, .138); s.cloud(-1.86, 1.150, .58, .001); s.cloud(-1.03, 1.180, .56, .020); s.cloud(-.16, 1.200, .46); s.cloud(1.60, 1.180, .54); s.cloud(3.22, 1.170, .42); s.cloud(.30, 1.140, .30)
    f = -.145; s.weed(-2.62, f, .40, seed=2); s.weed(-1.18, f, .34, '#86c95f', seed=5); s.weed(.58, f, .36, seed=8); s.weed(2.10, f, .33, '#86c95f', seed=9); s.weed(3.46, f, .46, '#6fb560', seed=11)
    for a in ((-3.16, .125, .31, 1, '#7fd3c4', '#56b3b0'), (-.92, .085, .30, -1, '#f59a3f', '#f7b65a'), (.72, .110, .28, 1, '#8d86cf', '#aaa4e2'), (2.36, .080, .29, -1, '#f59a3f', '#f7b65a')): s.fish(*a)
    s.star(-2.98, -.045, .100, .003, '#f58296', .25); s.star(1.80, -.030, .100, .003, '#f58a35', -.15); s.star(.18, -.035, .090, .003, '#f58296', .4); s.shell(-2.06, -.045, .175, '#f6a5b6'); s.shell(1.02, -.055, .165, '#b7a3ea'); s.shell(2.78, -.050, .165, '#f6a5b6'); s.conch(-.60, -.060, .27, '#ee9cc0'); s.conch(1.42, -.075, .21, '#e6b06a')
    return s.m, dict(ground=False, reach=.10, strength=.55)
MODELS = dict(mural=mural)
