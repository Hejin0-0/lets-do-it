"""The twelve things that drift in (small-asset sheets 01 to 12): six ships in bottles (without the stands they have on the sheets: here they are always afloat or carried), six islands
on a rim of stones. A bottle lies along x, its cork at +x, the pool's water level with the sea in it; an island's sea is at y = -.05."""
from kit import *
from plants import leaf, blade, frond, trunk, DEEP, MID, LIME, TIP, BARK
from stones import Boulder, heap

RED, WHITE, SEA, SEAL, SEA2, SAND_, NAVY, DARK = '#c4473a', '#fbf4e6', '#25a39d', '#2cb3ae', '#62d3c8', '#ecd3a0', '#2f3b4b', '#4d342a'
R, GLASS = .070, smooth([(0, -.172), (.034, -.1705), (.057, -.159), (.068, -.138), (.070, -.108), (.070, .045), (.067, .072), (.055, .095), (.040, .111), (.030, .124), (.0265, .138), (.0265, .156)], 3)
inner = lambda x: float(np.interp(x, GLASS[:, 1], GLASS[:, 0])) - .0035
SIDE = rot(0, 0, -math.pi / 2)   # what stands along y laid along x

# ----- the bottle, its sea -----
def bottle(wave=1.0, level=-.0305, seed=1, gold=True):
    m = Model(); m.add(lathe(GLASS, 36), '#dfeaf0', ACRYLIC, R=SIDE, angle=100)
    m.add(torus(.0285, .0052, 28, 8), GOLD, BRASS, (.147, 0, 0), SIDE, angle=100); m.add(torus(.0275, .0022, 28, 6), GOLD, BRASS, (.139, 0, 0), SIDE, angle=100)
    m.add(cyl(.0265, .034, 28, .005, 3), '#d9995c', WOOD, (.150, 0, 0), SIDE, shade=lambda V: .93 + .10 * np.sin(V @ [410, 330, 370]) * np.sin(V @ [-290, 510, 240])); duck(m, (.184, 0, 0), rot(0, math.pi / 2), .034, .30, GOLD if gold else '#8a5a30', '#ee8a2c' if gold else '#8a5a30', PLASTIC, '#5a3a20')
    x0, x1 = -.164, .088; nu, nv = 40, 9   # the sea: poured in, rounded at both ends, its top in waves
    def fn(u, v):
        q = (1 - math.cos(u * math.pi)) / 2; x = x0 + (x1 - x0) * q; r = inner(x); k = max(0, 1 - abs(2 * q - 1) ** 10) ** .5; w = math.sqrt(r * r - level * level)
        if v < .5: t = v * 4 - 1; z = t * w; y = level + wave * (1 - t ** 8) * (.0046 * math.sin(x * 70 + z * 24 + seed) + .0028 * math.sin(x * 39 - z * 58 + seed * 2)) - .004 * t ** 8
        else: a = math.asin(-level / r) + (math.pi - 2 * math.asin(-level / r)) * (v - .5) * 2; y, z = -r * math.sin(a), r * math.cos(a)
        c = level - .010; return (x, c + (y - c) * k, z * k)
    V, F = grid(fn, nu, nv * 2); m.add((V, F), SEA, VINYL, angle=70, shade=mix(np.array([[.88, .94, .97]]), lin(SEA2) / lin(SEA), (.55 * ss(level + .001, level + .0072 * wave, V[:, 1]))[:, None]))
    return m

# ----- hulls -----
class Hull:
    """A little ship's shell from x0 (stern) to x1 (bow): half beam b, its deck at top and its keel at bot; aft and fore lift its ends."""
    def __init__(s, x0, x1, b, top, bot, aft=.006, fore=.012, stern=.72, full=.42, both=False, rake=.016): s.x0, s.x1, s.b, s.top, s.bot, s.aft, s.fore, s.stern, s.full, s.both, s.rake = x0, x1, b, top, bot, aft, fore, stern, full, both, rake
    def sec(s, u):
        u = min(1, max(0, u)); f = max(0, 1 - max(0, (u - s.full) / (1 - s.full)) ** 2.2) ** .8; k = max(0, 1 - max(0, (s.full - u) / s.full) ** 2.2) ** .8 if s.both else mix(s.stern, 1, float(ss(0, s.full, u)))
        return max(s.b * f * k, .0006), s.top + s.aft * max(0, 1 - u / .45) ** 2 + s.fore * max(0, (u - .45) / .55) ** 2, s.bot + (s.top - s.bot) * (.55 * max(0, (u - .7) / .3) ** 2 + (.55 * max(0, (.3 - u) / .3) ** 2 if s.both else 0))
    def x(s, u, a): return s.x0 + (s.x1 - s.x0) * u - s.rake * (1 - min(1, a)) ** 1.6 * (max(0, (u - .55) / .45) ** 2 - (1 if s.both else .45) * max(0, (.40 - u) / .40) ** 2)   # its ends lean out over the water
    def u(s, x): return (x - s.x0) / (s.x1 - s.x0)
    def at(s, x, a=1.0, side=1, out=0.0):   # on the shell: a from the keel (0) to the rail (1)
        u = s.u(x); b, t, d = s.sec(u); return np.array([s.x(u, a), d + (t - d) * a ** 1.6, side * (b * (1 - (1 - a) ** 2.3) + out)])
    def shell(s, m, bands, kind=PLASTIC, nu=24, nv=7, inset=0, cut=None):
        """bands: [(up to this share of its height, colour)...]; cut(u, side) -> how much of the side is left there."""
        def fn(u, v):
            q = v * 2 - 1; b, t, d = s.sec(u); a = abs(q); a *= cut(u, q) if cut else 1; b = max(.0003, b - inset); d += inset; return (s.x(u, a) + (inset if u < .5 else -inset) * (1 if u in (0, 1) else 0), d + (t - d) * a ** 1.6, math.copysign(b * (1 - (1 - a) ** 2.3), q))
        V, F = grid(fn, nu, nv * 2); col = [next(c for h, c in bands if abs((k % (nv * 2) + .5) / nv - 1) <= h) for k in range(len(F))]; m.add((V, F if not inset else [f[::-1] for f in F]), col, kind, angle=60)
        if not s.both and not inset:   # the transom
            b, t, d = s.sec(0); o = [fn(0, j / (nv * 2)) for j in range(nv * 2 + 1)]; c = np.array([s.x(0, .5), (t + d) / 2, 0]); m.add((np.array(o + [c]), [[j, j + 1, len(o)] for j in range(len(o) - 1)] + [[len(o) - 1, 0, len(o)]]), bands[-1][1], kind, angle=30)
        return m
    def deck(s, m, color=HONEY, drop=.003, nu=20):
        def fn(u, v): b, t, _ = s.sec(u); return (s.x0 + (s.x1 - s.x0) * u, t - drop + .0010 * (1 - (v * 2 - 1) ** 2), (v * 2 - 1) * max(.0003, b - .0012))
        V, F = grid(fn, nu, 6); return m.add((V, F), [lin(color) * (1 - .07 * (k % 2)) for k in range(len(F))], WOODX, angle=60)
    def rail(s, m, color, r=.0021, a=1.0, lift=.0004, kind=WOODX, u0=0, u1=1, sides=(-1, 1)):
        for k in sides: m.add(tube([s.at(s.x0 + (s.x1 - s.x0) * u, a, k, .0004) + [0, lift, 0] for u in np.linspace(u0, u1, 18)], r, 6), color, kind, angle=100)
        return m
    def fence(s, m, u0, u1, h, n, color=HONEY, r=.0008):   # posts and a top rail
        for k in (-1, 1):
            P = [s.at(s.x0 + (s.x1 - s.x0) * u, 1, k, -.0012) for u in np.linspace(u0, u1, n)]; m.add(tube([p + [0, h, 0] for p in P], r, 4), color, WOODX, angle=100)
            for p in P: m.add(tube([p, p + [0, h, 0]], r, 4, cap=False), color, WOOD, angle=100)
        return m
def port(m, p, r, side, glass='#1d5f63', rim=GOLD):
    q = rot(side * math.pi / 2); m.add(torus(r, r * .28, 16, 6), rim, BRASS, p, q, angle=100); return m.add(ball(r * .96, 12, 5, .35), glass, VINYL, p, q, angle=100)
def mast(m, x, y0, y1, r=.0019, color='#b5803f', ball_=True, z=0):
    m.add(tube([(x, y0, z), (x, y1, z)], [r, r * .7], 8), color, WOOD, angle=100)
    return m.add(ball(r * 1.35, 8, 6), GOLD, BRASS, (x, y1 + r * .9, z), angle=100) if ball_ else m
def line(m, *ps, r=.00055, color='#c39a62'): return m.add(tube(ps, r, 4, cap=False), color, WOOD, angle=100)
def sail(m, a, b, c, belly=.006, color='#f3e9d6', d=None, nu=5, nv=6, t=.0014):
    """Cloth held by its corners a (top), b, c (foot); d: a fourth, when it hangs from a yard a-d."""
    a, b, c = (np.asarray(p, float) for p in (a, b, c)); e = a if d is None else np.asarray(d, float)
    def fn(u, v): p = mix(mix(a, e, u), mix(b, c, u), v); return p + np.array([0, 0, 1]) * belly * math.sin(math.pi * u) * math.sin(math.pi * min(1, v * (1 if d is not None else .95) + .02)) if d is None else p + np.array([1, 0, 0]) * belly * math.sin(math.pi * min(1, .10 + .85 * v)) * (1 - .35 * (2 * u - 1) ** 2)
    return m.add(slab(fn, nu, nv, t), color, CLOTH, angle=70)

def sailboat():
    m = bottle(seed=1, gold=False); h = Hull(-.118, .066, .0215, -.0165, -.044, .005, .007); h.shell(m, [(.80, '#b5402f'), (.90, WHITE), (1.1, '#a4382a')]); h.deck(m, '#dda566'); h.rail(m, HONEY2)
    m.add(rbox(.036, .015, .022, .002, 1), WHITE, PLASTIC, (-.070, -.010, 0)); m.add(rbox(.041, .0036, .027, .0014, 1), '#6b4631', WOODX, (-.070, -.0012, 0))
    for k in (-1, 1):
        for x in (-.080, -.070, -.060): m.add(rbox(.0052, .0058, .0012, .0005), '#3c4a52', VINYL, (x, -.0092, k * .0112))
    mast(m, -.012, -.018, .053); mast(m, -.094, -.016, .036); m.add(tube([(-.052, -.0065, 0), (.050, -.0065, 0)], .0011, 6), '#b5803f', WOODX, angle=100); m.add(tube([(-.116, -.004, 0), (-.094, -.004, 0)], .0010, 6), '#b5803f', WOODX, angle=100)
    sail(m, (-.0138, .049, 0), (-.050, -.0045, 0), (-.0138, -.0045, 0)); sail(m, (-.0095, .048, 0), (-.0095, -.0045, 0), (.049, -.0045, 0), .008); sail(m, (-.0957, .032, 0), (-.1150, -.002, 0), (-.0957, -.002, 0), .003)
    line(m, (-.012, .052, 0), (.062, -.008, 0)); line(m, (-.012, .052, 0), (-.094, .036, 0)); line(m, (-.094, .036, 0), (-.117, -.009, 0))
    for k in (-1, 1): line(m, (-.012, .050, 0), h.at(-.028, 1, k)); line(m, (-.012, .050, 0), h.at(.006, 1, k))
    return m, dict(ground=False, reach=.030, size=.2)

def steamer():
    m = bottle(seed=2); h = Hull(-.122, .062, .0225, -.0130, -.044, .004, .007); h.shell(m, [(.84, '#1f8784'), (.90, '#e0a43c'), (1.1, WHITE)]); h.deck(m, '#dcab72'); h.rail(m, HONEY)
    m.add(rbox(.074, .0165, .030, .002, 1), WHITE, PLASTIC, (-.054, -.0040, 0)); m.add(rbox(.082, .0030, .036, .0013, 1), HONEY, WOODX, (-.054, .0055, 0))
    m.add(rbox(.026, .0150, .024, .002, 1), WHITE, PLASTIC, (-.010, .0135, 0)); m.add(rbox(.032, .0030, .030, .0013, 1), HONEY, WOODX, (-.010, .0222, 0))
    for k in (-1, 1):
        for x in (-.080, -.064, -.032): m.add(rbox(.0085, .0070, .0012, .0005), '#2c6f70', VINYL, (x, -.0030, k * .0152))
        for x in (-.0175, -.0100, -.0025): m.add(rbox(.0052, .0066, .0012, .0005), '#2c6f70', VINYL, (x, .0145, k * .0122))
        for x in (-.108, -.012, .012, .034): port(m, h.at(x, .66, k, .0004), .0025, k, '#e8c35a')
        c = np.array([-.047, -.0190, k * .0275]); q = rot(k * math.pi / 2); m.add(torus(.0175, .0021, 24, 6), '#d9564a', PLASTIC, c, q, angle=100); m.add(torus(.0110, .0010, 20, 5), '#d9564a', PLASTIC, c, q, angle=100); m.add(cyl(.0042, .005, 12, .001), GOLD, BRASS, c - [0, 0, k * .002], q)
        for i in range(10): a = TAU * i / 10; d = np.array([math.cos(a), math.sin(a), 0]); m.add(tube([c + d * .003, c + d * .0172], .00085, 4, cap=False), '#d9564a', PLASTIC, angle=100); m.add(rbox(.0028, .0050, .0074, .0007), '#c84a3f', PLASTIC, c + d * .0185, rot(0, 0, a))
    m.add(cyl(.0074, .029, 18, .001), '#e0594b', PLASTIC, (-.066, .007, 0)); m.add(cyl(.0085, .0065, 18, .0012), '#1f6f70', PLASTIC, (-.066, .035, 0)); m.add(cyl(.0066, .0004, 18, 0), '#1c2b2c', PLASTIC, (-.066, .0415, 0)); m.add(torus(.0075, .0016, 18, 6), GOLD, BRASS, (-.066, .008, 0), angle=100)
    h.fence(m, .74, .97, .010, 6); mast(m, .036, -.012, .034, .0013, ball_=False); line(m, (.036, .033, 0), (.058, -.004, 0)); line(m, (.036, .033, 0), (.004, .023, 0))
    V, F = torus(.0062, .0022, 24, 7); m.add((V, F), [('#d9564a' if (k // 7 // 3) % 2 else WHITE) for k in range(len(F))], PLASTIC, (-.106, -.0035, .0125), rot(math.pi / 2, .5), angle=100)
    return m, dict(ground=False, reach=.030, size=.2)

def fore_aft(m, x, y0, y1, w0, w1, belly, color):
    """A square sail on its yard, turned to be read from the side, as the sheets draw them."""
    m.add(tube([(x - w1 - .003, y1, 0), (x + w1 + .003, y1, 0)], .0013, 6), '#a46f3a', WOODX, angle=100)
    a, b, c, e = (np.array(p, float) for p in ((x - w1, y1 - .0006, .001), (x - w0, y0, .001), (x + w0, y0, .001), (x + w1, y1 - .0006, .001)))
    return m.add(slab(lambda u, v: mix(mix(a, e, u), mix(b, c, u), v) + [0, 0, belly * math.sin(math.pi * min(1, .1 + .85 * v)) * (1 - .4 * (2 * u - 1) ** 2)], 7, 5, .0014), color, CLOTH, angle=70)
def pirate():
    m = bottle(seed=3); h = Hull(-.118, .068, .0220, -.0120, -.045, .004, .010); h.shell(m, [(.70, '#4a3128'), (.80, '#e0a43c'), (1.1, '#6b4430')]); h.deck(m, '#b97b45'); h.rail(m, '#e0a43c')
    m.add(rbox(.040, .0170, .0360, .002, 1), '#7a4c33', WOODX, (-.0985, -.0035, 0)); m.add(rbox(.045, .0030, .0400, .0012, 1), HONEY, WOODX, (-.0985, .0055, 0)); m.add(rbox(.045, .0022, .0385, .0009, 1), '#e0a43c', PLASTIC, (-.0985, -.0130, 0))
    for k in (-1, 1):
        for x in (-.112, -.0985, -.085): m.add(rbox(.0080, .0080, .0014, .0005), '#ffd277', LAMP, (x, -.0035, k * .0184)); m.add(rbox(.0100, .0100, .0010, .0005), '#4a3128', WOODX, (x, -.0035, k * .0180))
        for x in (-.060, -.024, .012, .036): port(m, h.at(x, .55, k, .0004), .0026, k, '#2b1d18')
        P = [np.array([x, .0075, k * .0190]) for x in (-.119, -.105, -.091, -.079)]; m.add(tube([p + [0, .0065, 0] for p in P], .0008, 4), HONEY, WOODX, angle=100); [m.add(tube([p, p + [0, .0065, 0]], .0008, 4, cap=False), HONEY, WOOD, angle=100) for p in P]
    for z in (-.009, .009): m.add(rbox(.0014, .0080, .0080, .0005), '#ffd277', LAMP, (-.1190, -.0035, z))
    h.fence(m, .32, .96, .0085, 11); mast(m, -.010, -.014, .054, .0021); mast(m, -.082, .006, .040, .0017)
    fore_aft(m, -.010, .029, .045, .0170, .0140, .005, NAVY); fore_aft(m, -.010, .002, .026, .0230, .0190, .007, NAVY); fore_aft(m, -.082, .027, .037, .0110, .0090, .004, NAVY); fore_aft(m, -.082, .0105, .025, .0150, .0125, .005, NAVY)
    sail(m, (.0115, .030, 0), (.0150, -.001, 0), (.058, -.002, 0), .005, NAVY); m.add(tube([(.050, -.004, 0), (.074, .004, 0)], .0011, 6), HONEY2, WOODX, angle=100); line(m, (-.010, .053, 0), (.073, .004, 0)); line(m, (-.010, .053, 0), (-.082, .040, 0)); line(m, (-.082, .039, 0), (-.119, .009, 0))
    m.add(slab(lambda u, v: (-.0095 + .016 * u, .0595 - .0085 * v + .0012 * math.sin(u * 6), .0014 * math.sin(u * 7)), 8, 3, .0010), NAVY, CLOTH, angle=70); duck(m, (-.0025, .0555, .0018), None, .0066, .3, GOLD); m.add(tube([(-.010, .053, 0), (-.010, .0605, 0)], .0008, 5), HONEY2, WOOD, angle=100)
    for k in (-1, 1): line(m, (-.010, .050, 0), h.at(-.030, 1, k)); line(m, (-.010, .050, 0), h.at(.010, 1, k)); line(m, (-.082, .037, 0), h.at(-.070, 1, k))
    return m, dict(ground=False, reach=.030, size=.2)

def oar(m, a, b, blade=.022, color=HONEY, tip=WHITE, band='#2f9d97', r=.0013):
    a, b = np.asarray(a, float), np.asarray(b, float); d = unit(b - a); X = frame(d); m.add(tube([a, b], r, 6), color, WOODX, angle=100); m.add(rbox(.0072, blade, .0020, .0009, 1), tip, PLASTIC, b + d * blade * .45, X)
    return m.add(rbox(.0074, blade * .24, .0023, .0008, 1), band, PLASTIC, b + d * blade * .30, X) if band else m
def open_boat(m, h, out, inside, gun, kind=PLASTIC, ribs=5, thwarts=(), cut=None):
    h.shell(m, out, kind, 26, 7, 0, cut); h.shell(m, [(1.1, inside)], WOODX, 26, 7, .0016, cut)
    for x in thwarts: b, t, d = h.sec(h.u(x)); m.add(rbox(.0105, .0022, b * 1.82, .0008, 1), HONEY, WOODZ, (x, d + (t - d) * .72, 0))
    for u in np.linspace(.12, .88, ribs):
        for k in (-1, 1):
            top = .97 * (cut(u, k) if cut else 1); m.add(tube([h.at(h.x0 + (h.x1 - h.x0) * u, a, k, -.0024) for a in np.linspace(.15, top, 6)], .0011, 5), HONEY2, WOOD, angle=100)
    return h.rail(m, gun, .0024, 1, 0, kind) if gun and not cut else m
def rowboat():
    m = bottle(seed=4, gold=False); h = Hull(-.112, .064, .0290, -.0080, -.043, .004, .011, .70); open_boat(m, h, [(.78, '#24958f'), (.90, '#2aa59f'), (1.1, WHITE)], '#a9683c', WHITE, PLASTIC, 6, (-.078, -.030, .018)); m.add(rbox(.0040, .024, .038, .0015, 1), WHITE, PLASTIC, (-.1115, -.0150, 0))
    m.add(rbox(.018, .0020, .020, .0008), '#e6b478', WOODX, (.0440, -.0035, 0)); oar(m, (.030, -.0060, -.010), (-.066, -.0035, -.013)); oar(m, (.026, -.0045, .012), (-.070, -.0015, .010))
    m.add(tube(smooth([(.050, -.004, 0), (.050, .018, 0), (.0535, .0265, 0), (.0600, .0265, 0), (.0620, .0215, 0)], 4), .0011, 6), GOLD, BRASS, angle=100); m.add(cyl(.0034, .0016, 12, .0004), GOLD, BRASS, (.050, -.003, 0)); m.add(cyl(.0030, .0070, 8, .0006), '#ffe19a', LAMP, (.0620, .0110, 0)); m.add(lathe([(.0052, .0180), (.0034, .0205), (.0008, .0220)], 8), GOLD, BRASS, (.0620, 0, 0), angle=30); m.add(cyl(.0044, .0014, 8, .0004), GOLD, BRASS, (.0620, .0098, 0))
    for i in range(4): a = TAU * (i + .5) / 4; m.add(tube([(.0620 + .0036 * math.cos(a), .0105, .0036 * math.sin(a)), (.0620 + .0036 * math.cos(a), .0185, .0036 * math.sin(a))], .0005, 4, cap=False), GOLD, BRASS, angle=100)
    return m, dict(ground=False, reach=.030, size=.2)

def longship():
    m = bottle(1.5, seed=5); h = Hull(-.112, .058, .0250, -.0090, -.044, .020, .020, both=True, full=.5, rake=.020); open_boat(m, h, [(.34, '#9c602f'), (.56, '#b87a42'), (.80, '#c98a4c'), (1.1, '#b87a42')], '#a9683c', '#b5733a', WOODX, 6, (-.072, -.046, -.008, .018))
    for x, k in ((h.x0, -1), (h.x1, 1)):   # the curled posts, growing out of the hull's ends
        c = np.array([x + k * .0010, .0335, 0]); P = [h.at(x, a, 1) * [1, 1, 0] for a in (.05, .35, .7, 1)] + [np.array([x + k * .0062, .0200, 0])] + [c + np.array([k * math.cos(a) * r, math.sin(a) * r, 0]) for a, r in zip(np.linspace(-.35, 4.8, 13), np.linspace(.0088, .0026, 13))]
        m.add(tube(smooth(P, 2), np.interp(np.linspace(0, 1, (len(P) - 1) * 2 + 1), [0, .3, 1], [.0034, .0046, .0020]), 8), '#b5733a', WOOD, angle=100)
    for k in (-1, 1):
        for i, x in enumerate(np.linspace(-.078, .024, 5)): p = h.at(x, .86, k, .0014); q = rot(k * (math.pi / 2 - .30)); m.add(cyl(.0092, .0022, 18, .0008), ('#2f9d8d', '#ee7466')[i % 2], PLASTIC, p, q); m.add(ball(.0026, 8, 5, .7), GOLD, BRASS, p + q @ np.array([0, .0024, 0]), q, angle=100); oar(m, h.at(x + .008, .92, k, 0), h.at(x + .017, .40, k, .0150), .010, HONEY, HONEY, None, .0010)
    mast(m, -.027, -.030, .0505, .0024, '#a46f3a', False); m.add(tube([(-.066, .044, .0035), (.012, .044, .0035)], .0017, 7), '#b5733a', WOODX, angle=100); n = 7
    V, F = slab(lambda u, v: (-.0275 + (u - .5) * (.066 + .010 * v), .0435 - .043 * v + .0040 * v * (2 * u - 1) ** 2, .0040 + .011 * math.sin(math.pi * min(1, .06 + .86 * v)) * (1 - .3 * (2 * u - 1) ** 2)), n * 3, 6, .0015); m.add((V, F), lambda p: '#e2604f' if int(np.clip(((p[0] + .0275) / (.066 + .010 * (.0435 - p[1]) / .043) + .5) * n, 0, n - 1)) % 2 else '#f6ead6', CLOTH, angle=70)
    for x in (-.064, .010): line(m, (x, .044, .0035), (x * .9 - .012, -.006, 0))
    line(m, (-.027, .050, 0), (.055, .010, 0)); line(m, (-.027, .050, 0), (-.110, .010, 0)); return m, dict(ground=False, reach=.030, size=.2)

def submarine():
    m = bottle(1.2, seed=6); T, T2 = '#1f9c90', '#177f77'; c = np.array([-.036, -.0185, 0]); prof = smooth([(0, -.082), (.0075, -.078), (.0165, -.060), (.0235, -.030), (.0250, 0), (.0225, .032), (.0150, .060), (.0070, .078), (0, .083)], 3); b = lambda x: float(np.interp(x, prof[:, 1], prof[:, 0]))
    m.add(lathe(prof, 26), T, PLASTIC, c, SIDE, angle=100)
    for x in (-.058, .052): m.add(torus(b(x) + .0002, .0010, 26, 5), GOLD, BRASS, c + [x, 0, 0], SIDE, angle=100)
    for k in (-1, 1): m.add(tube([c + [x, math.sin(.62) * (b(x) + .0003), k * math.cos(.62) * (b(x) + .0003)] for x in np.linspace(-.057, .051, 16)], .0010, 5), GOLD, BRASS, angle=100); [port(m, c + [x, .0015, k * (b(x) - .0004)], .0078, k, '#17585e') for x in (-.034, -.004, .026)]
    m.add(lathe(fillet([(.0185, .0), (.0165, .014), (0, .015)], [0, .004, 0], 3), 24), T, PLASTIC, c + [-.004, .0215, 0], np.diag([1.25, 1, .80]), angle=60); m.add(torus(.0192, .0011, 28, 5), GOLD, BRASS, c + [-.004, .0225, 0], np.diag([1.25, 1, .80]), angle=100); m.add(torus(.0062, .0011, 18, 5), GOLD, BRASS, c + [.004, .0370, 0], angle=100); m.add(cyl(.0055, .0012, 16, .0004), T2, PLASTIC, c + [.004, .0362, 0])
    for k in (-1, 1): [(m.add(rbox(.0092, .0058, .0014, .0006), GOLD, BRASS, c + [x, .0290, k * .0146], rot(-k * .14)), m.add(rbox(.0066, .0034, .0018, .0005), '#17585e', VINYL, c + [x, .0290, k * .0147], rot(-k * .14))) for x in (-.012, .003)]
    m.add(tube(smooth([(-.012, .036, 0), (-.012, .056, 0), (-.0140, .0600, 0), (-.0230, .0605, 0)], 4) + c, .0021, 8), GOLD, BRASS, angle=100); m.add(torus(.0024, .0008, 12, 5), GOLD, BRASS, c + [-.0235, .0605, 0], SIDE, angle=100)
    fin = fillet([(0, 0), (.026, 0), (.031, .022), (.020, .024)], [0, .001, .004, .004], 3)
    for a in (0, math.pi / 2, math.pi, -math.pi / 2): m.add(prism(fin, .0034, .0012, 1), T, PLASTIC, c + [.050, 0, 0] + rot(a) @ np.array([0, .0100, 0]), rot(a))
    e = c + np.array([.084, 0, 0]); m.add(ball(.0036, 10, 6), GOLD, BRASS, e, angle=100); [m.add(ball(1, 8, 5), GOLD, BRASS, e + rot(a) @ np.array([.0012, .0074, 0]), rot(a) @ rot(0, .5) @ np.diag([.0012, .0062, .0030]), angle=100) for a in (0, TAU / 4, TAU / 2, -TAU / 4)]
    q = rng(6); [m.add(ball(q.uniform(.0010, .0022), 6, 4), '#c9f3ee', VINYL, (q.uniform(-.13, .05), -.0285 + q.uniform(-.001, .004), q.choice([-1, 1]) * q.uniform(.034, .050)), angle=100) for _ in range(12)]
    return m, dict(ground=False, reach=.030, size=.2)

# ----- the islands -----
Y = -.050   # their sea
def stone(m, at, s, color='#7d838a', seed=1, moss=0, n=(12, 8)):
    """A worn pebble: a ball pressed out of true; moss: how far green comes down from its top."""
    q = rng(seed); k = q.normal(size=(3, 3)) * 2.2; ph = q.uniform(0, TAU, 3); V, F = ball(1, *n); V = V * (1 + .10 * np.sin(V @ k.T + ph).sum(1) / 1.7)[:, None]; c = lin(color) * q.uniform(.86, 1.12); sh = np.ones((len(V), 3)) * (.86 + .22 * ss(-.4, .9, V[:, 1]))[:, None]
    if moss: sh = mix(sh, np.ones(3) * lin('#8aa83c') / c, ss(1 - moss, 1 - moss + .14, V[:, 1] + .10 * np.sin(V @ [7, 0, 5]) + .08 * np.sin(V @ [-4, 0, 9]))[:, None])
    return m.add((V, F), c, STONE, at, rot(0, q.uniform(0, TAU)) @ np.diag(np.array(s) if hasattr(s, '__len__') else [s * 1.15, s * .8, s]), shade=sh, angle=100)
def pool(m, r, rim=None, seed=1, swell=.0016, inner_=.02, wob=.0, bed=None):
    """The sea round an island: a poured sheet with light running round it in thin lines; rim (y0, colour): a rounded edge of its own down to y0."""
    ph = seed * 1.7; O = lambda a: 1 + wob * (math.sin(3 * a + ph) + .6 * math.sin(5 * a + 2 * ph)) / 1.6; nu, nv = 72, 20
    V, F = grid(lambda u, v: (lambda a, q: (q * math.cos(a), Y + swell * (1 - ss(.9, 1, v)) * math.sin(q * 330 + 2.2 * math.sin(a * 5 + ph) + 1.3 * math.sin(a * 9 - ph)), q * math.sin(a)))(u * TAU, (inner_ + (r - inner_) * v) * O(u * TAU)), nu, nv, True)
    a, q = np.arctan2(V[:, 2], V[:, 0]), np.hypot(V[:, 0], V[:, 2]); w = (q - inner_) / (r - inner_); L = 0
    for k, (c, f) in enumerate(((.93, 4), (.72, 3), (.50, 5), (.30, 4))): d = w - c - .055 * np.sin(a * f + ph + k * 2) - .03 * np.sin(a * (f * 2 + 1) - ph * k); L = np.maximum(L, np.exp(-(d / .030) ** 2) * ss(-.35, .55, np.sin(a * (3 + k % 2) + ph * 1.3 + k * 1.9)))
    m.add((V, F), SEAL, VINYL, angle=100, shade=mix(np.ones((1, 3)), lin('#d6f7f0') / lin(SEAL), (.72 * L)[:, None]))
    if rim: y0, c = rim; prof = fillet([(r * .93, y0), (r * 1.012, y0), (r * 1.012, Y + .0012), (r * .965, Y + .0012), (r * .955, Y - .004)], [0, .007, .005, .003, 0], 4); V, F = lathe([(0, y0)] + list(map(tuple, prof)), 56, wobble=lambda a, y: O(-a)); m.add((V, F), c, VINYL, angle=100)
    return m
def shore(m, r, h, seed=1, color=SAND_, wob=.10, at=(0, 0), n=40, kind=PLASTER, flat=.55, sq=1.0):
    ph = rng(seed).uniform(0, TAU, 3); O = lambda a: 1 + wob * (.55 * math.sin(2 * a + ph[0]) + .5 * math.sin(3 * a + ph[1]) + .3 * math.sin(5 * a + ph[2]))
    prof = [(0, h)] + [(r * t, h * (1 - t ** (2 / max(.05, 1 - flat)) ) ** .8 if t < 1 else 0) for t in (.25, .5, .7, .82, .91, .97, 1)] + [(r * 1.01, -.004)]; V, F = lathe(prof[::-1], n, wobble=lambda a, y: O(a)); V = V * [1, 1, sq]
    return m.add((V, F), color, kind, (at[0], Y, at[1]), shade=lambda P: (.97 + .05 * np.sin(P @ [160, 0, 90]) * np.sin(P @ [-70, 0, 210]))[:, None] * np.ones(3), angle=100)
def rosette(m, at, r, n=7, seed=1, c0=DEEP, c1=LIME, up=.9, w=.24, droop=1.1):
    q = rng(seed)
    for i in range(n): a = TAU * i / n + q.uniform(-.2, .2); d = np.array([math.cos(a), up * q.uniform(.6, 1.3), math.sin(a)]); leaf(m, at, d, (0, 1, 0), r * q.uniform(.85, 1.15), r * w, droop, .30, 4, 1, c0, mix(lin(c0) if isinstance(c0, str) else c0, lin(c1) if isinstance(c1, str) else c1, q.uniform(.7, 1)), wide=.7)
    return m
def tuft(m, at, h=.018, n=5, seed=1):
    q = rng(seed)
    for i in range(n): a = TAU * i / n + q.uniform(-.3, .3); leaf(m, at, (math.cos(a) * .45, 1, math.sin(a) * .45), (math.cos(a), .2, math.sin(a)), h * q.uniform(.7, 1.1), h * .11, .7, .3, 3, 1, '#5e8a2e', '#b2cc52', wide=.6)
    return m
def marked(m, at, s, color, seed, up=.55, yaw=0, gold=True, moss=0, k=.95):
    """A stone with the duck on it, turned out over the rim: the mark is laid onto the stone's own curve."""
    s = np.array(s if hasattr(s, '__len__') else [s * 1.15, s * .8, s], float); at = np.asarray(at, float); R = rot(0, yaw) @ rot(-up); V, F = ball(1, 20, 13); ph = rng(seed).uniform(0, TAU, 2); wob = lambda D: 1 + .035 * np.sin(D @ [2.1, 1.3, -1.7] + ph[0]) + .03 * np.sin(D @ [-1.2, 2.4, 2.0] + ph[1])
    sh = np.ones((len(V), 3)) * (.86 + .22 * ss(-.4, .9, V[:, 1]))[:, None]; c = lin(color)
    if moss: sh = mix(sh, lin('#86a03a') / c, ss(.70, .84, V[:, 1] - .45 * V[:, 2] + .12 * np.sin(V @ [7, 0, 5]))[:, None])
    m.add((V * wob(V)[:, None] * s, F), color, STONE, at, shade=sh, angle=100); q = R.T @ np.diag(s); hit = 1 / np.linalg.norm(np.linalg.inv(np.diag(s)) @ R[:, 2]); size = min(s[0], s[1] * 1.25) * k * 1.12; col = GOLD if gold else c * .60; d = Model(); duck(d, (0, 0, 0), None, size, .34 if gold else .20, col, '#ee8a2c' if gold else col, PLASTIC if gold else STONE, '#5a3a20' if gold else c * .30)
    for i, W in enumerate(d.V): D = (np.stack([W[:, 0], W[:, 1], np.full(len(W), hit)], 1)) @ R.T; D /= np.linalg.norm(D, axis=1)[:, None]; e = D / np.linalg.norm(D / s, axis=1)[:, None]; n = e / s ** 2; n /= np.linalg.norm(n, axis=1)[:, None]; u = e / s; d.V[i] = e * wob(u / np.linalg.norm(u, axis=1)[:, None])[:, None] + n * W[:, 2:3]
    return m.join(d, at)
def lobes(n, deep, seed): ph = rng(seed).uniform(-.18, .18, n); return lambda a, y: 1 - deep * (1 - abs(math.sin((a + ph[int(a / TAU * n) % n] * 0) * n / 2)) ** .45)
def bank(m, r, n, color, seed=1, y0=-.100, y1=-.036, w=.034, deep=.085, kind=STONE):
    """The rim: stones shoulder to shoulder, one turned shape with a crease between each two."""
    O = lobes(n, deep, seed); q = rng(seed); tone = q.uniform(.86, 1.10, n); prof = [(0, y0), (r - .012, y0), (r, y0 + .006), (r + .008, mix(y0, y1, .42)), (r + .003, mix(y0, y1, .78)), (r - .008, y1), (r - w * .62, y1 - .001), (r - w, y1 - .010), (r - w - .002, Y - .006)]
    V, F = lathe(smooth(prof[1:], 2), n * 6, wobble=O); a = np.arctan2(-V[:, 2], V[:, 0]) % TAU; t = tone[(a / TAU * n).astype(int) % n]; m.add((V, F), color, kind, shade=(t * (.90 + .16 * ss(y0, y1, V[:, 1])))[:, None] * np.ones(3), angle=100); return m.add(cyl(r - .012, .004, 40, .001), lin(color) * .8, kind, (0, y0, 0))

def volcano():
    m = Model(); G = '#6b625f'; bank(m, .152, 17, G, 3, y0=-.088, w=.028); pool(m, .130, seed=1, inner_=.07); shore(m, .092, .011, 2, wob=.07); q = rng(9); ph = q.uniform(0, TAU, 4)
    prof = smooth([(.080, -.046), (.071, -.030), (.062, -.004), (.054, .022), (.047, .046), (.040, .064), (.033, .070), (.028, .066), (.025, .055)], 3); lump = lambda D: .5 * np.sin(D @ [62, 21, -34] + ph[0]) * np.sin(D @ [-28, 47, 58] + ph[1]) + .42 * np.sin(D @ [96, -58, 41] + ph[2]) * np.sin(D @ [33, 81, -90] + ph[3]) + .35 * np.sin(np.arctan2(D[:, 2], D[:, 0]) * 6 + D[:, 1] * 24)
    def O(a, y): r = float(np.interp(y, prof[:16, 1], prof[:16, 0])); return 1 + .125 * float(lump(np.array([[r * math.cos(a), y, -r * math.sin(a)]]))[0]) * (1 - .45 * float(ss(.050, .070, y)))
    V, F = lathe(prof, 60, wobble=O); m.add((V, F), '#5d5350', STONE, shade=lambda P: (.80 + .30 * ss(-.05, .08, P[:, 1]) + .16 * lump(P))[:, None] * np.ones(3), angle=100); lava = lathe([(.0290, .0595), (.018, .0617), (0, .0627)], 30, wobble=lambda a, y: O(a, .06)); m.add(lava, '#ff8a22', LAMP, shade=lambda P: mix(np.array([1.0, .62, .5]), np.array([1.15, 1.5, 1.6]), (1 - np.hypot(P[:, 0], P[:, 2]) / .03)[:, None].clip(0, 1)), angle=100)
    surf = lambda t, a: (lambda r, y: np.array([r * O(a, y) * math.cos(a), y, -r * O(a, y) * math.sin(a)]))(*[float(np.interp(t, np.linspace(0, 1, len(prof)), prof[:, k])) for k in (0, 1)]); A0 = -2.05; path = []
    for t in np.linspace(.80, .02, 22): a = A0 + .20 * math.sin(t * 13) * (1 - .5 * t); p = surf(t, a); path.append(p + np.array([math.cos(a), .45, -math.sin(a)]) * .0022)
    end = path[-1]; o = unit(np.array([end[0], 0, end[2]])); path += [end + o * .008 + [0, -.0005, 0], end + o * .015 + [0, -.002, 0]]; w = np.linspace(.0060, .0085, len(path)); w[-3:] = (.0105, .0120, .0095); m.add(tube(path, w, 9, flat=(1, .62)), '#ff6a1a', LAMP, shade=lambda P: (.80 + .5 * ss(-.05, .06, P[:, 1]))[:, None] * np.array([1, 1.1, 1]), angle=100)
    for i, (x, y, z, r) in enumerate((x, y - .010, z, r) for x, y, z, r in [(0, .088, 0, .0105), (.005, .101, .002, .0125), (.000, .115, -.002, .0135), (.010, .126, .002, .0160), (.022, .137, -.002, .0175), (.034, .148, .001, .0150), (.025, .152, .004, .0130), (.044, .139, .002, .0110)]): m.add(ball(r, 16, 11), '#f8f3ee', PLASTER, (x, y, z), angle=100)
    for i, (a, r, s) in enumerate([(2.0, .078, .034), (.2, .080, .030), (-1.28, .078, .030), (3.6, .078, .032)]): rosette(m, (r * 1.10 * math.cos(a), Y + .007, -r * 1.10 * math.sin(a)), s, 9, 20 + i, '#5f9a30', '#b6d957', 1.2, .25)
    for i, (a, r, s) in enumerate([(-1.62, .092, .0095), (-2.5, .090, .006), (-.35, .092, .0095), (-.72, .097, .004), (1.1, .094, .007), (2.7, .094, .0075)]): stone(m, (r * math.cos(a), Y + .007, -r * math.sin(a)), s, '#5f5753', 40 + i)
    return marked(m, (.062, Y + .010, .066), (.0185, .0150, .0155), '#5f5753', 7, .45, .45), dict(ground=False, reach=.045, size=.3)

def little_palm(m, at, H, lean, yaw, L, seed, n=10):
    q = rng(seed); p = Model(); r0, r1 = H * .062, H * .040; top = trunk(p, [(0, 0, 0), (lean * .15, H * .33, 0), (lean * .5, H * .68, 0), (lean, H, 0)], r0, r1, 8, 9); c = top + np.array([0, r1 * .6, 0]); p.add(ball(r1 * 1.25, 8, 5), '#8a6a34', WOOD, c, angle=100)
    for i in range(n):
        t = (i + .5) / n; a = i * 2.39996 + q.uniform(-.2, .2); g = np.clip(1.1 - t * 1.1 + q.uniform(-.1, .1), 0, 1)
        blade(p, c, a, L * (.84 + .28 * t) * q.uniform(.94, 1.06), L * .25, 5, 1.20 - .95 * t, 1.85 + .2 * t, 1.1, mix(DEEP, MID, .35 + g * .65), mix(MID, mix(LIME, TIP, .5), .25 + .75 * g), q=q, nq=3, nt=3)
    return m.join(p, at, rot(0, yaw))
def jungle():
    m = Model(); q = rng(12); n = 21; pool(m, .134, seed=3, inner_=.05); m.add(lathe([(0, -.100), (.134, -.100), (.138, -.080), (.132, Y - .004)], 34), '#5c4e45', STONE, angle=60)
    st = []
    for i in range(n): a = TAU * i / n; s = q.uniform(.019, .0275); r = .146 + q.uniform(-.003, .004); st.append(Boulder(200 + i, (r * math.cos(a), -.074 + s * .30, r * math.sin(a)), (s * 1.16, s * .98, s * 1.0), 16, 8, 3))
    for i, s in enumerate(st):   # dark and faceted, moss on some shoulders
        V, F, c = s.mesh(); V[:, 1] = np.maximum(V[:, 1], -.100); c = c * lin('#6d5d52') / c.mean(0) * 1.08; k = .80 * ss(.50, .80, (V[:, 1] - s.at[1]) / s.size[1] + .22 * np.sin(V[:, 0] * 130) * np.sin(V[:, 2] * 110)) * (i % 5 in (0, 2)); m.add((V, [list(f) for f in F]), (1, 1, 1), STONE, shade=mix(c, lin('#7f9836') * (.85 + .3 * c.mean(1, keepdims=True) / .12 * .5), k[:, None]), angle=100)
    shore(m, .092, .014, 5, wob=.14, at=(.018, -.016)); little_palm(m, (-.012, Y + .010, -.034), .168, -.022, .3, .082, 31, 12); little_palm(m, (.066, Y + .008, -.020), .118, .030, .5, .066, 32, 10); little_palm(m, (.030, Y + .010, -.052), .098, .008, 1.4, .054, 33, 9)
    for i, (x, z, s) in enumerate([(-.040, -.022, .036), (-.004, -.012, .032), (-.030, -.050, .034), (.012, -.030, .030), (.052, .004, .034), (.082, -.006, .030), (.050, -.050, .032), (.004, -.066, .030), (.074, -.040, .028)]): rosette(m, (x, Y + .010, z), s * 1.12, 9, 50 + i, '#4c9230', '#b0da4a', 1.05, .36, 1.25)
    from plants import flower; flower(m, (-.022, Y + .036, .006), unit([-.1, .55, 1]), .0125, PLASTIC, 5, rng(3), '#f6b426', '#d9791e'); flower(m, (.084, Y + .030, .016), unit([.4, .6, 1]), .0085, PLASTIC, 5, rng(4), '#f6b426', '#d9791e')
    for i, (x, z, s) in enumerate([(-.012, .032, .0070), (.034, .048, .0045), (.052, .038, .0038), (.010, .050, .0030)]): stone(m, (x, Y + .012, z), s, '#7b6b5f', 60 + i)
    for i, (x, z) in enumerate([(.050, .024), (.090, .024), (-.045, .010)]): tuft(m, (x, Y + .010, z), .014, 5, 70 + i)
    return marked(m, (.070, Y + .017, .034), (.0155, .0125, .0130), '#7b6b5f', 8, .42, .30), dict(ground=False, reach=.045, size=.3)

def snowy():
    m = Model(); B = '#8b98a4'; bank(m, .150, 9, B, 5, y1=-.054, w=.030, deep=.075); W = '#f5f8fc'; ph = 2.0; pool(m, .150, (-.056, '#2aa9a5'), 4, .0016, .06, .035); shore(m, .100, .026, 6, W, .06, flat=.30, kind=PLASTER)
    for i in range(9):   # stones under caps of snow
        a = TAU * i / 9 + .15 * math.sin(i * 5); r = .106 + .010 * math.sin(i * 3.1); s = .0125 + .0045 * ((i * 5) % 4) / 3; p = np.array([r * math.cos(a), Y + .003, r * math.sin(a)]); stone(m, p, (s * 1.25, s * .75, s * 1.05), B, 80 + i); stone(m, p + [0, s * .55, 0], (s * 1.20, s * .52, s * 1.0), W, 90 + i)
    m.add(lathe(smooth([(.0125, Y + .010), (.0092, Y + .032), (.0066, .10), (.0025, .19)], 3), 10, wobble=lambda a, y: 1 + .10 * math.sin(5 * a)), '#8a5a35', WOOD, angle=100); q = rng(15); n = 104; caps = []
    for i in range(n):
        f = i / (n - 1); y = mix(.008, .205, f ** .86); l = mix(.086, .015, f ** .80) * q.uniform(.86, 1.12); a = i * 2.39996 + q.uniform(-.15, .15); g = q.uniform(0, 1)
        frond(m, (0, y, 0), a, l, l * .46, 4, .30 + .35 * f + q.uniform(-.08, .08), 1.10, .62, 3, 1, '#123f27', mix(lin('#1f5f38'), lin('#5c9a48'), .10 + .70 * g), ribr=.030, start=.16, notch=.42, sweep=.95, ribcol='#3c4a26', puff=.20)
        if i % 13 == 5 and f < .85: caps.append((a, y, l))
    for a, y, l in caps + [(1.9, .10, .052), (.9, .050, .068), (1.35, .150, .034)]: r = l * .72; d = np.array([math.cos(a), 0, math.sin(a)]); s = .0085 + l * .055; stone(m, d * r + [0, y + l * .06, 0], (s * 1.35, s * .62, s), W, int(abs(y) * 1e4) + 7, 0, (12, 8))
    m.add(lathe(smooth([(.0120, .204), (.0098, .211), (.0040, .222), (0, .227)], 2), 12, wobble=lambda a, y: 1 + .14 * math.sin(4 * a + 1)), W, PLASTER, angle=100); m.add(ball(1, 12, 7), W, PLASTER, (0, .2045, 0), np.diag([.0123, .0040, .0123]), angle=100)
    return duck(m, (.1110, -.074, .1055), rot(0, .81), .028, .16, lin(B) * .62, lin(B) * .62, STONE, lin(B) * .35), dict(ground=False, reach=.045, size=.3)

def slab_sea(m, r, seed, wob=.02): return pool(m, r, (-.067, '#1d9793'), seed, .0016, .02, wob)
def ring_of_stones(m, n, r, s, seed, color='#7d858c', moss=0, skip=()):
    q = rng(seed)
    for i in range(n):
        a = TAU * (i + q.uniform(-.2, .2)) / n
        if any(abs((a - k + math.pi) % TAU - math.pi) < w for k, w in skip): continue
        k = s * q.uniform(.72, 1.22); stone(m, (r * q.uniform(.95, 1.04) * math.cos(a), Y + k * .22, r * q.uniform(.95, 1.04) * math.sin(a)), (k * 1.2, k * .86, k), color, seed * 50 + i, moss if i % 2 else 0)
    return m
def pane(m, at, w, h, yaw=0, arch=True, frame_='#9a6a40', glow='#ffc04c', R_=None):
    q = rot(0, yaw) if R_ is None else R_; o = [(-w / 2, -h / 2), (w / 2, -h / 2)] + ([(w / 2 * math.cos(t), h / 2 - w / 2 + w / 2 * math.sin(t)) for t in np.linspace(0, math.pi, 7)] if arch else [(w / 2, h / 2), (-w / 2, h / 2)]); p = np.asarray(at, float)
    m.add(prism(np.array(o) * 1.34, .0022, .0005, 1), frame_, WOOD, p, q); m.add(prism(o, .0030, .0003, 1), glow, LAMP, p, q); m.add(rbox(w * .13, h, .0036, .0003), frame_, WOOD, p, q); return m.add(rbox(w, w * .13, .0036, .0003), frame_, WOOD, p, q)
def lighthouse():
    m = Model(); slab_sea(m, .160, 5); shore(m, .098, .016, 8, wob=.07); ring_of_stones(m, 17, .134, .0185, 4, '#7d868e', skip=((1.10, .24),)); marked(m, (.054, Y + .006, .122), (.0275, .0215, .0215), '#747d84', 9, .50, .35, False)
    y0, y1 = Y + .032, .118; r = lambda y: mix(.0415, .0265, ss(0, 1, (y - y0) / (y1 - y0)) * .5 + .5 * (y - y0) / (y1 - y0)); m.add(cyl(.0475, .026, 32, .003), '#8d949a', STONE, (0, y0 - .024, 0)); ys = np.linspace(y0, y1, 13); V, F = lathe([(float(r(y)), y) for y in ys], 32); m.add((V, F), lambda p: ('#e0614e', '#faf0de')[int((p[1] - y0) / (y1 - y0) * 4) % 2], PLASTER, angle=100)
    B = '#7a4d35'; m.add(lathe(fillet([(.026, .112), (.034, .118), (.0415, .121), (.0415, .1265), (0, .1265)], [0, .002, .001, .001, 0], 2), 32), B, WOOD, angle=50)
    for h_ in (.1355, .1445): m.add(torus(.0400, .0011, 32, 5), B, WOOD, (0, h_, 0), angle=100)
    for i in range(12): a = TAU * i / 12; m.add(tube([(.0400 * math.cos(a), .126, .0400 * math.sin(a)), (.0400 * math.cos(a), .1450, .0400 * math.sin(a))], .0011, 5, cap=False), B, WOOD, angle=100)
    m.add(cyl(.0215, .029, 24, .001), '#ffc048', LAMP, (0, .1265, 0)); [m.add(rbox(.0024, .030, .0024, .0006), B, WOOD, (.0222 * math.cos(a), .1415, .0222 * math.sin(a)), rot(0, -a)) for a in np.linspace(0, TAU, 8, endpoint=False)]; m.add(torus(.0222, .0015, 24, 5), B, WOOD, (0, .1555, 0), angle=100)
    m.add(lathe([(0, .1560), (.0320, .1560), (.0325, .1590), (.0170, .1745), (.0055, .1880), (0, .1890)], 32, wobble=lambda a, y: 1 + .015 * math.cos(8 * a)), '#d8594a', PLASTIC, angle=60); m.add(cyl(.0040, .009, 10, .0015, r2=.0022), B, WOOD, (0, .1870, 0)); [m.add(tube([(.0322 * math.cos(a), .1600, .0322 * math.sin(a)), (.0172 * math.cos(a), .1755, .0172 * math.sin(a)), (.0055 * math.cos(a), .1890, .0055 * math.sin(a))], .0009, 4), '#c04a3d', PLASTIC, angle=100) for a in np.linspace(0, TAU, 8, endpoint=False)]
    for y in (.040, .080): pane(m, (0, y, float(r(y)) + .0002), .0095, .0155)
    yd = y0 + .0190; m.add(prism([(-.0095, -.016), (.0095, -.016)] + [(.0095 * math.cos(t), .006 + .0095 * math.sin(t)) for t in np.linspace(0, math.pi, 9)], .008, .0012, 1), '#8d949a', STONE, (0, yd, .0405)); m.add(prism([(-.0066, -.016), (.0066, -.016)] + [(.0066 * math.cos(t), .006 + .0066 * math.sin(t)) for t in np.linspace(0, math.pi, 9)], .0100, .0006, 1), '#8a5630', WOOD, (0, yd, .0405)); m.add(ball(.0010, 6, 4), GOLD, BRASS, (.0040, yd - .002, .0458), angle=100)
    for i in range(4): m.add(rbox(.030, .026 - .0056 * i, .0100, .0012, 1), lin('#8d949a') * (1 - .04 * (i % 2)), STONE, (0, y0 + .0020 - .0056 * i - (.026 - .0056 * i) / 2, .0515 + .0092 * i))
    for i, (a, r_) in enumerate([(.5, .078), (1.2, .080), (2.1, .074), (2.8, .080), (-.6, .078), (-1.5, .076), (-2.4, .080), (.1, .084)]): tuft(m, (r_ * math.cos(a), Y + .011, r_ * math.sin(a)), .020, 4, 100 + i)
    for i in range(7): a = 1.9 + i * .9; stone(m, (.074 * math.cos(a), Y + .013, .074 * math.sin(a)), .0030 + .0012 * (i % 3), '#8b9096', 120 + i, 0, (8, 5))
    return m, dict(ground=False, reach=.045, size=.3)

def coral(m, at, s, seed, color='#ee6a5e'):
    q = rng(seed); at = np.asarray(at, float); tips = []
    for i in range(5):
        a = TAU * i / 5 + q.uniform(-.3, .3); e = at + np.array([math.cos(a) * .42, q.uniform(.75, 1.1), math.sin(a) * .42]) * s; k = at + (e - at) * [.45, .55, .45]; tips.append((k, e)); m.add(tube(smooth([at, k, e], 3), np.linspace(.115, .085, 7) * s, 7), color, PLASTIC, angle=100)
        if i % 2 == 0: d = unit([math.cos(a + 1.3), 1.4, math.sin(a + 1.3)]); m.add(tube([k, k + d * s * .42], [.085 * s, .075 * s], 7), color, PLASTIC, angle=100)
    return m
def wreck():
    m = Model(); slab_sea(m, .162, 7, .012); G = '#7e8a89'; ring_of_stones(m, 15, .132, .0200, 6, G, .32, ((1.18, .22),)); marked(m, (.046, Y + .009, .122), (.0300, .0255, .0235), '#77827f', 10, .48, .35, False, 1)
    s = Model(); h = Hull(-.098, .092, .036, .026, -.022, .006, .010, .80); zig = lambda u, k: 1.0 if k < 0 or u > .50 else .56 + .26 * abs(((u * 9.5) % 1) * 2 - 1) + .10 * math.sin(u * 40) + (0 if u < .42 else (u - .42) / .08 * .18)
    h.shell(s, [(.30, '#8a5530'), (.52, '#9c6338'), (.76, '#a86d3e'), (1.1, '#955d34')], WOODX, 40, 9, 0, zig); h.shell(s, [(.4, '#7a4a2a'), (.7, '#8a5530'), (1.1, '#955d34')], WOODX, 40, 9, .0026, zig)
    for k in (-1, 1): s.add(tube([h.at(h.x0 + (h.x1 - h.x0) * u, zig(u, k), k, -.0010) + [0, .0010, 0] for u in np.linspace(0, 1, 40)], .0034, 7), '#d9a05c', WOODX, angle=100)
    for u in np.linspace(.12, .86, 6):
        for k in (-1, 1): s.add(tube([h.at(h.x0 + (h.x1 - h.x0) * u, a, k, -.0042) for a in np.linspace(.1, zig(u, k) * .99, 7)], .0025, 6), '#c08a50', WOOD, angle=100)
    b, t, d = h.sec(0); s.add(rbox(.006, .040, b * 1.86, .002, 1), '#955d34', WOODZ, (h.x0, d + .026, 0)); s.add(tube([h.at(h.x1, a, 1) * [1, 1, 0] + [0, .004 * a, 0] for a in (.1, .4, .7, 1)], .0036, 7), '#d9a05c', WOOD, angle=100)
    for x in (.020, .060): b, t, d = h.sec(h.u(x)); s.add(rbox(.013, .0040, b * 1.80, .001, 1), '#c08a50', WOODZ, (x, d + (t - d) * .70, 0))
    m.join(s, (.004, Y + .010, -.006), rot(.24, -.42, -.10)); m.add(tube([(.018, Y + .010, .036), (-.074, .094, -.030)], [.0056, .0050], 9), '#b5753f', WOOD, angle=80); m.add(tube([(-.0005, Y + .030, .0225), (.020, Y + .008, .0375)], .0066, 9), '#d9a05c', WOOD, angle=80)
    for i, (x, z, k) in enumerate([(-.106, .050, .046), (.088, .092, .046), (.100, -.052, .038), (-.020, -.112, .042), (-.050, .094, .026)]): coral(m, (x, Y - .002, z), k, 130 + i)
    for i in range(9): a = .4 + i * .83; stone(m, (.106 * math.cos(a), Y + .001, .106 * math.sin(a)), .0060 + .0025 * (i % 3), G, 150 + i, 0, (9, 6))
    return m, dict(ground=False, reach=.045, size=.3)

def house(m, at, yaw, w, h, dp, wall, roof, seed, trim='#d9a05c'):
    p = Model(); g = w * .42; p.add(prism([(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + g), (-w / 2, h)], dp, .0012, 1), wall, PLASTER); a = math.atan2(g, w / 2); L = math.hypot(g, w / 2) + .007
    for k in (-1, 1):
        for i in range(4): u = (i + .5) / 4; c = np.array([k * (math.cos(a) * L * (1 - u)), h + g + .0035 - math.sin(a) * L * (1 - u) + .0008 * (i % 2), 0]); p.add(rbox(L / 4 * 1.10, .0040, dp + .014, .0012, 1), lin(roof) * (1 + .05 * (i % 2) - .03 * i), PLASTIC, c, rot(0, 0, -k * a))
    p.add(rbox(.0120, .0215, .0030, .0008, 1), '#8f5a32', WOOD, (0, .0108, dp / 2 + .0006)); p.add(rbox(.0165, .0030, .0070, .0008), trim, WOOD, (0, .0232, dp / 2 + .0016)); [p.add(rbox(.0020, .0225, .0040, .0006), trim, WOOD, (k * .0070, .0112, dp / 2 + .0008)) for k in (-1, 1)]; p.add(ball(.0010, 6, 4), GOLD, BRASS, (.0038, .0105, dp / 2 + .0026), angle=100)
    for x in (-w * .33, w * .33): pane(p, (x, h * .54, dp / 2 + .0004), .0088, .0100, 0, False, trim, '#9fd4dc')
    for k in (-1, 1): pane(p, (k * (w / 2 + .0004), h * .52, 0), .0092, .0104, k * math.pi / 2, False, trim, '#9fd4dc')
    return m.join(p, at, rot(0, yaw))
def village():
    m = Model(); slab_sea(m, .164, 8, .035); shore(m, .108, .017, 11, wob=.05, at=(.004, -.018), sq=.88); G = '#76828b'
    for i, (a, r, s) in enumerate([(-2.6, .134, .018), (-2.95, .140, .015), (2.18, .138, .015), (-2.1, .140, .013), (-.5, .138, .016), (-.1, .142, .014), (.35, .138, .017), (.70, .140, .014), (-1.4, .142, .015), (-.95, .142, .013)]): stone(m, (r * math.cos(a), Y + s * .15, r * math.sin(a)), (s * 1.25, s * .80, s), G, 160 + i)
    marked(m, (-.128, Y + .004, .044), (.0250, .0190, .0205), G, 11, .62, -.35, False); y = Y + .0150
    house(m, (-.056, y, -.036), .42, .056, .043, .046, '#f3e6cd', '#de5b4c', 1); house(m, (.010, y, -.052), .08, .055, .048, .048, '#7fbcae', '#3d95a8', 2); house(m, (.071, y, -.014), -.30, .052, .038, .044, '#f3e6cd', '#e0b472', 3)
    m.add(rbox(.0130, .0300, .0130, .001, 1), '#8f8478', STONE, (.022, y + .072, -.064)); m.add(rbox(.0170, .0040, .0170, .001, 1), '#6d5b4d', STONE, (.022, y + .088, -.064)); [m.add(ball(r, 14, 9, .92), '#fbf7f2', PLASTER, p, angle=100) for p, r in (((.022, y + .096, -.064), .0062), ((.0245, y + .1075, -.064), .0084), ((.0195, y + .1220, -.064), .0100))]
    J = rot(0, .42); o = np.array([-.024, Y, .092]); K = 1.28; D = Model()   # the jetty, its boat, what stands about
    for i in range(9): D.add(rbox(.0380, .0038, .0070, .001, 1), lin(HONEY) * (1.02 - .09 * (i % 2)), WOODX, (0, .0185, .030 - .0078 * i))
    for x in (-.0155, .0155):
        for z in (.026, -.004, -.030): D.add(cyl(.0034, .030, 9, .0010), HONEY2, WOOD, (x, -.010, z)); D.add(cyl(.0026, .0018, 8, .0006), '#e8b878', WOOD, (x, .0202, z))
        D.add(tube([(x, .0150, z) for z in (.030, -.034)], .0018, 5), HONEY2, WOODX, angle=100)
    m.join(D, o, J, K)
    b = Model(); h = Hull(-.028, .028, .0105, .0075, -.0070, .002, .004, both=True, full=.5); open_boat(b, h, [(1.1, '#b87438')], '#8f5a30', '#d9a05c', WOODX, 3, (-.009, .010)); m.join(b, (.046, Y + .004, .112), rot(0, .80), 1.30); line(m, *smooth([(.006, Y + .013, .121), (.014, Y + .005, .130), (.022, Y + .013, .136)], 4), r=.0011, color='#e6cfa0')
    for i, (x, z) in enumerate([(-.006, .000), (-.001, .013), (.005, .026), (-.008, .036)]): stone(m, (x, y + .0010, z), (.0062, .0020, .0046), '#8e979c', 180 + i, 0, (9, 5))
    m.add(lathe([(0, 0), (.0050, 0), (.0064, .007), (.0050, .014), (0, .014)], 12), '#a5652f', WOOD, (.036, y - .001, .014), angle=50); [m.add(torus(r, .0007, 14, 4), '#6b4630', WOOD, (.036, y - .001 + q, .014), angle=100) for q, r in ((.003, .0058), (.011, .0058))]
    m.add(rbox(.0165, .0125, .0130, .001, 1), '#a5652f', WOODX, (-.074, y + .0045, -.002), rot(0, .4)); [m.add(rbox(.0172, .0022, .0137, .0006), '#c98a4c', WOODX, (-.074, y + .0045 + k * .0052, -.002), rot(0, .4)) for k in (-1, 1)]
    for i, (x, z, s) in enumerate([(-.088, .002, .0062), (-.082, .008, .0048), (.058, .044, .0060), (.066, .040, .0050), (.062, .048, .0042), (.096, .004, .0050)]): m.add(ball(s, 10, 7, .85), '#77a93a', LEAF, (x, y + .001, z), angle=100)
    return m, dict(ground=False, reach=.045, size=.3)

def afloat(f):   # a bottle lies in the water up to its own little sea
    def g():
        m, d = f(); m.V = [V - [0, .022, 0] for V in m.V]; return m, d
    return g
MODELS = {'collectible-' + k: afloat(f) if k[0] == 'b' else f for k, f in {'bottle-first': sailboat, 'bottle-second': steamer, 'bottle-third': pirate, 'bottle-fourth': rowboat, 'bottle-fifth': submarine, 'bottle-sixth': longship, 'diorama-first': volcano, 'diorama-second': jungle, 'diorama-third': snowy, 'diorama-fourth': lighthouse, 'diorama-fifth': wreck, 'diorama-sixth': village}.items()}
