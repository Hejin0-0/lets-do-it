"""What people brought: the floats (31, 33, 34), ball (05), life ring (07), pail (08), boards (09), driftwood (42), shells (49),
starfish (41), sandcastle (39), noodles (48), folded towels (06), radio (35) and cooler (36)."""
from kit import *
CORAL, YOLK, PINKY, BLACK, MINT, SANDY = '#ef6f61', '#f7bd3a', '#f4728c', '#2c2422', '#7cc8a4', '#dcae6a'

def egg(m, c, s, color, R=None, kind=VINYL, seg=14, rings=9):
    V, F = ball(1, seg, rings); return m.add((V * np.array(s), F), color, kind, c, R, angle=100)
def hoop(m, R, r, color, seg=84, rs=20, pleats=14):
    """The float's tube, pinched a little at each of its seams."""
    V, F = [], []
    for i in range(seg):
        a = TAU * i / seg; k = 1 - .035 * abs(math.cos(a * pleats / 2)) ** 24
        for j in range(rs): b = TAU * j / rs; q = R + r * k * math.cos(b); V.append((q * math.cos(a), r * k * math.sin(b), -q * math.sin(a)))
    for i in range(seg):
        for j in range(rs): F.append([i * rs + j, (i + 1) % seg * rs + j, (i + 1) % seg * rs + (j + 1) % rs, i * rs + (j + 1) % rs])
    return m.add((np.array(V), F), color, VINYL, angle=100)
def stripe(m, R, r, b, color, w=.005): return m.add(torus(R + (r + .0006) * math.cos(b), w, 84, 6, (.5, 1)), color, VINYL, (0, (r + .0006) * math.sin(b), 0), angle=100)
def eyes(m, c, r, z):
    for s in (-1, 1): egg(m, np.array(c) + [0, 0, s * z], (r, r * 1.25, r * .5), BLACK, None, PLASTIC, 10, 7); egg(m, np.array(c) + [r * .35, r * .5, s * (z + r * .38)], (r * .32, r * .36, r * .2), '#ffffff', None, PLASTIC, 7, 5)

def feather(m, root, R, L, W, T, color):
    """A plump blown-up feather: from its root back along -x, broadest past the middle."""
    V, F = ball(1, 18, 11); t = (1 - V[:, 0]) / 2; return m.add((np.stack([-L * t, V[:, 1] * W * (.62 + .55 * t) - .10 * L * t * t, V[:, 2] * T], 1), F), color, VINYL, root, R, angle=100)

def along(path, p):
    """Which stretch of a path the middle of a tube's face lies by: a colour that changes there changes in a clean ring."""
    q = np.asarray(path); return int(np.argmin(np.linalg.norm((q[1:] + q[:-1]) / 2 - p, axis=1)))

def flamingo():
    m = Model(); hoop(m, .3, .103, PINKY); P = smooth([(.300, .02, 0), (.352, .13, 0), (.338, .26, 0), (.282, .365, 0), (.262, .455, 0), (.292, .535, 0), (.352, .560, 0)], 5); m.add(tube(P, np.interp(np.linspace(0, 1, len(P)), [0, .16, .4, .6, .75, .9, 1], [.094, .080, .058, .046, .043, .052, .056]), 16), PINKY, VINYL, angle=100)
    egg(m, (.352, .562, 0), (.078, .068, .062), PINKY); B = smooth([(.405, .562, 0), (.440, .550, 0), (.466, .520, 0), (.470, .482, 0)], 4); m.add(tube(B, np.interp(np.linspace(0, 1, len(B)), [0, .4, .8, 1], [.036, .032, .021, .008]), 12), lambda p: '#f7b7a8' if along(B, p) < 7 else BLACK, VINYL, angle=100); m.add(torus(.0350, .0050, 28, 8), '#f4a99c', VINYL, (.411, .5605, 0), frame(unit(np.array([.035, -.012, 0]))), angle=100); eyes(m, (.372, .585, 0), .0125, .054)
    for s in (-1, 1):   # a wing: a full shoulder, two paler feathers under it, laid along the tube
        for i, (dx, dy, dz, a, L, W, c) in enumerate(((.115, .062, .338, .10, .300, .060, PINKY), (.080, .020, .372, -.02, .235, .050, '#f98fa4'), (.035, -.022, .384, -.12, .170, .040, '#f98fa4'))): feather(m, (dx, dy, s * dz), rot(0, s * -.30) @ rot(s * -.45) @ rot(0, 0, a), L, W, .034, c)
    for i, z in enumerate((-.060, .060, 0)): feather(m, (-.330, .075, z * .5), rot(0, z * 7) @ rot(0, 0, -.95 - .12 * (i == 2)), .150, .040, .036, PINKY if i < 2 else '#f98fa4')
    m.add(torus(.3 + .1036, .0022, 84, 5), '#d95a74', VINYL, angle=100)   # the seam round it
    for s in (-1, 1): m.add(tube([(.350 + .022 * math.cos(a), .608 + .012 * math.sin(a), s * .0500) for a in np.linspace(.5, 2.6, 7)], .0026, 5), '#a63a50', VINYL, angle=100)
    m.add(cyl(.020, .014, 14, .004), CORAL, PLASTIC, (-.14, .098, -.262)); return duck(m, (-.05, .100, -.292), rot(-math.pi / 2, .3), .040, .15, '#ffe2dc', '#ffe2dc', VINYL, '#f98fa4'), dict(ground=False, reach=.16, strength=.7)

def swan():
    m = Model(); W, G = '#fbf6ee', '#e8c069'; R, r = .45, .108; hoop(m, R, r, W, 64, 16, 16); [stripe(m, R, r, b, G, w) for b, w in ((.05, .0055), (-.16, .0055), (-.40, .003))]
    P = smooth([(.450, .02, 0), (.508, .150, 0), (.500, .290, 0), (.442, .415, 0), (.418, .530, 0), (.452, .625, 0), (.515, .645, 0)], 5); m.add(tube(P, np.interp(np.linspace(0, 1, len(P)), [0, .16, .4, .6, .75, .9, 1], [.100, .086, .063, .050, .046, .056, .060]), 16), W, VINYL, angle=100)
    egg(m, (.510, .652, 0), (.080, .066, .060), W); B = smooth([(.572, .650, 0), (.605, .640, 0), (.640, .615, 0)], 4); m.add(tube(B, np.interp(np.linspace(0, 1, len(B)), [0, .5, 1], [.030, .025, .010]), 12, flat=(1.1, .8)), lambda p: '#f0982e' if 1 <= along(B, p) < 5 else BLACK, VINYL, angle=100); eyes(m, (.540, .672, 0), .0118, .050)
    for i in range(3): egg(m, (.460 - .018 * i, .708 + .006 * i, 0), (.026, .013, .012), W, rot(0, 0, .5 + .35 * i))
    for s in (-1, 1):   # a wing: four long feathers from one full shoulder, each lower and farther out than the one over it, swept back and lifted at the tips; piped in gold along its edge, so it reads from either side
        egg(m, (.120, .098, s * .505), (.150, .078, .056), W, rot(0, s * .20) @ rot(s * -.42) @ rot(0, 0, -.16))
        for i, (dx, dy, dz, a, L, w) in enumerate(((.150, .135, .492, -.34, .450, .066), (.140, .104, .528, -.22, .415, .062), (.120, .072, .556, -.11, .355, .056), (.095, .040, .574, .00, .280, .048))):
            R = rot(0, s * -(.02 + .02 * i)) @ rot(s * -.42) @ rot(0, 0, a); feather(m, (dx, dy, s * dz), R, L, w, .036, W if i % 2 == 0 else '#f7f0e5')
            m.add(tube([np.array((dx, dy, s * dz)) + R @ np.array([-L * t, 1.01 * w * math.sin(q) * (.62 + .55 * t) - .10 * L * t * t, 0]) for q in np.linspace(math.pi * .62, math.pi * 1.42, 15) for t in [(1.01 - 1.01 * math.cos(q)) / 2]], .0034, 5), G, VINYL, angle=100)
    for z, up, L in ((-1, .10, .13), (1, .10, .13), (-.42, .15, .17), (.42, .15, .17), (0, .19, .20)):   # the tail: five soft feathers fanned up and back, the middle one longest
        P = smooth([(-.455, .050, z * .040), (-.455 - L * .45, .085 + up * .30, z * .075), (-.455 - L * .82, .085 + up * .72, z * .105), (-.455 - L * .92, .085 + up, z * .118)], 5)
        m.add(tube(P, np.interp(np.linspace(0, 1, len(P)), [0, .25, .6, .88, 1], [.040, .050, .044, .024, .007]), 14, flat=(1, .62)), W, VINYL, angle=100)
    return m, dict(ground=False, reach=.18, strength=.7)

def palmring():
    m = Model(); R, r = .28, .11; hoop(m, R, r, YOLK, 84, 20, 12)
    for b, c, w in ((.30, TEAL, .010), (.12, CREAM, .008), (-.04, TEAL, .010)): stripe(m, R, r, b, c, w)
    n = 10; q = R + r + .006
    for i in range(n):
        a, b = TAU * i / n, TAU * (i + 1) / n; egg(m, (q * math.cos(a), -.018, -q * math.sin(a)), (.012, .012, .012), CREAM, None, VINYL, 9, 6); m.add(tube([((q - .004 * t * (1 - t) * 4) * math.cos(a + (b - a) * t), -.018 - .034 * 4 * t * (1 - t), -(q - .004) * math.sin(a + (b - a) * t)) for t in np.linspace(0, 1, 8)], .0062, 6), CORAL, VINYL, angle=100)
    T = smooth([(-.285, .03, 0), (-.300, .15, 0), (-.285, .27, 0), (-.245, .385, 0)], 5); k = len(T); rs = np.interp(np.linspace(0, 1, k), [0, .3, 1], [.080, .060, .041]) * [1 + .07 * (i % 2) for i in range(k)]; m.add(tube(T, rs, 16), '#a9643a', VINYL, angle=70); C = [(-.287 + .081 * math.cos(a), .081 * math.sin(a)) for a in np.linspace(0, TAU, 41)]; m.add(tube([(x, math.sqrt(r * r - (math.hypot(x, z) - R) ** 2) + .002, z) for x, z in C], .0115, 10, cap=False), TEAL, VINYL, angle=100)   # the trunk's collar, lying on the ring
    m.add(tube([(-.296 + .0665 * math.cos(a), .150 + (.013 if i % 2 else -.013), .0665 * math.sin(a)) for i, a in enumerate(np.linspace(0, TAU, 19))], .0065, 5), CREAM, VINYL, angle=100); top = np.array([-.240, .395, 0])
    for i in range(8):
        a = TAU * i / 8 + .2; d = np.array([math.cos(a), 0, math.sin(a)]); L = .205 if i % 2 else .185; h = .10 if i % 2 else .055; Q = [top + d * L * t + np.array([0, h * math.sin(t * 2.3) - .115 * t * t, 0]) for t in np.linspace(0, 1, 25)]
        w = smooth([(x, 0, 0) for x in (.012, .030, .043, .049, .048, .042, .032, .019, .005)], 3)[:, 0]; t = np.gradient(np.array(Q), axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; up = t @ d; up = np.outer(-t[:, 1], d) + np.outer(up, [0, 1, 0])   # which way the leaf's back faces, along it
        m.add(tube(Q, w, 16, flat=(1, .36)), '#4fae3c' if i % 2 else '#3f9a34', VINYL, angle=100); m.add(tube((np.array(Q) + up * (w * .36)[:, None])[1:23], np.interp(np.linspace(0, 1, 22), [0, .2, 1], [.0050, .0046, .0022]), 8), '#7fce5a', VINYL, angle=100)
    for a in (0, 2.1, 4.2): egg(m, top + [.032 * math.cos(a), -.018, .032 * math.sin(a)], (.026, .026, .026), CORAL, None, VINYL, 11, 8)
    for a in (.55, math.pi / 2 + .9, -.9): c = np.array([math.cos(a), 0, math.sin(a)]); t = np.array([-c[2], 0, c[0]]); p = c * R + np.array([0, r - .004, 0]); m.add(tube(smooth([p - t * .055, p - t * .040 + [0, .034, 0], p + t * .040 + [0, .034, 0], p + t * .055], 4), .011, 8), TEAL, VINYL, angle=100)
    m.add(cyl(.018, .012, 14, .004), CORAL, PLASTIC, (.05, .105, .275)); return duck(m, (.115, .103, .255), rot(-math.pi / 2, -.4), .042, .15, CREAM, CREAM, VINYL, YOLK), dict(ground=False, reach=.16, strength=.7)

def ballm():
    r = .163; C = [TEAL, CREAM, CORAL, YOLK, TEAL, CREAM]; V, F = lathe([(r * math.sin(math.pi * i / 26) if 0 < i < 26 else 0, -r * math.cos(math.pi * i / 26)) for i in range(27)], 72, wobble=lambda a, y: 1 - .010 * abs(math.cos(a * 3)) ** 30); m = Model().add((V, F), [C[int((math.atan2(*V[f].mean(0)[[2, 0]]) % TAU) / TAU * 6) % 6] for f in F], VINYL, angle=100)
    for s in (-1, 1): m.add(cyl(.034, .006, 20, .003), CREAM, VINYL, (0, s * r - .0045 * (1 if s > 0 else 0) - .0015 * (s < 0), 0))
    return m, dict(ground=False, strength=0)

def lifebuoy():
    m = Model(); R, r = .132, .044; n = 48; V, F = torus(R, r, n, 14, (1, .92)); m.add((V, F), [CORAL if (i // 14 + 3) % 12 < 5 and (i // 14 + 3) % 12 >= 0 and ((i // 14 + 3) % 12) < 4 else '#fbf3e4' for i in range(len(F))], VINYL, (0, r * .92, 0), angle=100); P = [((R + r + .004 + .006 * abs(math.sin(a * 2))) * math.cos(a + math.pi / 4), r * .92, (R + r + .004 + .006 * abs(math.sin(a * 2))) * math.sin(a + math.pi / 4)) for a in np.linspace(0, TAU, 41)]
    m.add(tube(P, .0055, 6, cap=False), '#e2b77a', CLOTH, angle=100)
    for i in range(4): a = math.pi / 4 + i * math.pi / 2; m.add(rbox(.022, .030, .030, .006, 2), '#fbf3e4', CLOTH, ((R + r + .001) * math.cos(a), r * .92, -(R + r + .001) * math.sin(a)), rot(0, a))
    return m, dict(ground=.0, reach=.08)

def bucket():
    m = Model(); m.add(lathe(fillet([(0, 0), (.044, 0), (.058, .100), (.053, .100), (.040, .008), (0, .008)], [0, .008, 0, 0, .006, 0], 3), 28), CORAL, PLASTIC, angle=50); m.add(lathe(fillet([(.054, .092), (.0655, .092), (.0655, .114), (.054, .114), (.054, .092)], .005, 3), 28), CREAM, PLASTIC, angle=60)
    H = [(.066 * math.cos(a), .103 + .092 * math.sin(a), .010 * math.sin(a)) for a in np.linspace(0, math.pi, 17)]; m.add(tube(H, .0085, 8, flat=(1.3, .45), up=(0, 0, 1)), HONEY, PLASTIC, angle=80)
    for s in (-1, 1): m.add(cyl(.0125, .010, 14, .004), CREAM, PLASTIC, (s * .064, .103, 0), rot(0, 0, -s * math.pi / 2))
    R = rot(0, .5) @ rot(0, 0, 1.18); at = np.array([.105, .024, .060])   # the spade beside it
    m.add(tube([at + R @ np.array([0, y, 0]) for y in (-.005, .06, .105)], .0075, 8), YOLK, PLASTIC, angle=80); m.add(torus(.017, .006, 14, 6), YOLK, PLASTIC, at + R @ np.array([0, .122, 0]), R @ rot(math.pi / 2), angle=100); m.add(slab(lambda u, v: ((u - .5) * .060 * (1 - .25 * v ** 3), -.080 * v, .010 * (abs(2 * u - 1) ** 2) - .004), 8, 8, .006), YOLK, PLASTIC, at, R, angle=60)
    egg(m, (0, .094, 0), (.053, .022, .053), SANDY, None, STONE); return m, dict(ground=.0, reach=.1)

def board(m, at, R, body, line, L=.90, W=.125, T=.034):
    f = lambda y: W * max(0, 1 - abs((y - .5) / .5) ** 2.6) ** .62
    def surf(u, v): w = f(u) + .0015; a = v * TAU; x = math.cos(a); z = math.sin(a); return (w * math.copysign(abs(x) ** .75, x), u * L, T / 2 * math.copysign(abs(z) ** .75, z) * min(1, (w / W) ** .5) + .035 * (u - .45) ** 2 * (1 if u > .45 else .5))
    V, F = grid(surf, 26, 20, False); m.add((V, F), [HONEY if j % 20 in (0, 9, 10, 19) else line if j % 20 in (4, 5, 14, 15) and False else body for j in range(len(F))], PLASTIC, at, R, angle=80)
    for s in (-1, 1): m.add(tube([(0, u * L, s * (T / 2 * min(1, ((f(u) + .0015) / W) ** .5) + .0004) + .035 * (u - .45) ** 2 * (1 if u > .45 else .5)) for u in np.linspace(.03, .97, 16)], .011, 6, flat=(1, .12), up=(0, 0, 1)), line, PLASTIC, at, R, angle=80)
    return m.add(slab(lambda u, v: (0, .10 - .060 * u * (1 - .3 * v) - .03 * v, -T / 2 - .070 * v), 3, 5, .008), body, PLASTIC, at, R, angle=70)
def surfboards():
    m = Model(); board(m, (-.03, -.06, 0), rot(0, .15) @ rot(-.10) @ rot(0, 0, .07), CREAM, TEAL); board(m, (.13, -.06, .05), rot(0, -.25) @ rot(-.16) @ rot(0, 0, -.10), YOLK, CORAL, .78, .115); return m, dict(ground=.0, reach=.12)

def driftwood():
    m = Model(); q = rng(9); P = smooth([(-.350, .020, .010), (-.24, .034, .004), (-.08, .024, -.014), (.08, .022, -.004), (.20, .024, .012), (.345, .016, .002)], 8); k = len(P); rs = np.interp(np.linspace(0, 1, k), [0, .06, .2, .55, .8, 1], [.018, .034, .036, .027, .023, .012])
    def tone(V): g = .5 + .5 * np.sin(V[:, 1] * 300 + V[:, 2] * 240 + 4 * np.sin(V[:, 0] * 14) + 9 * V[:, 0]); return mix(lin('#d2b08e'), lin('#8f735b'), (g ** 2)[:, None])   # grain along it
    for path, r in ((P, rs), (smooth([(-.10, .036, -.012), (-.035, .064, -.040), (.005, .074, -.064)], 4), [.015, .014, .0135, .013, .013, .012, .012, .0115, .011]), (smooth([(.07, .02, .0), (.10, .016, .040), (.112, .014, .058)], 3), [.014, .0135, .013, .0125, .012, .012, .012]), (smooth([(.18, .024, .01), (.26, .026, .040), (.330, .020, .058)], 4), [.017, .016, .015, .014, .013, .012, .011, .010, .008])): V, F = tube(path, np.array(r), 18); V = V + .0016 * np.sin(V @ [40, 300, 260])[:, None] * unit([0, 1, 1]); m.add((V, F), (1, 1, 1), STONE, shade=tone(V), angle=70)
    return duck(m, (.055, .050, .004), rot(-math.pi / 2 + .5), .040, .12, '#9a7355', '#9a7355', STONE, '#7a5840'), dict(ground=.0, reach=.08)

def shell():
    m = Model(); n = 11
    def fn(u, v):
        a = (u - .5) * 2.35; rib = abs(math.cos(u * n * math.pi)); rr = (.040 + .002 * rib) * v * (1 - .10 * abs(2 * u - 1) ** 3); return (rr * math.sin(a), 0.001 + .0125 * math.sin(math.pi * min(1, v * .80 + .10)) * (1 - .55 * abs(2 * u - 1) ** 2) + .0020 * rib * v, .020 - rr * math.cos(a))
    V, F = slab(fn, n * 2, 5, .002); m.add((V, F), [mix(lin('#fff0e2'), lin('#ef8478'), float(np.clip(.5 + .5 * math.sin(np.hypot(*V[f].mean(0)[[0, 2]] - [0, .020]) * 300) - .2 * (i % 3), 0, 1))) for i, f in enumerate(F)], PLASTIC, angle=70); return m.add(rbox(.015, .006, .009, .0025, 2), '#ffe6d6', PLASTIC, (0, .004, .020)), dict(ground=.0, reach=.02)

def starfish():
    m = Model(); q = rng(4)
    def arm(r, a): d = ((a + math.pi / 5) % (TAU / 5)) - math.pi / 5; return max(0, 1 - (abs(d) * (r / .016 + .25)) ** 2) if r > .022 else 1
    n, k = 60, 9
    def edge(a): d = abs(((a + math.pi / 5) % (TAU / 5)) - math.pi / 5) / (math.pi / 5); return .058 * (1 - d) ** 1.5 * (1 - .06 * d) + .0215 * (1 - (1 - d) ** 1.5)
    def fn(u, v): a = u * TAU; e = edge(a); r = e * v; c = .13 * math.sin(v * 2); h = .018 * (1 - v ** 2.2) ** .6 * (1 - .62 * (r / .058)); return (r * math.cos(a + c * .7), h, r * math.sin(a + c * .7))
    m.add(grid(fn, n, k, True), '#f2703a', PLASTIC, angle=100)
    for i in range(5):
        for j in range(5): t = .14 + .17 * j; a = i * TAU / 5 + .13 * math.sin(t * 2) * .7; r = .058 * t; s = .0027 * (1 - .5 * t); egg(m, (r * math.cos(a), .018 * (1 - t ** 2.2) ** .6 * (1 - .62 * t) + .0008, r * math.sin(a)), (s, s * .8, s), '#ffd9b0', None, PLASTIC, 7, 5)
    return m, dict(ground=.0, reach=.02)

def sandcastle():
    m = Model(); q = rng(2); S = lambda: lin(SANDY) * q.uniform(.95, 1.06); m.add(cyl(.170, .026, 40, .008), S(), STONE).add(torus(.1705, .0032, 40, 5, (.6, 1.6)), TEAL, PLASTIC, (0, .014, 0), angle=100)
    def tower(x, z, r, h, n, band=True):
        m.add(cyl(r * 1.08, h, 20, .004, 1, r * .90), S(), STONE, (x, .024, z)); m.add(cyl(r * 1.10, .016, 20, .004), S(), STONE, (x, .024 + h - .004, z))
        for i in range(n): a = TAU * i / n; m.add(rbox(.013, .015, .014, .003), S(), STONE, (x + r * .96 * math.cos(a), .024 + h + .018, z + r * .96 * math.sin(a)), rot(0, -a))
        if band: m.add(torus(r * .945, .0042, 20, 5, (.6, 1.3)), TEAL, PLASTIC, (x, .024 + h * .86, z), angle=100)
        for a in (.9, 2.2): m.add(rbox(.010, .022, .008, .003), lin(SANDY) * .45, STONE, (x + r * .97 * math.cos(a), .024 + h * .58, z + r * .97 * math.sin(a)), rot(0, math.pi / 2 - a))
    for x in (-1, 1):
        for z in (-1, 1): tower(x * .092, z * .080, .034, .115, 8)
    for x, z, a, l in ((0, .080, 0, .13), (0, -.080, 0, .13), (.092, 0, math.pi / 2, .11), (-.092, 0, math.pi / 2, .11)):
        m.add(rbox(l, .088, .030, .004, 1), S(), STONE, (x, .066, z), rot(0, a)); [m.add(rbox(.014, .013, .030, .003), S(), STONE, np.array([x, .115, z]) + rot(0, a) @ np.array([t, 0, 0])) for t in np.linspace(-.036, .036, 3)]
    tower(0, 0, .046, .185, 9); m.add(prism([(-.017, 0), (.017, 0), (.017, .030)] + ring(.017, 8, 0, .030, 0, math.pi)[1:-1] + [(-.017, .030)], .010, .002, 1), lin(SANDY) * .36, STONE, (0, .026, .0935)); m.add(tube([(x, .026 + y, .097) for x, y in [(-.0215, 0), (-.0215, .030)] + ring(.0215, 10, 0, .030, math.pi, 0)[1:-1] + [(.0215, .030), (.0215, 0)]], .0052, 6), S(), STONE, angle=80)
    duck(m, (0, .092, .096), None, .024, .5); m.add(cyl(.0022, .078, 6, .001, 1), HONEY, PLASTIC, (0, .222, 0)); m.add(slab(lambda u, v: (.002 + .050 * u, .294 - .030 * v - .006 * u * (1 if v < .5 else -1), .005 * math.sin(u * 6)), 8, 2, .002), TEAL, CLOTH, angle=70); return duck(m, (0, .306, 0), None, .024, 1.0, kind=VINYL), dict(ground=.0, reach=.10)

def noodles():
    m = Model(); r = lambda y: .072 + .028 * (y / .175); m.add(lathe([(0, .004)] + [(r(y) - .005, y) for y in (.004, .06, .12, .172)] + [(r(.172) - .013, .172), (r(.02) - .013, .02), (0, .02)], 24), '#9a6a38', PLASTIC, angle=60); n = 16
    for j in range(7):   # the weave: a strand over one stake and under the next
        y = .014 + j * .025; m.add(tube([((r(y) + .0035 * (1 if (i // 2 + j) % 2 else -.6)) * math.cos(TAU * i / (n * 2)), y, (r(y) + .0035 * (1 if (i // 2 + j) % 2 else -.6)) * math.sin(TAU * i / (n * 2))) for i in range(n * 2 + 1)], .0115, 5, cap=False, flat=(.35, 1)), lin('#d9a561') * (1.04 if j % 2 else .96), PLASTIC, angle=60)
    m.add(torus(r(.18) - .002, .0085, 28, 8), '#c98f4a', PLASTIC, (0, .178, 0), angle=100); m.add(rbox(.040, .034, .010, .005, 2), '#c98f4a', PLASTIC, (0, .098, r(.098) + .004)); duck(m, (0, .098, r(.098) + .009), None, .025, .4, '#a06a30', '#a06a30', PLASTIC, '#7a4a20')
    for i, (c, h) in enumerate((('#f28bbd', .52), ('#f6c430', .45), ('#f08a34', .50), ('#4aa0ea', .54), ('#7fcf56', .46))):
        a = TAU * i / 5 + .5; d = np.array([math.cos(a) * .16, 1, math.sin(a) * .16]); b = np.array([math.cos(a) * .036, .022, math.sin(a) * .036]); R = frame(d); L = h / unit(d)[1] - .02; m.add(lathe(fillet([(0, 0), (.022, 0), (.022, L), (.010, L), (.010, L - .03), (0, L - .03)], [0, .003, .004, .002, 0, 0], 2), 16), c, CLOTH, b, R, angle=60)
    return m, dict(ground=.0, reach=.12)

def towels():
    m = Model(); y = .0
    for i, c in enumerate((TEAL, CREAM, CORAL)):
        w, d = .228 - .012 * i, .138 - .008 * i; R = rot(0, .05 * (i - 1)); m.add(rbox(w, .019, d, .009, 3, (4, 0, 2)), c, CLOTH, (0, y + .0095, 0), R).add(rbox(w - .003, .019, d - .003, .009, 3, (4, 0, 2)), lin(c) * .97, CLOTH, (.002, y + .0275, .001), R); b = '#fff8ea' if i != 1 else TEAL
        for x in (-.075, -.060): m.add(rbox(.008, .0382, d + .0016, .009, 3), b, CLOTH, R @ np.array([x, 0, 0]) + [0, y + .0188, 0], R)
        y += .0375
    return m, dict(ground=.0, reach=.08)

def radio():
    m = Model(); O = '#f07a32'; m.add(rbox(.385, .235, .132, .048, 4), O, PLASTIC, (0, .1375, 0)); m.add(rbox(.345, .195, .020, .034, 3), CREAM, PLASTIC, (0, .1375, .060))
    for s in (-1, 1): [m.add(cyl(.016, .022, 12, .004), CREAM, PLASTIC, (s * .13, 0, z)) for z in (-.036, .036)]
    c = np.array([-.082, .135, .069]); Rf = rot(math.pi / 2); m.add(cyl(.076, .004, 32, .002, 1), '#3a2f2a', PLASTIC, c, Rf).add(torus(.077, .0062, 34, 7), '#c8b9a4', METAL, c + [0, 0, .003], Rf, angle=100)
    for i in range(7): y = (i - 3) * .0195; w = math.sqrt(.072 ** 2 - y * y) * 2; m.add(rbox(w, .0098, .008, .0035, 1), '#f7ead2', PLASTIC, c + [0, y, .006])
    m.add(rbox(.128, .040, .008, .012, 2), '#2f2926', PLASTIC, (.082, .197, .070)); [m.add(rbox(.0022, .012 if i % 2 else .018, .002, .0005), '#f2e6cc', PLASTIC, (.030 + i * .0115, .197, .0745)) for i in range(10)]; m.add(rbox(.004, .032, .003, .001), '#34d0c0', PLASTIC, (.102, .197, .0752))
    for i, col in enumerate((CREAM, TEAL, CREAM)): m.add(rbox(.024, .012, .008, .004, 1), col, PLASTIC, (.048 + i * .030, .158, .071))
    k = np.array([.122, .103, .069]); m.add(cyl(.034, .007, 26, .002), '#b9955c', BRASS, k, Rf).add(cyl(.028, .024, 26, .004), '#d6b26c', BRASS, k, Rf).add(rbox(.004, .018, .003, .001), O, PLASTIC, k + [0, .014, .025]); duck(m, (.040, .098, .0695), None, .042, .3)
    for j, col in enumerate((TEAL, TEAL)): m.add(tube([(x, .058 - .012 * j + .004 * math.sin(x * 60), .0705) for x in np.linspace(-.02, .150, 18)], .0032, 5, flat=(1, .5)), col, PLASTIC, angle=100)
    for y in (.066, .076): m.add(torus(1, .0022, 4, 5), CREAM, PLASTIC, (0, -9, 0)) if False else None
    H = smooth([(-.145, .252, 0), (-.128, .305, 0), (-.05, .338, 0), (.05, .338, 0), (.128, .305, 0), (.145, .252, 0)], 5); m.add(tube(H, .0155, 10, flat=(1.25, .8)), lambda p: TEAL if .016 < abs(p[0] - .012) < .036 else CREAM, PLASTIC, angle=100)
    for s in (-1, 1): m.add(rbox(.030, .034, .046, .008, 2), '#b9b2a8', METAL, (s * .144, .258, 0)); m.add(cyl(.0085, .006, 12, .002), GOLD, BRASS, (s * .144, .262, .022), Rf)
    m.add(tube([(.150, .245, -.040), (.196, .352, -.052)], .0035, 7), '#cfd3d6', METAL, angle=100).add(ball(.0085, 10, 7), O, PLASTIC, (.196, .354, -.052), angle=100); return m, dict(ground=.0, reach=.12)

def cooler():   # 36; the lid is its own model (turned about the hinge), its top the table the seat's things stand on
    m = Model(); V, F = rbox(.330, .150, .176, .030, 4, (4, 4, 2)); V = V * np.stack([1 - .10 * (.5 - (V[:, 1] / .150 + .5)).clip(0), np.ones(len(V)), 1 - .12 * (.5 - (V[:, 1] / .150 + .5)).clip(0)], 1); m.add((V, F), MINT, PLASTIC, (0, .087, 0)); m.add(rbox(.338, .014, .184, .006, 2), CREAM, PLASTIC, (0, .158, 0))
    for sx in (-1, 1):
        for sz in (-1, 1): m.add(rbox(.050, .022, .036, .008, 2), CREAM, PLASTIC, (sx * .125, .011, sz * .062))
        m.add(rbox(.016, .030, .046, .007, 2), CREAM, PLASTIC, (sx * .166, .134, 0)); m.add(ball(.0055, 8, 5), GOLD, BRASS, (sx * .1745, .138, 0), angle=100)
        m.add(tube(smooth([(sx * .171, .128, -.013), (sx * .176, .098, -.027), (sx * .175, .066, -.024), (sx * .175, .058, 0), (sx * .175, .066, .024), (sx * .176, .098, .027), (sx * .171, .128, .013)], 3), .0056, 7), CREAM, CLOTH, angle=100); m.add(tube([(sx * .1752, .0585, z) for z in np.linspace(-.021, .021, 4)], .0085, 9), MINT, PLASTIC, angle=80)
    for x in (-.095, .095): m.add(rbox(.050, .044, .014, .007, 2), CREAM, PLASTIC, (x, .140, .088)); m.add(rbox(.032, .024, .010, .004, 1), lin(MINT) * .82, PLASTIC, (x, .133, .0935))
    medal(m, (0, .108, .0855), None, .026, GOLD, '#fff3d6', PLASTIC, BRASS); return m, dict(ground=.0, reach=.09)
def cooler_lid():
    m = Model(); y0, y1 = .1645, .2035; m.add(rbox(.344, y1 - y0, .190, .017, 4, (3, 0, 1)), CREAM, PLASTIC, (0, (y0 + y1) / 2, 0))
    for e, w in ((.012, .0040), (.021, .0024)):
        hx, hz = .172 - .014 - e, .095 - .014 - e; m.add(tube(fillet([(-hx, y1 + .0002, -hz), (hx, y1 + .0002, -hz), (hx, y1 + .0002, hz), (-hx, y1 + .0002, hz)], .022, 5, True).tolist() + [fillet([(-hx, y1 + .0002, -hz), (hx, y1 + .0002, -hz), (hx, y1 + .0002, hz), (-hx, y1 + .0002, hz)], .022, 5, True)[0].tolist()], w, 5, cap=False, flat=(1, .18)), TEAL, PLASTIC, angle=100)
    for x in (-.095, .095): m.add(rbox(.040, .030, .009, .004, 2), CREAM, PLASTIC, (x, .181, .0975))
    return m, dict(ground=False, reach=.05)
MODELS = dict(flamingo=flamingo, swan=swan, palmring=palmring, ball=ballm, lifebuoy=lifebuoy, bucket=bucket, surfboards=surfboards, driftwood=driftwood, shell=shell, starfish=starfish, sandcastle=sandcastle, noodles=noodles, towels=towels, radio=radio, cooler=cooler, cooler_lid=cooler_lid)
