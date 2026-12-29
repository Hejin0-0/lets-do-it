"""What the ducks wear (src/pool/hats.js): made about the middle of a duck's head, a ball of radius R; the bill along +x,
y up. Each duck's own head (duck-shape.js head) moves and grows them to fit. The propeller's blades turn about their own origin."""
from kit import *
R = .0525
INK, RED, GILT, WHITE = '#24212b', '#d8392f', '#f0b93a', '#fdf6ea'
KEEP = dict(ground=False, reach=.03, strength=.75)

def on(r): return math.sqrt(R * R - r * r)   # how high a ring of radius r sits on the head
def tilt(m, back=0.0, side=0.0):
    """The whole thing leaned on the head: back over the tail, and to one side."""
    return Model().join(m, (0, 0, 0), rot(side, 0, back))
def fluff(r, seg, rings, amount, seed):
    """A ball of wool: every other point drawn out."""
    V, F = ball(r, seg, rings); g = rng(seed); return V * (1 + amount * g.uniform(-1, 1, (len(V), 1))), F
def fur(rad, r, seg, seed):
    V, F = torus(rad, r, seg, 7); g = rng(seed); a = np.arctan2(V[:, 2], V[:, 0]); c = np.stack([np.cos(a) * rad, 0 * a, np.sin(a) * rad], 1); return c + (V - c) * (1 + .30 * g.uniform(-1, 1, (len(V), 1))), F

def party():
    m = Model(); r, h, y = .0285, .066, on(.0285) - .0012; n = 40; cols = ['#ef4f73', '#ef4f73', '#ffd24a', '#38b6c4', '#38b6c4', '#fff4dc']
    V, F = grid(lambda u, v: ((r * (1 - v) + .0016) * math.cos(TAU * u + 2.0 * v), y + h * v, -(r * (1 - v) + .0016) * math.sin(TAU * u + 2.0 * v)), n, 14, True)
    m.add((V, F), [cols[(i // 14) * 12 // n % 6] for i in range(len(F))], PAINT, angle=80)
    m.add(torus(r + .0008, .0022, 40, 8), GILT, PLASTIC, (0, y + .0005, 0), angle=90)
    m.add(fluff(.0105, 18, 12, .13, 3), WHITE, CLOTH, (0, y + h + .003, 0), angle=30)
    m = tilt(m, .16, -.10)
    for s in (1, -1): m.add(tube([(-.004 + .012 * math.sin(a), (R + .0006) * math.cos(a), s * (R + .0006) * math.sin(a)) for a in np.linspace(.58, 2.25, 14)], .0008, 5), WHITE, PLASTIC, angle=100)   # its elastic, under the chin
    return m, KEEP

def tophat():
    m = Model(); r, y, h = .0290, on(.0290) + .0016, .046
    def brim(u, v): a = TAU * u; q = r - .003 + (.0215 - .004 * abs(math.cos(a)) ** 2) * v; return (q * math.cos(a), y + .0115 * v ** 2 * math.sin(a) ** 2 - .0035 * v * math.cos(a) ** 2, -q * math.sin(a))
    V, F = grid(brim, 48, 5, True); T = V - [0, .0020, 0]; k = len(V); w = 6; rim = [[i * w + 5, i * w + 5 + k, (i + 1) % 48 * w + 5 + k, (i + 1) % 48 * w + 5] for i in range(48)]
    m.add((np.vstack([V, T]), F + [[i + k for i in reversed(f)] for f in F] + rim), INK, CLOTH, angle=70)
    m.add(tube([(p[0], p[1] - .001, p[2]) for p in [brim(i / 48, 1) for i in range(49)]], .0017, 6, False), '#3a3543', CLOTH, angle=90)
    m.add(lathe(fillet([(r, y - .001), (r * .955, y + h * .45), (r * 1.06, y + h), (0, y + h + .0012)], [0, .02, .0035, 0], 4), 44), INK, CLOTH, angle=60)
    m.add(lathe([(r + .0004, y + .0008), (r + .0012, y + .0014), (r * .975 + .0013, y + .0118), (r * .97 + .0002, y + .0124)], 44), RED, CLOTH, angle=60)
    a = math.pi * .30; q = r + .0016   # a gilt buckle on the band
    d = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)]); up = np.array([0, 1.0, 0]); c = d * q + up * (y + .0068)
    m.add(tube([c + side * x + up * z for x, z in ((-.0065, -.0058), (.0065, -.0058), (.0065, .0058), (-.0065, .0058), (-.0065, -.0058))], .0012, 6), GILT, BRASS, angle=80)
    return tilt(m, .14, .16), KEEP

def crown():
    m = Model(); r, y = .0335, on(.0335) - .001; n = 72
    def wall(u, v):
        a = TAU * u; p = (a * 6 / TAU) % 1; peak = max(0.0, 1 - abs(p - .5) * 2.0); top = .0150 + .0205 * peak ** 1.15; q = r + .0062 * v * (top / .0355) ** .8
        return (q * math.cos(a), y + .001 + top * v, -q * math.sin(a))
    V, F = grid(wall, n, 7, True); C = V.copy(); C[:, 0] *= .935; C[:, 2] *= .935; k = len(V); w = 8
    rim = [[i * w + 7, (i + 1) % n * w + 7, (i + 1) % n * w + 7 + k, i * w + 7 + k] for i in range(n)]
    m.add((np.vstack([V, C]), F + [[i + k for i in reversed(f)] for f in F] + rim), GILT, BRASS, angle=55)
    for i in range(6):
        a = TAU * (i + .5) / 6; q = r + .0050; m.add(ball(.0040, 12, 8), '#fff3df' if i % 2 else GILT, VINYL if i % 2 else BRASS, (q * math.cos(a), y + .0375, -q * math.sin(a)), angle=100)
        d = np.array([math.cos(a), 0, -math.sin(a)]); f = frame(d); e = r + .0012
        m.add(ball(.0046, 12, 7, .62), ['#d8264a', '#1ba394', '#3f6fe0'][i % 3], VINYL, d * e + [0, y + .0125, 0], f, angle=100); m.add(torus(.0047, .0011, 16, 6), GILT, BRASS, d * e + [0, y + .0125, 0], f, angle=100)
        a = TAU * i / 6; d = np.array([math.cos(a), 0, -math.sin(a)]); m.add(ball(.0024, 9, 6, .7), '#fff6e6', VINYL, d * (r + .0014) + [0, y + .0105, 0], frame(d), angle=100)
    m.add(fur(r + .0005, .0048, 64, 5), WHITE, CLOTH, (0, y + .0008, 0), angle=35)
    m.add(lathe([(r * .93, y + .006), (r * .86, y + .016), (r * .60, y + .0235), (r * .28, y + .0245), (0, y + .0235)], 36, wobble=lambda a, q: 1 + .035 * math.cos(a * 6)), '#b3213c', CLOTH, angle=80)
    return tilt(m, .12, -.06), KEEP

def shades(folded=False):
    """Thick round-cornered frames bent to the head, the glasses dark and a little domed; the bridge clears the bill. Folded: as they lie on the bench (house.py)."""
    m = Model(); Q = R + .0068; y0 = .0135; bend = lambda u, v, o=0.0: np.array([(Q + o) * math.cos(u / Q), y0 + v, (Q + o) * math.sin(u / Q)])
    def rim(s, k=1.0):   # one eye's outline: broad at the top, drawn in below, more on the inner side
        out = []
        for a in np.linspace(0, TAU, 40, endpoint=False):
            c, z = math.cos(a), math.sin(a); e = .62; x = math.copysign(abs(c) ** e, c); v = math.copysign(abs(z) ** e, z); low = max(0.0, -v)
            out.append((s * (.0350 + .0192 * k * x * (1 - .17 * low) + .0022 * low), .0152 * k * v + .0010 * x * (v > 0)))
        return out
    for s in (1, -1):
        o, i = rim(s, 1.0), rim(s, .80); n = len(o); V, F = [], []
        for ring, d in ((i, -.0012), (i, .0018), ([((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(o, i)], .0028), (o, .0016), (o, -.0016), (i, -.0012)): V += [bend(u, v, d) for u, v in ring]
        for k in range(5): F += [[k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j] for j in range(n)]
        m.add((np.array(V), F), '#1d1b22', VINYL, angle=62)
        V, F, rings = [], [], 6
        for k in range(rings + 1): t = k / rings; V += [bend(s * .0350 + (u - s * .0350) * t * .83 / .80, v * t * .83 / .80, .0016 * (1 - t * t) + .0002) for u, v in i]
        for k in range(rings): F += [[k * n + j, k * n + (j + 1) % n, (k + 1) * n + (j + 1) % n, (k + 1) * n + j] for j in range(n)]
        m.add((np.array(V), F), lambda c: lin('#10131c') * .8 + lin('#5b3f7a') * float(ss(.012, -.006, c[1] - y0)) * .55, VINYL, angle=100)
        a0 = .0535 / Q; arm = [((Q + .0002 - .0052 * float(ss(0, .5, t))) * math.cos(a0 + t * 1.25), y0 + .0100 - .004 * t - .012 * max(0, t - .72) / .28, s * (Q + .0002 - .0052 * float(ss(0, .5, t))) * math.sin(a0 + t * 1.25)) for t in np.linspace(0, 1, 12)]
        if folded: h = bend(s * .0535, .0100, -.002); arm = [h + np.array([-.010 * math.sin(t * math.pi * .5) - (.004 if s > 0 else 0) * t, -.004 * t, -s * .088 * t]) for t in np.linspace(0, 1, 12)]
        m.add(tube(arm, [.0027] * 3 + [.0021] * 9, 8, True, (.62, 1.15)), '#1d1b22', VINYL, angle=90)
        m.add(ball(.0016, 8, 5), GILT, BRASS, bend(s * .0520, .0100, .0026), angle=100)
    m.add(tube([bend(u, .0062 + .0022 * math.cos(u / .0185 * math.pi / 2), .0004) for u in np.linspace(-.0185, .0185, 11)], .0026, 8, True, (.8, 1)), '#1d1b22', VINYL, angle=90)
    return m, dict(ground=False, reach=.008, strength=.4)

def bowtie():
    m = Model(); at = np.array([.0400, -.0365, 0.0])
    def wing(s):
        def fn(u, v):   # u out along the wing, v up it: gathered at the knot, full at its end, pleated
            w = .0042 + .0118 * ss(0, .85, u); z = (v - .5) * 2; pl = .0014 * math.cos(z * 7.0) * (1 - u) ** .8; end = .0022 * abs(z) ** 2
            return (.0062 * math.sin(math.pi * min(1, u * 1.02)) * (1 - z * z * .55) + pl - .0065 * u ** 2, z * w, s * (.0035 + (.0235 + end) * u))
        return fn
    for s in (1, -1):
        for k, x in ((1, 0.0), (-1, -.0040)):
            f = wing(s); m.add(slab(lambda u, v: (f(u, v)[0] * k + x, f(u, v)[1], f(u, v)[2]), 10, 10, .0016), '#d9283f' if k > 0 else '#a81d33', CLOTH, angle=70)
    for y, zz in ((-.0045, .014), (.0045, .014), (0, .0205), (.0068, .0215), (-.0068, .0215), (0, .0085)):
        for s in (1, -1): m.add(ball(.0019, 9, 5, .45), WHITE, PLASTIC, (.0066 - .0065 * (zz / .027) ** 2 - .0004 * abs(y) / .0045, y, s * zz), rot(0, 0, -math.pi / 2), angle=100)
    m.add(rbox(.0098, .0108, .0082, .0034, 3), '#c22239', CLOTH, (.0018, 0, 0), angle=80)
    return Model().join(m, at, rot(0, 0, .30), 1.12), dict(ground=False, reach=.012, strength=.7)

def flower():
    """A hibiscus tucked over one eye, two leaves under it."""
    m = Model(); d = unit((.30, .74, .60)); f = frame(d, (1, 0, 0))
    def petal(u, v):
        x = (u - .5) * 2; w = .0030 + .0104 * math.sin(math.pi * min(1, .02 + v * .80)) ** 1.1; r = .0030 + .0262 * v - .0045 * x * x * v ** 3 + .0007 * math.cos(x * 13) * v ** 3
        return (x * w, - .0004 + .0105 * math.sin(v * 1.9) - .0095 * v ** 3 + .0016 * math.cos(x * 11) * v ** 2 - .0030 * (1 - x * x) * v, r)
    for i in range(5):
        a = TAU * i / 5 + .2; m.add(slab(petal, 10, 9, .0007), lambda c: lin('#f0467e') * (1 - float(ss(.012, .001, math.hypot(c[0], c[2])))) + lin('#a3123f') * float(ss(.012, .001, math.hypot(c[0], c[2]))) + lin('#ffd0dc') * .30 * float(ss(.018, .028, c[2])), CLOTH, (0, .0005 * i, 0), rot(0, a, 0), angle=80)
    path = smooth([(0, .002, 0), (.0015, .012, .001), (.0052, .022, .002)], 4); m.add(tube(path, .0014, 7), '#ffe08a', PLASTIC, angle=90); g = rng(8)
    for i in range(14): t = .45 + .55 * i / 13; p = path[min(len(path) - 1, int(t * (len(path) - 1)))]; a = i * 2.4; m.add(ball(.0011, 7, 5), '#ffc21f', PLASTIC, p + np.array([math.cos(a) * .0028, .0004, math.sin(a) * .0028]), angle=100)
    for a in (2.55, 3.65):
        def leaf(u, v): x = (u - .5) * 2; return (x * .0085 * math.sin(math.pi * (.04 + .92 * v)) ** .8, .0016 + .0020 * abs(x) + .0010 * math.sin(v * 2.4) - .0128 * v * v, .008 + .029 * v)
        m.add(slab(leaf, 6, 9, .0008), lambda c: mix(lin('#2f8f4a'), lin('#67bf5a'), float(ss(0, .008, abs(c[0])))), PLASTIC, (0, -.0006, 0), rot(0, a, 0), angle=70)
    return Model().join(m, d * (R - .0010), f, 1.06), dict(ground=False, reach=.016, strength=.7)

def pirate():
    """A cocked hat: its brim turned up before and behind and drawn to a point at each side, braided with gold; a duck and two bones on it."""
    m = Model(); r, y = .0345, on(.0345) - .003; n = 64
    def brim(u, v, o=0.0):
        a = TAU * u; c, s = math.cos(a), math.sin(a); up = abs(c) ** 1.15; side = 1 - up; swell = 1 - .30 * (max(0, abs(s) - .55) / .45) ** 2
        out = v * (.0030 + .0265 * side ** 1.6) + .0035 * math.sin(math.pi * v) * up; h = (.0400 * up + .0065 * side) * v ** (1 + .25 * side) * (1 if c > 0 else .86)
        q = r + out + o; return (q * c * (1 - .06 * up * v), y + h, -q * s * swell - 0 * v)
    V, F = grid(lambda u, v: brim(u, v), n, 8, True); C = np.array([brim(i / n, j / 8, -.0026) for i in range(n) for j in range(9)]); k = len(V); w = 9
    rim = [[i * w + 8, (i + 1) % n * w + 8, (i + 1) % n * w + 8 + k, i * w + 8 + k] for i in range(n)]
    m.add((np.vstack([V, C]), F + [[i + k for i in reversed(f)] for f in F] + rim), INK, CLOTH, angle=75)
    m.add(tube([np.array(brim(i / 96, .985, -.0013)) for i in range(97)], .0021, 7, False), GILT, BRASS, angle=90)
    m.add(lathe([(r - .002, y - .001), (r * .97, y + .010), (r * .80, y + .0245), (r * .45, y + .0315), (0, y + .0330)], 40), INK, CLOTH, angle=80)
    face = rot(0, math.pi / 2, 0); c = np.array(brim(0, .50)) + [.0012, 0, 0]; lean = rot(0, 0, math.atan2(brim(0, .8)[0] - brim(0, .2)[0], -(brim(0, .8)[1] - brim(0, .2)[1])) + math.pi)
    B = Model()
    for s in (1, -1):
        b = Model(); b.add(tube([(-.0125, 0, 0), (.0125, 0, 0)], .0016, 7), WHITE, PLASTIC, angle=90)
        for e in (1, -1):
            for q in (1, -1): b.add(ball(.0023, 8, 6), WHITE, PLASTIC, (e * .0128, q * .0016, 0), angle=100)
        B.join(b, (0, -.0055, 0), rot(0, 0, s * .52))
    duck(B, (0, .0030, .0012), None, .0225, .30, WHITE, '#f2a13a', PLASTIC, '#24212b')
    m.join(B, c, face, 1.0)
    return tilt(m, .10, .05), KEEP

PIV = .0705   # where the blades turn, over the cap (hats.js reads it off the cap's stem: PIVOT)
def propeller():
    m = Model(); cols = ['#ee4a55', '#ffcf3f', '#2f9fd6', '#fff4df']; r = R + .0022; n = 48
    V, F = grid(lambda u, v: (r * math.cos(TAU * u) * math.cos(.42 + v * (math.pi / 2 - .42)), r * math.sin(.42 + v * (math.pi / 2 - .42)), -r * math.sin(TAU * u) * math.cos(.42 + v * (math.pi / 2 - .42))), n, 10, True)
    m.add((V, F), [cols[(i // 10) // 6 % 4] for i in range(len(F))], CLOTH, angle=80)
    for i in range(8): a = TAU * i / 8; m.add(tube([((r + .0002) * math.cos(a) * math.cos(t), (r + .0002) * math.sin(t), -(r + .0002) * math.sin(a) * math.cos(t)) for t in np.linspace(.45, 1.5, 10)], .0008, 5), '#fff4df', CLOTH, angle=90)
    m.add(tube([(r * math.cos(.42) * math.cos(a), r * math.sin(.42), r * math.cos(.42) * math.sin(a)) for a in np.linspace(0, TAU, 49)], .0021, 7, False), '#2f9fd6', CLOTH, angle=90)
    q = r * math.cos(.42)
    def peak(u, v): a = (u - .5) * 1.75; e = .0215 * math.cos(a / .875 * math.pi / 2) ** .6 * v; return ((q + e) * math.cos(a), r * math.sin(.42) + .0005 - .0075 * (v * math.cos(a)) ** 1.6 + .0020 * v, (q + e) * math.sin(a))
    m.add(slab(peak, 16, 5, .0020), '#ee4a55', CLOTH, angle=60)
    m = tilt(m, .20)
    m.add(cyl(.0062, .0040, 18, .0014), '#ffcf3f', PLASTIC, (0, r - .0018, 0), angle=60); m.add(cyl(.0017, PIV - r, 10, .0004), '#e9e4da', METAL, (0, r, 0), angle=60)
    return m, KEEP
def blades():
    m = Model()
    for s, c in ((1, '#ffcf3f'), (-1, '#35b39c')):
        def fn(u, v): w = .0082 * (math.sin(math.pi * min(1, .16 + .80 * u)) ** .6); z = (v - .5) * 2; tw = .62 * (1 - .5 * u); return (s * (.0030 + .0440 * u), z * w * math.sin(tw) * s + .0012 * math.sin(u * 3), z * w * math.cos(tw))
        m.add(slab(fn, 14, 5, .0015), c, PLASTIC, angle=60)
    return m.add(ball(.0050, 16, 10, .85), '#ee4a55', VINYL, angle=100), dict(ground=False, reach=.01, strength=.5)

MODELS = dict(hat_party=party, hat_tophat=tophat, hat_crown=crown, hat_shades=shades, hat_bowtie=bowtie, hat_flower=flower, hat_pirate=pirate, hat_propeller=propeller, hat_blades=blades)
