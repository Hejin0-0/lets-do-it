"""What people sit on and under, after the sheets: parasol (04, its panels as the finished picture shows), lounger (55), deck
chair (01-03), cabana (27 with the finished picture's sofa), the colonnade's daybed (57), a side table, a towel (06)."""
from kit import *

def parasol():
    m = Model(); R, top, rim, n = .5, 1.06, .835, 8; seg = 6
    def dome(u, v, dy=0):
        a = u * TAU; k = abs(math.sin(a * n / 2)); r = R * v * (1 - .035 * k * v ** 3); y = rim + (top - rim) * math.cos(v * math.pi / 2 * .97) ** .86 - .016 * k * v ** 2 + dy; return (r * math.cos(a), y, -r * math.sin(a))
    V, F = grid(lambda u, v: dome(u, .02 + .98 * v), n * seg, 9, True); pan = [f[0] // 10 // seg % 2 for f in F]
    m.add((V, F), [(1, 1, 1) if p else CREAM for p in pan], [TINT if p else CLOTH for p in pan], angle=40)
    def hem(u, v):   # a short valance, scalloped a little
        a = u * TAU; k = abs(math.sin(a * n / 2)); x, y, z = dome(u, 1); o = 1 + .012 * math.sin(math.pi * v); return (x * o, y - v * (.038 + .010 * k), z * o)
    V, F = grid(hem, n * seg, 3, True); pan = [f[0] // 4 // seg % 2 for f in F]; m.add((V, F), [(1, 1, 1) if p else CREAM for p in pan], [TINT if p else CLOTH for p in pan], angle=60)
    m.add(torus(R * .985, .0055, n * seg, 6), CREAM, CLOTH, (0, rim - .046, 0), angle=100)
    for i in range(n):   # a seam over each rib, the rib under it
        a = TAU * i / n; P = np.array([dome(i / n, .03 + .97 * j / 8, .002) for j in range(9)]); m.add(tube(P, .0042, 5), CREAM, CLOTH, angle=100)
        Q = np.array([dome(i / n, .08 + .90 * j / 4, -.014) for j in range(5)]); m.add(tube(Q, .0065, 5), HONEY, WOOD, angle=100)
        s = dome(i / n, .55, -.018); m.add(tube([(.022 * math.cos(a), .80, -.022 * math.sin(a)), s], .005, 5), HONEY, WOOD, angle=100)
    m.add(cyl(.036, .05, 16, .010), IVORY, PLASTIC, (0, .775, 0)).add(cyl(.017, 1.02, 14, .003), IVORY, PLASTIC, (0, .04, 0)).add(cyl(.026, .045, 14, .008), CREAM, PLASTIC, (0, .43, 0))
    m.add(lathe(fillet([(0, 0), (.145, 0), (.150, .018), (.140, .050), (.050, .062), (.040, .095), (0, .095)], [0, .008, .012, .016, .014, .010, 0], 3), 32), CREAM, PLASTIC)
    m.add(ball(.038, 16, 10), '#eda04a', PLASTIC, (0, 1.106, 0), angle=100).add(cyl(.030, .022, 16, .008), '#eda04a', PLASTIC, (0, 1.055, 0)); return m, dict(ground=.0)

def stripes(n, a=(TINT, (1, 1, 1)), b=(CLOTH, CREAM)): return [a if i % 2 else b for i in range(n)]

def sling(m, curve, w, n=7, t=.012, nu=22):
    """Cloth hung along a curve of (x, y), striped along its length."""
    P = smooth([(x, y, 0) for x, y in curve], 6); L = np.linspace(0, len(P) - 1, nu + 1); C = np.array([[np.interp(l, range(len(P)), P[:, k]) for k in (0, 1)] for l in L]); sub = 2; nv = n * sub
    fn = lambda u, v: (C[int(round(u * nu))][0], C[int(round(u * nu))][1] - .010 * math.sin(math.pi * v) * math.sin(math.pi * min(1, u * 1.2)), (v - .5) * w)
    V, F = slab(fn, nu, nv, t); S = stripes(n); col, kd = [], []
    for f in F: z = (np.mean(V[f], 0)[2] / w + .5) * n; k, c = S[int(np.clip(z, 0, n - 1e-6))]; col.append(c); kd.append(k)
    return m.add((V, F), col, kd, angle=60)

def chair():
    m = Model(); z = .19; curve = [(-.275, .150), (-.20, .122), (-.10, .150), (.0, .222), (.12, .351), (.295, .575)]; sling(m, curve, .33)
    for s in (-1, 1):
        y = lambda p: (p[0], p[1], s * p[2])
        beam(m, y((-.290, .135, z)), y((.310, .590, z)), .026, .034)                 # the long rail
        beam(m, y((-.165, .275, z + .026)), y((-.315, .012, z + .026)), .024, .034)   # the front leg
        beam(m, y((.125, .455, z + .026)), y((.318, .012, z + .026)), .024, .034)     # the back leg
        beam(m, y((.318, .030, z)), y((-.285, .118, z)), .022, .030)                  # the foot rail, its notches
        for i in range(3): m.add(rbox(.024, .022, .024, .006), HONEY2, WOODX, y((.10 + i * .055, .083 - i * .008, z)), rot(0, 0, -.145))
        beam(m, y((-.255, .292, z + .030)), y((.205, .292, z + .030)), .052, .022)    # the arm
        for p in ((-.195, .222), (.125, .455), (.195, .292), (.300, .040), (-.262, .105)): bolt(m, y((*p, z + .040)), rot(math.pi / 2 * s), .009, '#c9ccd0', METAL)
    for x, yy, r in ((-.278, .143, .017), (.300, .582, .017), (.318, .018, .012)): m.add(tube([(x, yy, -z - .03), (x, yy, z + .03)], r, 10), HONEY, WOODZ, angle=60)
    beam(m, (-.312, .020, -z - .03), (-.312, .020, z + .03), .024, .030); return m, dict(ground=.0)

def lounger():
    m = Model(); z = .165; curve = [(-.455, .205), (-.30, .188), (-.12, .186), (.05, .200), (.16, .268), (.30, .385), (.425, .492)]; sling(m, curve, .285, 7, .014, 26)
    arch = lambda x: .165 + .030 * math.cos(math.pi * x / .92)
    for s in (-1, 1):
        zz = s * z; m.add(bar([(x, arch(x), zz) for x in np.linspace(-.45, .30, 9)], .034, .050), HONEY, WOODX, angle=40)
        for x, dx in ((-.385, -.035), (.245, .035)):
            m.add(bar([(x + dx * t * 1.4, .165 * (1 - t) + .045 * t, zz) for t in (0, .5, 1)], .034, .052, up=(1, 0, 0)), HONEY, WOOD, angle=40); m.add(rbox(.066, .046, .050, .012, 2), CREAM, PLASTIC, (x + dx * 1.45, .023, zz))
        beam(m, (.055, .205, zz), (.442, .520, zz), .030, .040); beam(m, (.300, .392, s * (z - .030)), (.330, .175, s * (z - .030)), .020, .026)
        for i in range(3): m.add(rbox(.020, .020, .020, .005), HONEY2, WOODX, (.235 + i * .032, .212, zz))
        medal(m, (.062, .205, zz + s * .016), rot(0, 0 if s > 0 else math.pi), .034, HONEY2, IVORY, WOOD)
        m.add(ball(.026, 12, 8), HONEY, WOOD, (.445, .522, zz), angle=100).add(ball(.026, 12, 8), HONEY, WOOD, (-.462, .198, zz), angle=100)
    for x, y, r in ((.445, .522, .016), (-.462, .198, .016), (-.385, .095, .011), (.255, .095, .011)): m.add(tube([(x, y, -z), (x, y, z)], r, 8), HONEY, WOODZ, angle=60)
    V, F = tube([(0, 0, t * .118) for t in np.linspace(-1, 1, 11)], [.036, .043, .046, .047, .047, .047, .047, .047, .046, .043, .036], 14); mid = [np.mean(V[f], 0)[2] for f in F]; tb = [.045 < abs(q) < .080 for q in mid]
    m.add((V, F), [(1, 1, 1) if b else CREAM for b in tb], [TINT if b else CLOTH for b in tb], (.339, .494, 0), rot(0, 0, math.atan2(.107, .125)), angle=80)
    for zz in (-.075, .075): m.add(tube([(.345, .538, zz), (.395, .549, zz)] + [(.445 + .0215 * math.cos(a), .522 + .0215 * math.sin(a), zz) for a in np.linspace(1.9, -2.4, 9)], .006, 6, flat=(2, .6)), CREAM, CLOTH, angle=100)
    return m, dict(ground=.0)

def drape(m, top0, top1, tie, foot, wide, color, y0, y1, yt, pleats=5, depth=.016, kind=CLOTH):
    """A curtain from a rail (top0 to top1), caught to its post at yt and let fall to y1."""
    a, b, t, f = (np.array(p, float) for p in (top0, top1, tie, foot)); d = unit(b - a); n = np.array([-d[2], 0, d[0]])
    def fn(u, v):
        y = mix(y0, y1, v); k = (y0 - y) / (y0 - yt); w = float(ss(0, 1, k)) if k < 1 else 1 - .62 * float(ss(1, 1.0 + (yt - y1) / (y0 - yt), k)); A = mix(a, t - d * .012, w if k < 1 else 1); B = mix(b, t + d * .040, w) if k < 1 else mix(f + d * wide, t + d * .040, w); A = A if k < 1 else mix(f, t - d * .012, w)
        p = mix(A, B, u); dep = depth * (.55 + .45 * (1 - w)) * (.5 + .5 * min(1, k * 3)); return np.array([p[0], y, p[2]]) + n * dep * math.sin(u * TAU * pleats)
    return m.add(grid(fn, pleats * 5, 13), color, kind, angle=100)

def cabana():
    m = Model(); X, Z, H = .53, .47, .84; bw = .115
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.add(rbox(.072, H + .03, .072, .014, 2, (0, 4, 0)), HONEY, WOOD, (sx * X, (H + .03) / 2, sz * Z)).add(rbox(.112, .075, .112, .016, 2), CREAM, PLASTIC, (sx * X, .0375, sz * Z))
            m.add(ball(.056, 18, 12), HONEY, WOOD, (sx * (X + .035), H + .085, sz * (Z + .035)), angle=100).add(cyl(.036, .030, 16, .008), HONEY2, WOOD, (sx * (X + .035), H + .020, sz * (Z + .035)))
    for s in (-1, 1):
        m.add(bar([(x, H - .035 + .045 * math.cos(math.pi * x / 1.1), s * Z) for x in np.linspace(-X, X, 13)], .052, .062), HONEY, WOODX, angle=40)
        m.add(bar([(s * X, H - .035 + .03 * math.cos(math.pi * z / 1.0), z) for z in np.linspace(-Z, Z, 9)], .052, .062), HONEY, WOODZ, angle=40)
        for q in (-1, 1):   # braces
            m.add(bar(smooth([(q * X, H - .24, s * Z), (q * (X - .05), H - .11, s * Z), (q * (X - .18), H - .025, s * Z)], 4), .034, .036, up=(0, 0, 1)), HONEY, WOOD, angle=40)
            m.add(bar(smooth([(s * X, H - .24, q * Z), (s * X, H - .11, q * (Z - .05)), (s * X, H - .025, q * (Z - .17))], 4), .034, .036, up=(1, 0, 0)), HONEY, WOOD, angle=40)
    EX, EZ, RX = X + .095, Z + .095, .34
    def h(x, z):
        a, b = abs(z) / EZ, max(0, (abs(x) - RX * (1 - .25 * abs(z) / EZ)) / (EX - RX)); d = min(1, (a ** 7 + b ** 7) ** (1 / 7)); lift = .030 * (abs(x) / EX * abs(z) / EZ) ** 3; return H + .012 + .30 * (1 - d) ** 1.45 + .035 * (1 - (x / EX) ** 2) * d ** 6 * (1 if a > b else 0) + lift
    PAIR = ((.095, .150), (.175, .255), (.415, .490), (.515, .570), (.745, .825), (.850, .905)); xs_ = np.unique(np.r_[0, .045, [p for q in PAIR for p in q], .335, .620, .685, .955, 1]); nx, nz = 40, 20; xu = np.interp(np.linspace(0, 1, nx + 1), np.linspace(0, 1, len(xs_)), xs_); xu[[int(np.argmin(np.abs(xu - e))) for q in PAIR for e in q]] = [e for q in PAIR for e in q]
    X_ = lambda u: (float(np.interp(u, np.linspace(0, 1, nx + 1), xu)) * 2 - 1) * EX; V, F = grid(lambda u, v: (X_(u), h(X_(u), (v * 2 - 1) * EZ), (v * 2 - 1) * EZ), nx, nz); teal = lambda x: any(a < (x + EX) / (2 * EX) < b for a, b in PAIR)
    tb = [teal(np.mean(V[f], 0)[0]) for f in F]; m.add((V, F), [(1, 1, 1) if b else CREAM for b in tb], [TINT if b else CLOTH for b in tb], angle=60)
    ring = [(X_(u), EZ) for u in np.linspace(0, 1, nx + 1)] + [(EX, -(v * 2 - 1) * EZ) for v in np.linspace(0, 1, nz + 1)[1:]] + [(X_(1 - u), -EZ) for u in np.linspace(0, 1, nx + 1)[1:]] + [(-EX, (v * 2 - 1) * EZ) for v in np.linspace(0, 1, nz + 1)[1:-1]]; k = len(ring)
    def val(u, v):
        i = int(round(u * k)) % k; x, z = ring[i]; o = 1 + .018 * math.sin(math.pi * v * .9); return (x * o, h(x, z) - v * .052, z * o)
    V, F = grid(val, k, 3, True); m.add((V, F), CREAM, CLOTH, angle=60); hem = np.array([val(i / k, 1) for i in range(k + 1)]); m.add(tube(hem, .0085, 7, cap=False), (1, 1, 1), TINT, angle=100)
    m.add(tube([(-RX - .06, H + .325, 0), (RX + .06, H + .325, 0)], .024, 12), HONEY, WOODX, angle=80)
    for s in (-1, 1): m.add(ball(.042, 16, 10), HONEY, WOOD, (s * (RX + .085), H + .325, 0), angle=100)
    for x in (-.24, -.08, .08, .24): m.add(torus(.026, .008, 16, 6, (1, 2.0)), CREAM, CLOTH, (x, H + .325, 0), rot(0, 0, math.pi / 2), angle=100)
    medal(m, (0, H - .030, EZ + .022), None, .074, HONEY, IVORY, WOOD)
    for sx in (-1, 1):
        for sz in (-1, 1):
            tie = (sx * (X - .050), 0, sz * (Z + .004)); drape(m, (sx * (X - .03), 0, sz * Z), (sx * (X - .34), 0, sz * Z), tie, (sx * (X - .02), 0, sz * Z), .12, CREAM, H - .03, .05, .36)
            tie2 = (sx * (X + .004), 0, sz * (Z - .050)); drape(m, (sx * X, 0, sz * (Z - .03)), (sx * X, 0, sz * (Z - .28)), tie2, (sx * X, 0, sz * (Z - .02)), .12, (1, 1, 1), H - .03, .05, .36, 4, kind=TINT)
            ropes(m, (sx * (X - .012), .350, sz * (Z - .012)), .058, .0075, 2)
            m.add(lathe([(0, 0), (.013, .004), (.014, .040), (.008, .052), (.012, .062), (0, .072)], 8), CREAM, CLOTH, (sx * (X - .045), .265, sz * (Z + .050)), angle=80)
    # the sofa within
    m.add(rbox(.86, .075, .56, .018, 2), HONEY, WOODX, (0, .115, -.08))
    for sx in (-1, 1):
        for sz in (-.32, .16): m.add(rbox(.07, .08, .07, .014), HONEY, WOOD, (sx * .37, .04, sz))
    for sx in (-1, 1): m.add(rbox(.415, .105, .54, .040, 3), CREAM, CLOTH, (sx * .2095, .205, -.075)); m.add(rbox(.41, .235, .13, .048, 3), CREAM, CLOTH, (sx * .2095, .345, -.315), rot(-.14)); m.add(rbox(.085, .20, .52, .036, 3), CREAM, CLOTH, (sx * .455, .245, -.075))
    for x, c, r in ((-.27, '#1f9d8c', .35), (-.075, '#f4b52e', -.2)): m.add(cushion(.22, .10, .22), c, CLOTH, (x, .355, -.185), rot(0, r, 0) @ rot(math.pi / 2 - .32), angle=100)
    return m, dict(ground=.0, reach=.30)

def daybed():
    m = Model(); W, D = .45, .17
    for sx in (-1, 1):
        for sz in (-1, 1): h = .395 if sz < 0 else .275; m.add(rbox(.050, h, .050, .010, 2), HONEY, WOOD, (sx * (W - .025), h / 2, sz * D)).add(rbox(.066, .040, .066, .012, 2), CREAM, PLASTIC, (sx * (W - .025), .020, sz * D))
        for y in (.150, .195, .240): beam(m, (sx * (W - .025), y, -D), (sx * (W - .025), y, D), .020, .028)
    for y, h in ((.185, .032), (.245, .032), (.305, .032)): beam(m, (-W + .03, y, -D), (W - .03, y, -D), .020, h)
    m.add(bar([(x, .365 + .020 * math.cos(math.pi * x / .9), -D) for x in np.linspace(-W + .01, W - .01, 11)], .030, .050), HONEY, WOODX, angle=40)
    m.add(bar([(x, .115, D) for x in np.linspace(-W + .03, W - .03, 3)], .028, .066), HONEY, WOODX, angle=40); medal(m, (0, .115, D + .012), None, .030, HONEY2, IVORY, WOOD)
    m.add(rbox(.83, .085, .335, .034, 3, (3, 0, 1)), (1, 1, 1), TINT, (0, .185, .0))
    for x, c, r in ((-.27, '#f4b52e', .2), (-.09, '#f07a5c', -.12), (.10, '#f7ecd8', .1), (.28, '#23a392', -.2)): m.add(cushion(.185, .085, .185), c, CLOTH, (x, .305, -.085), rot(0, r, 0) @ rot(math.pi / 2 - .30), angle=100)
    return m, dict(ground=.0)

def table():
    m = Model(); m.add(cyl(.125, .022, 28, .008), HONEY, WOODX, (0, .200, 0)).add(cyl(.098, .012, 24, .005), HONEY, WOODX, (0, .095, 0))
    for i in range(4): a = TAU * (i + .5) / 4; m.add(tube([(.085 * math.cos(a), .205, .085 * math.sin(a)), (.108 * math.cos(a), .0, .108 * math.sin(a))], .0115, 8), HONEY, WOOD, angle=80)
    return duck(m, (0, .258, 0), rot(0, .5), .085, 1.0, kind=VINYL), dict(ground=.0)

BULB = [(.010, .046), (.076, .047), (.091, .068), (.095, .102), (.086, .150), (.058, .196), (.026, .228), (.013, .250), (.026, .272), (.058, .304), (.086, .350), (.095, .398), (.091, .432), (.076, .453), (.010, .454)]
def glass_frame():
    """The hourglass's frame (sheet 32), the same both ways up: it is turned over every minute. .5 tall, its neck at .25."""
    m = Model()
    for s in (1, -1):
        F = np.eye(3) if s > 0 else rot(math.pi); at = lambda x, y, z: np.array([0, .25, 0]) + F @ np.array([x, y, z])
        m.add(lathe(fillet([(0, -.240), (.136, -.240), (.150, -.230), (.147, -.213), (.132, -.207), (0, -.207)], [0, .006, .008, .007, .005, 0], 3), 40), HONEY, WOODX, at(0, 0, 0), F).add(lathe(fillet([(0, -.210), (.099, -.210), (.099, -.204), (.090, -.2005), (0, -.2005)], [0, .002, .003, .002, 0], 2), 32), CREAM, PLASTIC, at(0, 0, 0), F)
        m.add(lathe(fillet([(0, -.2425), (.112, -.2425), (.116, -.238), (0, -.238)], [0, .002, .002, 0], 2), 32), CREAM, PLASTIC, at(0, 0, 0), F)
        for r in (.094, .082): m.add(torus(r, .0028, 40, 6), TEAL, PLASTIC, at(0, -.2425, 0), F, angle=100)
        for i in range(4): a = TAU * (i + .5) / 4; m.add(ball(.022, 14, 9), HONEY, WOOD, at(.116 * math.cos(a), -.231, .116 * math.sin(a)), F, angle=100)
        for f in (0, math.pi): duck(m, at(.1478 * math.sin(f), -.2235, .1478 * math.cos(f)), F @ rot(0, f), .026, .14, '#8a5a30', '#8a5a30', WOOD, '#6b4322')
    P = fillet([(0, -.210), (.0115, -.210), (.0125, -.150), (.0165, -.090), (.0100, -.022), (.0145, 0), (.0100, .022), (.0165, .090), (.0125, .150), (.0115, .210), (0, .210)], [0, .003, .02, .03, .012, .008, .012, .03, .02, .003, 0], 3)
    for i in range(3):
        a = TAU * i / 3; x, z = .118 * math.cos(a), .118 * math.sin(a); m.add(lathe(P, 14), HONEY, WOOD, (x, .25, z), angle=70)
        for y in (.058, .424): ropes(m, (x, y, z), .0135, .0052, 3)
    return m, dict(ground=False, reach=.12, strength=.6)

def glass_bulbs(): return Model().add(lathe(smooth(BULB, 3), 30), (.80, .93, .95), 13, angle=100), dict(ground=False, strength=0)

def towel():
    """Laid out flat (06): thick terry, two bands near each end, its long sides lifting a little."""
    m = Model(); L, W, nu, nv = 1.0, .5, 40, 14
    def fn(u, v): x, z = (u - .5) * L, (v - .5) * W; return (x, .006 + .0060 * math.sin(x * 15 + z * 6) * math.sin(z * 8 + 1 + x * 3) + .0035 * max(0, math.sin(x * 31 - z * 19 + 2 * math.sin(z * 7))) ** 3 + .004 * (.2 + .8 * math.sin(x * 9 + 1.3) * math.sin(z * 5 + 2)) * (abs(2 * v - 1) ** 8 + abs(2 * u - 1) ** 14), z * (1 - .012 * math.sin(u * 9)))
    V, F = slab(fn, nu, nv, .017); band = lambda x: .275 < abs(x) < .345 or abs(x) > .485; b = [band(np.mean(V[f], 0)[0]) for f in F]
    return m.add((V, F), ['#fbf6ea' if q else (1, 1, 1) for q in b], [CLOTH if q else TINT for q in b], angle=70), dict(ground=.0, strength=.5)
MODELS = dict(glass_frame=glass_frame, glass_bulbs=glass_bulbs, parasol=parasol, chair=chair, lounger=lounger, cabana=cabana, daybed=daybed, table=table, towel=towel)
