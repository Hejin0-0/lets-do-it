"""The pool house's inside, after the owner's sheets (pool house 1 to 3): the room, the tanning capsule, the valve panel, the
pump's bench and the blender's table, each with its moving parts as models of their own. Where things stand is
src/pool/house-plan.js's; a station's parts are made about its own foot and a turning part about what it turns on."""
import hats
from kit import *
import json, subprocess, os
import toys
_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import*as H from'./src/pool/house-plan.js';const t=[...Array(41)].map((_,i)=>H.dialTurn(i/4)),g=[...Array(41)].map((_,i)=>H.gaugeTurn(i/40));console.log(JSON.stringify({...H,t,g}))"], cwd=_root, capture_output=True, text=True, check=True).stdout)
H, T, V_, U, B = Q['HOUSE'], Q['TAN'], Q['VALVES'], Q['PUMP_BENCH'], Q['BLEND']
FL, X, ZB, TOP = H['floor'], H['x'], H['back'], H['top']
WALL, TRIM, SHELL, MINT, RED, PIPE, STEEL, BLACK, BEAM = '#f8e4c4', '#fdf1dc', '#f0e2ca', '#63b3aa', '#d8463a', '#c9913f', '#b9bec0', '#33373a', '#8f5c36'
UV, FIZZ = 21, 22   # the lamps' tubes and what bubbles or whirls: they shine and move as the house's state says (renderer.js)
FRONT = rot(math.pi / 2)   # what stands along y laid along z, facing out

def dial_marks(m, at, R, r, turns, lo, hi, n=10, five=5, face='#fdf6e6', good='#58b06a', bad='#dd4b3c'):
    """A round face looking along R's z, its scale and the part of it that is right (lo to hi, shares) and past right."""
    R = np.asarray(R); at = np.asarray(at, float); m.add(cyl(r, .004, 40, .001), face, PLASTIC, at, R @ FRONT); N = len(turns) - 1
    an = lambda k: float(np.interp(k * N, range(N + 1), turns)); p = lambda k, q, z=.0044: at + R @ np.array([-math.sin(an(k)) * q, math.cos(an(k)) * q, z])
    for a, b, c in ((lo, hi, good), (hi + .02, 1.0, bad)): m.add(bar([p(k, r * .86) for k in np.linspace(a, b, 12)], r * .15, .0012, .0003, up=R[:, 2]), c, PLASTIC)
    for i in range(n + 1): k = i / n; big = i % five == 0; m.add(bar([p(k, r * (.60 if big else .68), .0046), p(k, r * .78, .0046)], r * (.075 if big else .045), .0008, .0002, up=R[:, 2]), '#3a3a3c', PLASTIC)

def needle(l):   # a gauge's hand, up along y, turning about z
    return Model().add(prism([(-.0022, -l * .22), (.0022, -l * .22), (.0014, l * .8), (0, l), (-.0014, l * .8)], .0014, .0003, 1), '#d23a2e', PLASTIC).add(cyl(.0050, .0034, 18, .001), '#3a3a3c', PLASTIC, (0, 0, -.0008), FRONT), dict(ground=False, strength=0)

# ----- the room -----
def plank(m, a, b, w, h, color=HONEY, seed=0): return beam(m, a, b, w, h, lin(color) * (.92 + .16 * rng(seed).random()), r=min(w, h) * .22)
def draped(m, x, z, y, w, l, color, band, folds=3, seed=1):
    """A towel hung over a rail along x at (y, z): longer before it than behind."""
    n = 26; L = l * 1.55
    def fn(u, v):
        s = v * L - l; k = .010; a = min(max(s / k, -math.pi / 2), math.pi / 2); f = .0045 * math.sin(u * folds * math.pi * 2 + seed) * min(1, abs(s) / .05)
        yy = y + k * math.cos(a) if abs(s) < k * math.pi / 2 else y - (abs(s) - k * math.pi / 2); return (x + (u - .5) * w * (1 - .03 * min(1, abs(s) / l)), yy, z - math.copysign(k * math.sin(abs(a)), s) + f * (1 if s < 0 else .4))
    V, F = slab(fn, 16, n, .006); c = []
    for f in F: q = (y - V[f].mean(0)[1]) / l; c.append(band if any(abs(q - b) < .035 for b in (.70, .82)) else color)
    return m.add((V, F), c, CLOTH, angle=75)
def duck_outline(s, at):   # the rug's: a duck from the side, facing left
    p = [(-.50, .19), (-.41, .23), (-.40, .33), (-.30, .43), (-.16, .44), (-.05, .36), (-.03, .24), (-.05, .14), (.08, .09), (.24, .09), (.36, .15), (.47, .24), (.50, .12), (.47, -.08), (.38, -.24), (.20, -.33), (-.05, -.35), (-.24, -.30), (-.35, -.18), (-.36, -.04), (-.30, .06), (-.36, .11), (-.45, .12)]
    q = smooth(p + [p[0]], 4)[:-1]; return [(x * s + at[0], y * s + at[1]) for x, y in q[:, :2]] if q.shape[1] > 2 else [(x * s + at[0], y * s + at[1]) for x, y in q]
def tool(m, kind, at, R=None):
    """One hanging tool, its head up at (0, 0) and its handle down along -y."""
    d = Model()
    if kind == 'wrench':
        d.add(prism([(-.006, -.085), (.006, -.085), (.0055, -.020), (.013, -.010), (.013, .006), (.005, .008), (.005, -.003), (-.005, -.003), (-.005, .008), (-.013, .006), (-.013, -.010), (-.0055, -.020)], .006, .0014, 1), STEEL, METAL).add(torus(.0085, .0035, 16, 6), STEEL, METAL, (0, -.090, 0), FRONT, angle=90)
    elif kind == 'driver':
        d.add(tube([(0, .010, 0), (0, -.045, 0)], .0025, 6), STEEL, METAL, angle=100).add(lathe(fillet([(0, -.100), (.0075, -.098), (.0085, -.075), (.0065, -.055), (.0055, -.045), (0, -.044)], .003, 2), 10), RED, PLASTIC, angle=60)
    elif kind == 'pliers':
        for s in (1, -1): d.add(tube(smooth([(s * .003, .012, 0), (-s * .001, -.012, 0), (s * .008, -.040, 0), (s * .009, -.088, 0)], 4), [.0035] * 5 + [.0042] * 8, 7), [STEEL] * 0 or (lambda c: STEEL if c[1] > -.022 else MINT), PLASTIC, angle=90)
    elif kind == 'brush':
        d.add(rbox(.026, .022, .009, .002), '#e9d9b6', CLOTH, (0, .0, 0)).add(rbox(.028, .010, .011, .002), STEEL, METAL, (0, -.016, 0)).add(tube([(0, -.02, 0), (0, -.050, 0), (0, -.088, 0)], [.006, .0045, .0062], 9), HONEY, WOOD, angle=90)
    return m.join(d, at, R)

def room():
    m = Model(); q = rng(3); y0 = FL - .012
    # the floor: glazed tiles in coral, mint and peach, set in pale grout
    m.add(rbox(2 * X + .02, .010, 1.16, .002), '#efe2ca', PLASTER, (0, y0 - .002, .02)); s = .120; tones = ['#ef9f84', '#a9d3c4', '#f6cfa8', '#8fc7bd', '#f4b79c']
    for i in range(12):
        for j in range(10):
            x, z = -X + s * (i + .5), ZB + .012 + s * (j + .5)
            if z + s / 2 > .665: continue
            c = lin(tones[(i * 2 + j * 3 + (i * j) % 2) % 5]) * q.uniform(.93, 1.05); m.add(rbox(s - .005, .012, s - .005, .0028, 2), c, PLASTIC, (x, FL - .006, z))
    # the walls' plaster, thick: the left one with its round window, the back's gable up to the rafters
    y = H['window']['y']; r = H['window']['r']; roof = lambda x: TOP + .602 * (.93 - abs(x)) - .012
    m.add(plate([(-.565, FL), (.565, FL), (.565, roof(X)), (-.565, roof(X))], [ring(r - .012, 72, 0, y)], .112, .010, .16), WALL, PLASTER, (-X - .056, 0, 0), rot(0, math.pi / 2), angle=40)
    m.add(plate([(-.565, FL), (.565, FL), (.565, roof(X)), (-.565, roof(X))], (), .112, .010, .16), WALL, PLASTER, (X + .056, 0, 0), rot(0, math.pi / 2), angle=40)
    m.add(plate([(-X - .10, FL), (X + .10, FL), (X + .10, roof(X + .10)), (0, roof(0)), (-X - .10, roof(X + .10))], (), .02, .003, .16), WALL, PLASTER, (0, 0, ZB - .010), angle=40)
    for x in (-X, X): m.add(rbox(.014, .058, 1.10, .005, 2, (0, 0, 8)), TRIM, PLASTER, (x - math.copysign(.006, x), FL + .029, .012))
    m.add(rbox(2 * X, .058, .014, .005, 2, (10, 0, 0)), TRIM, PLASTER, (0, FL + .029, ZB + .006))
    # the window's stone and its teal frame, its glass
    W = rot(0, 0, math.pi / 2); m.add(torus(r + .006, .024, 80, 10, (1.2, .55)), TRIM, PLASTER, (-X + .002, y, 0), W, angle=80).add(torus(r - .022, .013, 80, 10), '#3f9f98', PLASTIC, (-X - .030, y, 0), W, angle=80)
    for a in (0, math.pi / 2): m.add(rbox(.018, 2 * r - .05, .017, .005, 2), '#3f9f98', PLASTIC, (-X - .030, y, 0), rot(a))
    m.add(cyl(r - .024, .004, 40, .001, 1), '#dfeaf0', ACRYLIC, (-X - .032, y, 0), W)
    # the timbers under the tiles
    for z in (-.50, -.25, 0, .25, .50):
        for k in (1, -1): beam(m, (k * .80, roof(.80) - .020, z), (k * .012, roof(0) - .022, z), .034, .046, lin(BEAM) * q.uniform(.92, 1.1), r=.007, cuts=5, kind=WOODX)
    beam(m, (0, roof(0) - .060, -.55), (0, roof(0) - .060, .60), .040, .055, BEAM, cuts=6)
    for z in (-.40, .12, .56):
        beam(m, (-X - .02, 1.205, z), (X + .02, 1.205, z), .046, .058, lin(BEAM) * q.uniform(.95, 1.1), r=.009, cuts=8); beam(m, (0, 1.225, z), (0, roof(0) - .07, z), .038, .038, BEAM, cuts=4)
        for k in (1, -1): beam(m, (k * .05, 1.24, z), (k * .34, roof(.34) - .045, z), .030, .032, BEAM, cuts=3, kind=WOODX)
    for k in (1, -1): beam(m, (k * (X - .010), 1.168, -.55), (k * (X - .010), 1.168, .56), .036, .040, BEAM, cuts=6)
    # the string of bulbs along the back and down both sides
    runs = [((-X + .03, 1.10, .50), (-X + .03, 1.10, -.50)), ((-X + .04, 1.10, -.51), (0, 1.10, -.51)), ((0, 1.10, -.51), (X - .04, 1.10, -.51)), ((X - .03, 1.10, -.50), (X - .03, 1.10, .50))]
    for a, b in runs:
        a, b = np.array(a), np.array(b); n = 7; p = lambda t: a + (b - a) * t - [0, .075 * 4 * t * (1 - t), 0]; m.add(tube([p(t) for t in np.linspace(0, 1, 22)], .0028, 5), '#7a5a3c', PLASTIC, angle=100); m.add(ball(.007, 8, 5), GOLD, BRASS, a, angle=100)
        for i in range(n): c = p((i + .5) / n); m.add(cyl(.0065, .012, 8, .002), '#5b4634', PLASTIC, c - [0, .012, 0]).add(lathe(smooth([(0, -.030), (.0085, -.027), (.0125, -.018), (.0110, -.008), (.0060, 0), (0, .001)], 2), 16), '#ffe2a6', LAMP, c - [0, .011, 0], angle=100)
    # the towels' rail over the capsule, the cloths' hooks over the blender
    zr = ZB + .045; m.add(tube([(-.42, .92, zr), (.10, .92, zr)], .0075, 10), PIPE, BRASS, angle=100)
    for x in (-.40, .08): m.add(tube([(x, .92, zr), (x, .92, ZB)], .006, 8), PIPE, BRASS, angle=100).add(cyl(.016, .006, 16, .002), PIPE, BRASS, (x, .92, ZB), FRONT)
    draped(m, -.275, zr, .92, .135, .215, '#fbf5e8', '#7fc4b8', 3, 1); draped(m, -.075, zr, .92, .135, .185, '#f0907c', '#fde6d2', 3, 2.2)
    m.add(rbox(.34, .040, .014, .005, 2, (6, 0, 0)), HONEY, WOODX, (.47, .905, ZB + .007))
    for i, c in enumerate(('#8ccfc2', '#f0907c', '#f7d48a')):
        x = .355 + i * .115; m.add(tube(smooth([(x, .905, ZB + .012), (x, .900, ZB + .034), (x, .914, ZB + .040)], 4), .0036, 7), PIPE, BRASS, angle=100)
        if i < 2:   # a cloth hung by its middle
            def fn(u, v, x=x, i=i): a = (u - .5) * 2; return (x + a * (.008 + .040 * v ** .8), .900 - .135 * v * (1 - .12 * abs(a)) - .004 * abs(a), ZB + .034 + .009 * math.cos(a * 7 + i) * v ** .7)
            m.add(slab(fn, 14, 9, .005), c, CLOTH, angle=75)
    # stickers on the wall: a smiling sun and the duck
    sx, sy, z = .205, .70, ZB + .003; o = [(( .046 if i % 2 else .034) * math.cos(TAU * i / 24) + sx, (.046 if i % 2 else .034) * math.sin(TAU * i / 24) + sy) for i in range(24)]
    m.add(prism([(sx + (x - sx) * 1.14, sy + (y_ - sy) * 1.14) for x, y_ in o], .002, .0005, 1), '#fffaf0', PLASTIC, (0, 0, z)).add(prism(o, .002, .0005, 1), '#f59a2f', PLASTIC, (0, 0, z + .0014)).add(cyl(.028, .0022, 28, .0006), '#ffcf4a', PLASTIC, (sx, sy, z + .0014), FRONT)
    for k in (1, -1): m.add(ball(.0032, 8, 5), '#5a3a20', PLASTIC, (sx + k * .010, sy + .006, z + .0034), scale=1)
    m.add(tube([(sx + math.cos(a) * .012, sy - .002 + math.sin(a) * .012, z + .0040) for a in np.linspace(math.pi * 1.15, math.pi * 1.85, 8)], .0014, 5), '#5a3a20', PLASTIC, angle=100)
    m.add(cyl(.043, .002, 30, .0006), '#fffaf0', PLASTIC, (sx + .090, sy - .072, z - .001), FRONT); duck(m, (sx + .092, sy - .073, z + .001), None, .066, .10)
    # over the bench: the shelf the finished bottles stand on, and the tools
    S = H['shelf']; ln = .72; m.add(rbox(.118, .020, ln, .005, 2, (0, 0, 6)), HONEY, WOODZ, (X - .058, S['y'] - .010, 0))
    for z in (-.27, .27): m.add(prism([(0, 0), (.092, 0), (.080, -.022), (.030, -.040), (.014, -.080), (0, -.086)], .018, .004, 2), HONEY2, WOOD, (X, S['y'] - .020, z), rot(0, math.pi))
    m.add(rbox(.014, .036, .50, .005, 2, (0, 0, 6)), HONEY, WOODZ, (X - .007, .925, 0)); W = rot(0, -math.pi / 2)
    for z, k in ((-.19, 'wrench'), (-.10, 'brush'), (.0, 'pliers'), (.095, 'driver'), (.19, 'wrench')): m.add(tube([(X - .012, .925, z), (X - .034, .922, z), (X - .036, .930, z)], .003, 6), PIPE, BRASS, angle=100); tool(m, k, (X - .030, .912, z), W)
    # the rug
    g = H['rug']; R = rot(-math.pi / 2); m.add(prism(duck_outline(.47, (g[0], -g[2])), .008, .003, 2), '#c98a4a', CLOTH, (0, FL + .003, 0), R); m.add(prism(duck_outline(.425, (g[0], -g[2])), .008, .003, 2), '#f3c76e', CLOTH, (0, FL + .0055, 0), R)
    wing = [(g[0] + .02 + .085 * math.cos(a) * (1.25 if math.cos(a) > 0 else 1), -g[2] - .055 + .045 * math.sin(a) + .012 * math.cos(a)) for a in np.linspace(0, TAU, 26)[:-1]]; m.add(prism(wing, .008, .003, 2), '#e9b152', CLOTH, (0, FL + .0085, 0), R)
    m.add(cyl(.011, .003, 14, .001), '#6b4426', CLOTH, (g[0] - .125, FL + .009, g[2] - .115)).add(prism([(g[0] - .235 + .036 * math.cos(a), -g[2] + .075 + .014 * math.sin(a)) for a in np.linspace(0, TAU, 16)[:-1]], .007, .002, 1), '#e98a3a', CLOTH, (0, FL + .008, 0), R)
    return m, dict(ground=False, reach=.30, strength=.62)

# ----- 01, the tanning capsule -----
def arc(a, k=1.0): a = math.radians(a); return np.array([T['cy'] + T['ry'] * k * math.sin(a), T['rz'] * k * math.cos(a)])
def shell(m, a0, a1, t=.013, color=SHELL, dy=0, dz=0, n=22, L=None):
    L = L or T['L']; fn = lambda u, v: (L * (1 - 2 * u), *(arc(a0 + (a1 - a0) * v, 1 - t / 2 / T['rz']) - [dy, dz])); return m.add(slab(fn, 10, n, t), color, PLASTIC, angle=50)
def uv_tube(m, a, k, dy=0, dz=0, L=.166):
    y, z = arc(a, k) - [dy, dz]; m.add(tube([(-L, y, z), (0, y, z), (L, y, z)], .0068, 9), '#ffd694', UV, angle=100)
    for s in (1, -1): m.add(cyl(.0085, .012, 12, .002), STEEL, METAL, (s * (L + .004), y, z), rot(0, 0, math.pi / 2 * s))
def capsule():
    m = Model(); L = T['L']; shell(m, T['to'], 360 + T['from'], n=34)
    for s in (1, -1):   # its round ends, rolled in teal, a duck on each
        o = [(T['rz'] * 1.035 * math.cos(a), T['cy'] + T['ry'] * 1.035 * math.sin(a)) for a in np.linspace(0, TAU, 49)[:-1]]; m.add(prism(o, .030, .010, 3), SHELL, PLASTIC, (s * (L + .013), 0, 0), rot(0, math.pi / 2), angle=50)
        m.add(tube([(s * (L + .002), T['cy'] + T['ry'] * 1.05 * math.sin(a), T['rz'] * 1.05 * math.cos(a)) for a in np.linspace(2.0, TAU + 2.1, 58)], .0075, 8, cap=False), MINT, PLASTIC, angle=100)
        medal(m, (s * (L + .029), T['cy'], 0), rot(0, s * math.pi / 2), .044, MINT, '#fdf4e2', PLASTIC, PLASTIC); m.add(cyl(.040, .005, 26, .0015), '#ffdca4', UV, (s * (L - .001), T['cy'] + .038, -.02), rot(0, 0, s * math.pi / 2)).add(torus(.041, .005, 26, 7), STEEL, METAL, (s * (L - .003), T['cy'] + .038, -.02), rot(0, 0, math.pi / 2), angle=90)
        m.add(prism([(-.110, 0), (-.050, 0), (-.040, .022), (.040, .022), (.050, 0), (.110, 0), (.096, .058), (-.096, .058)], .044, .006, 2), lin(SHELL) * .97, PLASTIC, (s * .130, 0, 0), rot(0, math.pi / 2), angle=40)
        for z in (-.080, .080): m.add(rbox(.050, .008, .062, .003), BLACK, PLASTIC, (s * .130, .004, z))
    y, z = arc(T['from'] - 3, 1.0); m.add(bar([(-L, y, z - .004), (0, y, z - .004), (L, y, z - .004)], .020, .013, .005), MINT, PLASTIC, angle=50)
    y, z = arc(T['to'] + 4, 1.0); m.add(tube([(-L, y, z), (L, y, z)], .0085, 10), STEEL, METAL, angle=100)
    for a in (160, 178, 196): uv_tube(m, a, .86)
    # the bed: a glass-smooth tray, a towel spread over it and one folded for a pillow
    by = T['bed']; m.add(rbox(.352, .016, .232, .006, 2, (6, 0, 4)), '#fbeed6', PLASTIC, (0, by - .024, -.004))
    m.add(rbox(.250, .010, .176, .0045, 2, (10, 0, 6)), lambda c: '#8ccfc2' if abs(abs(c[0]) - .100) < .012 else '#fffaf0', CLOTH, (.012, by - .011, .002)).add(rbox(.075, .020, .130, .009, 3, (2, 0, 4)), '#f6a48e', CLOTH, (-.140, by - .003, -.004)).add(rbox(.076, .014, .131, .006, 2, (2, 0, 4)), '#fff3e2', CLOTH, (-.140, by + .012, -.004))
    # the console before it: the timer's dial, two buttons
    D = T['dial']; R = rot(D['tilt']); c = np.array(D['at']); m.add(rbox(.170, .086, .040, .014, 3), SHELL, PLASTIC, c + R @ np.array([-.030, 0, -.024]), R); m.add(rbox(.158, .074, .006, .003, 2), lin(MINT) * .96, PLASTIC, c + R @ np.array([-.030, 0, -.0045]), R)
    m.add(torus(D['r'] * 1.06, .0042, 40, 8), STEEL, METAL, c + R @ np.array([0, 0, -.001]), R @ FRONT, angle=90); dial_marks(m, c + R @ np.array([0, 0, -.003]), R, D['r'], Q['t'], Q['TANNED'][0] / 10, Q['TANNED'][1] / 10)
    for x, k in ((-.066, '#f0907c'), (-.092, '#ffd35c')): m.add(cyl(.0095, .009, 18, .003), k, PLASTIC, c + R @ np.array([x, .012, -.002]), R @ FRONT)
    for i in range(3): m.add(rbox(.040, .0035, .003, .001), lin(MINT) * .55, PLASTIC, c + R @ np.array([-.079, -.012 - i * .008, -.0015]), R)
    # the little bench beside it: what the duck may wear lies on it, in a row, far enough apart for a thumb
    sx, sz = T['stool']; top = T['stoolTop']; m.add(rbox(.272, .019, .108, .007), HONEY, WOODX, (sx, top - .0095, sz)).add(rbox(.216, .020, .012, .003), HONEY2, WOODX, (sx, top - .028, sz + .034)).add(rbox(.216, .020, .012, .003), HONEY2, WOODX, (sx, top - .028, sz - .034))
    for x in (1, -1):
        for z in (1, -1): m.add(tube([(sx + x * .104, top - .016, sz + z * .034), (sx + x * .118, .002, sz + z * .043)], [.0100, .0076], 10), HONEY, WOOD, angle=90)
        m.add(tube([(sx + x * .1125, .066, sz - .038), (sx + x * .1125, .066, sz + .038)], .0050, 8), HONEY2, WOODZ, angle=90)
    m.add(tube([(sx - .112, .066, sz), (sx + .112, .066, sz)], .0050, 8), HONEY2, WOODX, angle=90)
    return m, dict(ground=.0, reach=.10, strength=.7)
def capsule_lid():   # about its hinge, shut
    m = Model(); hy, hz = T['hinge']; L = T['L'] - .003; shell(m, T['from'] + 1, T['to'] - 2, dy=hy, dz=hz, n=24, L=L); pt = lambda a, k=1.0: arc(a, k) - [hy, hz]
    for s in (1, -1): m.add(tube([(s * (L - .002), *pt(a, 1.012)) for a in np.linspace(T['from'] + 2, T['to'] - 3, 26)], .0078, 8), MINT, PLASTIC, angle=100)
    y, z = pt(T['from'] + 4, 1.0); m.add(bar([(-L, y, z), (0, y, z), (L, y, z)], .020, .015, .005), MINT, PLASTIC, angle=50); y, z = pt(T['to'] - 4, 1.0); m.add(bar([(-L, y, z), (0, y, z), (L, y, z)], .018, .014, .005), MINT, PLASTIC, angle=50)
    for a in np.linspace(26, 124, 7): uv_tube(m, a, .855, hy, hz, .160)
    m.add(slab(lambda u, v: (.170 * (1 - 2 * u), *pt(20 + 108 * v, .905)), 4, 16, .003), '#fff1d4', METAL, angle=60)   # the reflector behind them
    y, z = pt(34, 1.0); d = np.array([0, *(pt(34, 1.2) - pt(34, 1.0))]); d = unit(d); a = np.array([0, y, z])   # the leather handle
    m.add(bar([a + [x, 0, 0] + d * h for x, h in ((-.062, .001), (-.060, .016), (-.048, .024), (0, .027), (.048, .024), (.060, .016), (.062, .001))], .016, .010, .004, up=d), '#a9693f', CLOTH, angle=70)
    for s in (1, -1): bolt(m, a + [s * .062, 0, 0] + d * .010, None, .0062)
    return m, dict(ground=False, reach=.05, strength=.6)
def knob(r, h, color, line='#fffaf0'):
    """A fluted knob facing +z, its line up along y."""
    m = Model(); m.add(lathe(fillet([(0, 0), (r, 0), (r * .95, h * .72), (r * .72, h), (0, h)], [0, .0012, .0024, .0015, 0], 2), 36, wobble=lambda a, y: 1 - .035 * (math.cos(a * 12) > .2) * (y < h * .8)), color, PLASTIC, R=FRONT, angle=40); return m.add(rbox(r * .16, r * .74, .0016, .0005), line, PLASTIC, (0, r * .42, h + .0002)), dict(ground=False, strength=.3, reach=.01)
def rod(): return Model().add(tube([(0, 0, 0), (.55, 0, 0)], .0036, 8), STEEL, METAL, angle=100).add(tube([(.45, 0, 0), (1, 0, 0)], .0024, 8), '#dfe3e4', METAL, angle=100), dict(ground=False, strength=0)
def shades():   # the pair the ducks wear, folded, on the bench
    return Model().join(hats.shades(True)[0], (-.049, -.0108, 0)), dict(ground=False, strength=.3, reach=.008)
def patch_sun():   # a sticker flat on the ground, up along -z
    m = Model(); star = lambda r0, r1, n: [((r1 if i % 2 else r0) * math.cos(TAU * i / n / 2), (r1 if i % 2 else r0) * math.sin(TAU * i / n / 2)) for i in range(2 * n)]; R = rot(-math.pi / 2)
    m.add(prism(star(.0165, .0225, 10), .0014, .0004, 1), '#fffaf0', PLASTIC, (0, .0010, 0), R).add(prism(star(.0140, .0195, 10), .0014, .0004, 1), '#f59a2f', PLASTIC, (0, .0018, 0), R); return m.add(cyl(.0125, .0014, 22, .0004), '#ffcf4a', PLASTIC, (0, .0016, 0)), dict(ground=False, strength=0)
def patch_star():
    m = Model(); star = lambda r: [((r if i % 2 == 0 else r * .50) * math.cos(TAU * i / 10 + math.pi / 2), (r if i % 2 == 0 else r * .50) * math.sin(TAU * i / 10 + math.pi / 2)) for i in range(10)]; R = rot(-math.pi / 2)
    return m.add(prism(star(.0245), .0014, .0004, 1), '#fffaf0', PLASTIC, (0, .0010, 0), R).add(prism(star(.0195), .0014, .0004, 1), '#4fb3a4', PLASTIC, (0, .0018, 0), R), dict(ground=False, strength=0)

# ----- 02, the valves -----
def wheel(color, r=.047):   # a hand wheel facing +z about its hub
    m = Model(); m.add(torus(r, .0068, 44, 10), color, PLASTIC, R=FRONT, angle=100); m.add(cyl(.0135, .016, 20, .003), color, PLASTIC, (0, 0, -.010), FRONT)
    for i in range(5): a = TAU * i / 5 + math.pi / 2; m.add(tube(smooth([(math.cos(a) * .008, math.sin(a) * .008, -.002), (math.cos(a) * r * .5, math.sin(a) * r * .5, -.005), (math.cos(a) * r, math.sin(a) * r, 0)], 4), [.0052, .005, .0046, .0043, .0041, .0041, .0043, .0046, .005], 8), color, PLASTIC, angle=100)
    for i in range(10): a = TAU * (i + .5) / 10; m.add(ball(.0076, 8, 6), color, PLASTIC, (math.cos(a) * r, math.sin(a) * r, 0), angle=100)   # its rim is knuckled, to grip
    return m.add(cyl(.0082, .006, 6, .0012), PIPE, BRASS, (0, 0, .005), FRONT), dict(ground=False, reach=.02, strength=.4)
def pipe(m, pts, r=.0185, bend=.05): return m.add(tube(fillet(pts, bend, 7), r, 16), PIPE, BRASS, angle=60)
def collar(m, at, d=(0, 1, 0), r=.0265, h=.020, bolts=6):
    R = frame(d); at = np.asarray(at, float); m.add(cyl(r, h, 26, .004, 2), lin(PIPE) * .96, BRASS, at - R[:, 1] * h / 2, R)
    for i in range(bolts): a = TAU * i / bolts; m.add(cyl(.0032, h + .005, 6, .001, 1), lin(PIPE) * .82, BRASS, at - R[:, 1] * (h + .005) / 2 + R @ np.array([math.cos(a) * r * .84, 0, math.sin(a) * r * .84]), R)
def gauge(m, at, R=None, r=.044, lo=.62, hi=.82):
    R = np.eye(3) if R is None else np.asarray(R); at = np.asarray(at, float); m.add(cyl(r, .026, 40, .005, 3), STEEL, METAL, at + R @ np.array([0, 0, -.030]), R @ FRONT).add(torus(r * .97, .0052, 44, 8), '#d9dddd', METAL, at + R @ np.array([0, 0, -.003]), R @ FRONT, angle=90)
    dial_marks(m, at + R @ np.array([0, 0, -.0065]), R, r * .90, Q['g'], lo, hi); return m
def valves():
    m = Model(); z = .085; g = V_['glass']; gx, (g0, g1) = g['x'], g['y']; rx, ry, _ = V_['red']; mx, my, _ = V_['mint']; lx, ly, _ = V_['lever']; low, high = .075, .388
    pipe(m, [(rx, .004, z), (rx, high, z), (gx, high, z), (gx, g1 + .008, z)]); pipe(m, [(gx, g0 - .008, z), (gx, .004, z)]); pipe(m, [(rx, low, z), (gx, low, z)], .0160); pipe(m, [(mx, low, z), (mx, high, z)], .0175); pipe(m, [(lx, low, z), (lx, .262, z)], .0110)
    for x in (rx, gx): collar(m, (x, .008, z), r=.038, h=.016); collar(m, (x, low, z), r=.025, h=.044, bolts=0)
    for p, d in (((rx, low + .036, z), 1), ((rx, .318, z), 1), ((mx, low + .034, z), 1), ((mx, high - .034, z), 1), ((rx + .062, high, z), 0), ((mx + .060, high, z), 0), ((gx - .062, high, z), 0), ((gx - .05, low, z), 0), ((mx + .045, low, z), 0), ((mx - .05, low, z), 0)): collar(m, p, (0, 1, 0) if d else (1, 0, 0), r=.0245, h=.014, bolts=0)
    for x in (mx, ): collar(m, (x, high, z), (1, 0, 0), r=.0245, h=.046, bolts=0); collar(m, (x, low, z), (1, 0, 0), r=.022, h=.040, bolts=0)
    for (x, y) in ((rx, ry), (mx, my)):   # a globe valve: its body swells, a bonnet comes forward with the wheel's stem
        m.add(ball(.0315, 22, 14), PIPE, BRASS, (x, y, z), angle=100); collar(m, (x, y + .034, z), r=.0255, h=.012, bolts=0); collar(m, (x, y - .034, z), r=.0255, h=.012, bolts=0); collar(m, (x, y, z + .030), (0, 0, 1), r=.0205, h=.012, bolts=6); m.add(cyl(.0085, .034, 14, .002), '#d9dddd', METAL, (x, y, z + .030), FRONT)
    m.add(ball(.0215, 18, 12), PIPE, BRASS, (lx, ly, z), angle=100); m.add(cyl(.0095, .026, 14, .002), PIPE, BRASS, (lx, ly, z + .006), FRONT); collar(m, (lx, .228, z), r=.0155, h=.012, bolts=0)
    gauge(m, V_['gauge'], None, .046, .80, .90); m.add(cyl(.012, .03, 14, .003), PIPE, BRASS, (lx, .240, z))
    for y, s in ((g0, -1), (g1, 1)): m.add(cyl(.0375, .018, 30, .004, 2), PIPE, BRASS, (gx, y - (.018 if s < 0 else 0) + (.004 if s < 0 else -.004), z)); [m.add(cyl(.0036, .024, 6, .001, 1), lin(PIPE) * .82, BRASS, (gx + math.cos(a) * .031, y - .012 + s * .008, z + math.sin(a) * .031)) for a in np.linspace(0, TAU, 7)[:-1]]
    m.add(lathe([(g['r'], g0), (g['r'], (g0 + g1) / 2), (g['r'], g1)], 32), '#dfeaf0', ACRYLIC, (gx, 0, z), angle=100)
    for a in (.8, 2.4, 3.95, 5.5): m.add(tube([(gx + math.cos(a) * .0335, g0, z + math.sin(a) * .0335), (gx + math.cos(a) * .0335, g1, z + math.sin(a) * .0335)], .0026, 6), lin(PIPE) * .9, BRASS, angle=100)
    for x, y in ((rx + .085, high), (gx - .085, high), (rx + .06, low), (gx - .06, low)): m.add(tube([(x, y, z), (x, y, 0)], .0085, 9), PIPE, BRASS, angle=90).add(cyl(.022, .008, 20, .003), PIPE, BRASS, (x, y, 0), FRONT)
    m.join(wheel(RED, .024)[0], (rx - .046, .345, z), rot(0, -math.pi / 2)); m.add(tube([(rx, .345, z), (rx - .044, .345, z)], .006, 8), PIPE, BRASS, angle=90)   # a small bleed valve on its side
    return m, dict(ground=.0, reach=.08, strength=.65)
def lever():   # up at rest, turning about z
    return Model().add(tube([(0, 0, 0), (0, .020, .002), (0, .042, .008)], [.0068, .0052, .0050], 9), '#d9dddd', METAL, angle=90).add(cyl(.0112, .014, 18, .003), PIPE, BRASS, (0, 0, -.006), FRONT).add(lathe(fillet([(0, .036), (.0066, .037), (.0102, .066), (.0088, .084), (0, .090)], [0, .002, .01, .006, 0], 3), 16), RED, PLASTIC, (0, 0, .0085), rot(.05), angle=70), dict(ground=False, strength=.3, reach=.02)
def fizz():   # the water in the glass, one unit tall and wide: it is stretched to its level
    return Model().add(lathe([(0, 0), (1, 0), (1, .25), (1, .5), (1, .75), (1, 1), (.6, 1), (0, 1)], 28), '#7fd4e6', FIZZ, angle=60), dict(ground=False, strength=0)

# ----- 03, the pump's bench -----
def bench_frame(m, w, d, top, low, leg=.040, planks=4, seed=1):
    q = rng(seed); t = .024
    for i in range(planks): z = -d / 2 + d * (i + .5) / planks; m.add(rbox(w, t, d / planks - .0025, .0045, 2, (10, 0, 0)), lin(HONEY) * q.uniform(.93, 1.08), WOODX, (0, top - t / 2, z))
    for sx in (1, -1):
        for sz in (1, -1): beam(m, (sx * (w / 2 - leg * .75), 0, sz * (d / 2 - leg * .75)), (sx * (w / 2 - leg * .75), top - t, sz * (d / 2 - leg * .75)), leg, leg, lin(HONEY) * q.uniform(.94, 1.04), r=.007, cuts=3)
        beam(m, (sx * (w / 2 - leg * .75), top - t - .022, -d / 2 + leg), (sx * (w / 2 - leg * .75), top - t - .022, d / 2 - leg), .024, .036, HONEY2, cuts=3)
    for sz in (1, -1): beam(m, (-w / 2 + leg, top - t - .022, sz * (d / 2 - leg * .75)), (w / 2 - leg, top - t - .022, sz * (d / 2 - leg * .75)), .024, .036, HONEY2, cuts=6)
    for i in range(3): z = -d / 2 + leg * .6 + (d - leg * 1.2) * (i + .5) / 3; m.add(rbox(w - leg * 1.1, .015, (d - leg * 1.2) / 3 - .0025, .004, 1, (8, 0, 0)), lin(HONEY) * q.uniform(.86, .98), WOODX, (0, low, z))
def bench():
    m = Model(); top = U['top']; bench_frame(m, .55, .30, top, .062, seed=2); q = rng(8); gx, gy, gz = U['gauge']; Rg = rot(U['gaugeTilt'])
    # the gauge between its yellow cheeks, a T handle over it
    for s in (1, -1): m.add(prism([(-.034, 0), (.034, 0), (.034, .018), (.018, .060), (0, .072), (-.018, .060), (-.034, .018)], .012, .003, 2), '#e8b23e', PLASTIC, (gx + s * .058, top, gz - .012), rot(0, math.pi / 2)); bolt(m, (gx + s * .066, top + .050, gz - .012), rot(0, 0, -s * math.pi / 2), .008, STEEL, METAL)
    m.add(rbox(.140, .010, .075, .003, 2), '#e8b23e', PLASTIC, (gx, top + .005, gz - .012)); gauge(m, U['gauge'], Rg, .046, *Q['PUMPED']); a = np.array([gx, gy + .040, gz - .032]); m.add(tube([a, a + [0, .040, -.008]], .0075, 10), STEEL, METAL, angle=90).add(tube([a + [-.045, .042, -.008], a + [0, .044, -.008], a + [.045, .042, -.008]], [.0095, .0085, .0095], 10), '#a9693f', WOODX, angle=90)
    # the hoses: up from the pedal, and over to the nozzle behind the duck
    px, py, pz = U['pedal']; n = np.array(U['nozzle']); m.add(tube(smooth([(px + .02, .020, pz - .005), (px + .075, .016, pz + .03), (px + .145, .012, pz - .04), (px + .125, .060, .172), (px + .100, .170, .176), (px + .075, top + .010, .166), (px + .035, top + .028, .10), (gx + .02, top + .030, gz + .012)], 7), .0085, 10), BLACK, PLASTIC, angle=90)
    m.add(tube(smooth([(gx + .010, gy - .048, gz - .030), (gx + .050, top + .013, gz - .058), (gx + .110, top + .010, gz - .098), (n[0] - .03, top + .024, n[2] - .098), n + [0, .012, -.062], n + [0, .003, -.034]], 7), .0075, 10), BLACK, PLASTIC, angle=90); m.add(tube([n + [0, .003, -.036], n + [0, .001, -.014]], .0100, 12), PIPE, BRASS, angle=60).add(tube([n + [0, .001, -.016], n + [0, 0, 0]], [.0072, .0042], 10), '#d9dddd', METAL, angle=60)
    # the tools' caddy, the patches' tin and what lies about
    c = np.array([.195, top, -.092]); w, d, h = .125, .062, .052; m.add(rbox(w, .008, d, .002), HONEY2, WOODX, c + [0, .004, 0])
    for s in (1, -1): m.add(rbox(w, h, .008, .0025), HONEY, WOODX, c + [0, h / 2, s * (d / 2 - .004)]).add(rbox(.008, h, d - .012, .0025), HONEY, WOODZ, c + [s * (w / 2 - .004), h / 2, 0])
    for x, k, r in ((-.040, 'wrench', .10), (-.012, 'driver', -.08), (.014, 'brush', .05), (.040, 'wrench', -.14)): tool(m, k, c + [x, .014 if k == 'driver' else h + .046, q.uniform(-.010, .010)], rot(0, 0, math.pi + r) if k == 'driver' else rot(0, q.uniform(-.5, .5), r))
    c = np.array([.205, top, .070]); R = rot(0, -.25); m.add(rbox(.090, .020, .062, .006, 2), '#f0bd48', PLASTIC, c + [0, .010, 0], R).add(rbox(.080, .004, .052, .001), '#fff3da', PLASTIC, c + [0, .0195, 0], R); m.add(rbox(.090, .058, .010, .005, 2), '#f0bd48', PLASTIC, c + R @ np.array([0, .046, -.038]), R @ rot(-.28)); duck(m, c + R @ np.array([0, .046, -.0325]), R @ rot(-.28), .040, .22, '#fff3da', '#fff3da', PLASTIC, '#c98a2a', 2.4)
    for i, k in enumerate(('#63b3aa', '#f0907c', '#ffd35c')): m.add(cyl(.0095, .003, 16, .001), k, PLASTIC, c + R @ np.array([-.024 + i * .024, .0212, .004 * (i % 2)]), R)
    for x, z, a in ((-.045, .105, .4), (.000, .118, 1.5), (.110, .095, 2.2)): m.add(rbox(.026, .0028, .014, .001), ('#f6c945', '#f0907c', '#63b3aa')[int(a) % 3], PLASTIC, (x, top + .0016, z), rot(0, a))
    # below: a teal tray of tools and a box of spare rings
    c = np.array([.100, .070, .0]); w, d, h = .200, .150, .052
    m.add(rbox(w, .006, d, .002), MINT, PLASTIC, c + [0, .003, 0])
    for s in (1, -1): m.add(rbox(w, h, .007, .003), MINT, PLASTIC, c + [0, h / 2, s * (d / 2 - .0035)]).add(rbox(.007, h, d - .012, .003), MINT, PLASTIC, c + [s * (w / 2 - .0035), h / 2, 0])
    m.add(tube([c + p for p in fillet([(w / 2, h, d / 2), (w / 2, h, -d / 2), (-w / 2, h, -d / 2), (-w / 2, h, d / 2)], .006, 3, True)] + [c + [w / 2, h, d / 2 - .006]], .0042, 7, cap=False), lin(MINT) * .9, PLASTIC, angle=90)
    for x, z, a, k in ((-.05, .02, 1.2, 'wrench'), (.02, -.02, 1.9, 'driver'), (.06, .03, 1.4, 'pliers'), (-.01, .045, 1.75, 'wrench')): tool(m, k, c + [x + .04, h * .72 + .004 * x, z], rot(math.pi / 2 - .12, a))
    c = np.array([-.135, .070, -.035]); m.add(rbox(.130, .075, .120, .004, 1), '#cf9a5e', PLASTER, c + [0, .0375, 0]).add(rbox(.132, .012, .122, .003, 1), lin('#cf9a5e') * .86, PLASTER, c + [0, .070, 0]); medal(m, c + [0, .036, .060], None, .022, '#8a5a30', '#cf9a5e', PLASTER, PLASTER, '#8a5a30')
    # the pedal's plate on the floor
    m.add(rbox(.100, .012, .150, .005, 2), MINT, PLASTIC, (px, .007, pz + .050)); [m.add(rbox(.012, .030, .034, .004, 2), MINT, PLASTIC, (px + s * .040, .020, pz)) for s in (1, -1)]; m.add(tube([(px - .046, py, pz), (px + .046, py, pz)], .0055, 9), STEEL, METAL, angle=90)
    return m, dict(ground=.0, reach=.10, strength=.7)
def pedal():   # about its hinge: the plate reaches out along +z, ribbed; the bellows under it is hs_puff
    m = Model(); m.add(rbox(.076, .012, .128, .005, 2, (2, 0, 6)), BLACK, PLASTIC, (0, .008, .066)); [m.add(rbox(.064, .005, .006, .0018), '#4b5054', PLASTIC, (0, .0150, .022 + i * .0145)) for i in range(7)]
    m.add(rbox(.078, .015, .014, .004, 2), STEEL, METAL, (0, .008, .130)); return m.add(cyl(.0085, .080, 14, .002), BLACK, PLASTIC, (-.040, .004, 0), rot(0, 0, -math.pi / 2)), dict(ground=False, reach=.02, strength=.5)
def puff():   # the bellows, one unit tall
    p = [(0, 0)]
    for i in range(5): p += [(.024, i / 5 + .02), (.029, (i + .5) / 5), (.024, (i + 1) / 5 - .02)]
    return Model().add(lathe(p + [(0, 1)], 20), '#4b5054', PLASTIC, angle=70), dict(ground=False, strength=0)

# ----- 04, the blender's table -----
def gems(m, at, n, r, h, seed):
    q = rng(seed); cols = ('#8fd6cf', '#a7c8ee', '#c9b6ea', '#f3b6c4', '#d8efdc', '#7fbfe0')
    for i in range(n): a = i * 2.4; k = r * math.sqrt((i % 7 + .5) / 7) * .78; s = q.uniform(.0062, .0088); m.add(ball(s, 9, 6, .72), cols[i % 6], PAINT, np.asarray(at) + [math.cos(a) * k, s * .6 + h * (i // 7) / max(1, math.ceil(n / 7)), math.sin(a) * k], rot(q.uniform(-.5, .5), 0, q.uniform(-.5, .5)), angle=100)
def jar(m, at, r=.029, h=.066, glass=True):
    at = np.asarray(at, float); m.add(lathe(smooth([(0, .001), (r * .86, .001), (r, .007), (r, h * .5), (r, h * .74), (r * .80, h * .86), (r * .78, h * .96)], 3), 26), '#dfeaf0', ACRYLIC, at, angle=100); m.add(torus(r * .80, .0024, 26, 6), '#cfe0e4', PLASTIC, at + [0, h * .92, 0], angle=100)
    return m.add(cyl(r * .74, .020, 20, .004, 2, r * .82), '#c98f56', WOOD, at + [0, h * .90, 0])
def little(m, make, at, R, s): m.join(make()[0], at, R, s)
def table():
    m = Model(); top = B['top']; bench_frame(m, .40, .225, top, .058, .034, 3, seed=5); q = rng(21); jx, jz = B['jug']
    # the blender's foot, its collar and the jug's glass, with a handle
    m.add(lathe(fillet([(0, 0), (.050, 0), (.052, .008), (.047, .042), (.037, .058), (0, .058)], [0, .004, .004, .012, .006, 0], 3), 36), '#fbeccb', PLASTIC, (jx, top, jz), angle=60).add(torus(.0505, .0045, 36, 8), MINT, PLASTIC, (jx, top + .009, jz), angle=90).add(lathe(fillet([(.030, .056), (.040, .056), (.038, .072), (.030, .074)], [0, .003, .003, 0], 2), 32), MINT, PLASTIC, (jx, top, jz), angle=60)
    kx, ky, kz = B['knob']; m.add(cyl(.0165, .010, 26, .002), MINT, PLASTIC, (kx, ky, kz - .012), FRONT)
    f, h, (r0, r1) = B['floor'], B['height'], B['r']; m.add(lathe([(r0 + .003, f - .002), (mix(r0, r1, .33) + .003, f + h * .33), (mix(r0, r1, .66) + .003, f + h * .66), (r1 + .003, f + h), (r1 + .0045, f + h + .003)], 34), '#dfeaf0', ACRYLIC, (jx, 0, jz), angle=100)
    m.add(tube(smooth([(jx - .036, f + h * .92, jz), (jx - .066, f + h * .90, jz), (jx - .070, f + h * .50, jz), (jx - .058, f + h * .16, jz), (jx - .034, f + h * .13, jz)], 5), .0058, 9), MINT, PLASTIC, angle=90); m.add(torus(r1 + .003, .0026, 34, 6), '#cfe0e4', PLASTIC, (jx, f + h + .002, jz), angle=100)
    for i in range(4): a = TAU * i / 4; m.add(prism([(0, -.003), (.017, -.001), (.021, .004), (0, .003)], .0014, .0003, 1), STEEL, METAL, (jx, f + .008, jz), rot(.3, a))   # the blades
    m.add(cyl(.0052, .012, 14, .002), STEEL, METAL, (jx, f - .001, jz))
    # the little shelf over the table's back, with its jars
    y = B['shelf']; m.add(rbox(.232, .012, .066, .003, 2, (6, 0, 0)), HONEY, WOODX, (.068, y - .006, -.066))
    for x in (-.040, .176): m.add(rbox(.012, y - top - .008, .050, .003), HONEY2, WOOD, (x, (y + top) / 2 - .006, -.080))
    J = B['jars']; [jar(m, J[k]) for k in ('shell', 'star', 'gem')]
    # shells heaped from the jar's floor up, each turned on its own middle; starfish thrown in one on another
    for i in range(13): k = (0, 6, 11)[(i > 5) + (i > 10)]; a = i * 2.4; q_ = (.0135, .0105, .003)[(i > 5) + (i > 10)]; R = rot(.12 + .16 * (i % 3), a * 1.7, .14 * (i % 2)); little(m, toys.shell, np.array(J['shell']) + [math.cos(a) * q_, .003 + .0062 * ((i > 5) + (i > 10)) + .0012 * (i % 3), math.sin(a) * q_] - R @ np.array([0, 0, .0065]), R, .30)
    for i, (dx, dy, dz, a, tx, tz, k) in enumerate(((-.004, .003, .003, .2, .04, .0, .36), (.007, .010, .004, 1.0, .10, -.42, .33), (-.007, .013, -.003, 2.3, -.05, .50, .33), (.001, .022, .005, .6, .42, .10, .34), (.003, .031, -.004, 1.7, .22, -.30, .32))): little(m, toys.starfish, np.array(J['star']) + [dx, dy, dz], rot(tx, a, tz), k)
    gems(m, np.array(J['gem']) + [0, .003, 0], 28, .024, .036, 4)
    # a bowl of fruit, small stoppered bottles behind, a starfish
    fx, fy, fz = J['fruit']; m.add(lathe(fillet([(0, .002), (.022, .001), (.026, .006), (.046, .026), (.049, .030), (.044, .029), (.020, .008), (0, .007)], .002, 2), 34), '#7fc4b8', PAINT, (fx, fy, fz), angle=60)
    for (x, y_, z, r, c) in ((-.018, .026, .010, .0165, '#f59a2f'), (.017, .025, .012, .0155, '#f7b53c'), (.000, .027, -.017, .0165, '#e8574a'), (.002, .043, .004, .0145, '#f59a2f')): m.add(ball(r, 16, 10, .94), c, PLASTIC, (fx + x, fy + y_, fz + z), angle=100).add(ball(.0022, 6, 4), '#5a7a34', PLASTIC, (fx + x, fy + y_ + r * .92, fz + z))
    for i, (x, c) in enumerate(((-.022, '#ef9a88'), (.018, '#8ccfc2'), (.054, '#f4c86a'), (.150, '#9fc6ea'))):
        p = np.array([x, top, -.070]); m.add(lathe(smooth([(0, .001), (.012, .001), (.013, .006), (.013, .034), (.006, .044), (.006, .054), (0, .054)], 2), 16), c, PAINT, p, angle=90).add(cyl(.0074, .012, 14, .002), '#c98f56', WOOD, p + [0, .050, 0]).add(rbox(.015, .013, .002, .0006), '#fff6e0', PLASTIC, p + [0, .020, .0125])
    little(m, toys.starfish, (-.058, top + .001, .090), rot(0, .5), .5); little(m, toys.shell, (.170, top + .001, .088), rot(0, -.6), .55)
    # below: a crate of driftwood and two more jars
    c = np.array([-.075, .066, .0]); [m.add(rbox(.150, .020, .007, .0022), lin(HONEY) * q.uniform(.85, 1), WOODX, c + [0, .013 + i * .025, s * .062]).add(rbox(.007, .020, .124, .0022), lin(HONEY) * q.uniform(.85, 1), WOODZ, c + [s * .073, .013 + i * .025, 0]) for i in range(3) for s in (1, -1)]; medal(m, c + [0, .038, .0665], None, .021, GOLD, IVORY)
    for i in range(6): a = q.uniform(-.4, .4); p = c + [-.045 + i * .018, .050 + .012 * (i % 2), q.uniform(-.02, .02)]; m.add(tube(smooth([p + [-.02, -.030, -.03], p, p + [.015 * (i % 3 - 1), .024, .035]], 3), np.linspace(.0085, .0055, 7), 7), lin('#b79a78') * q.uniform(.85, 1.1), WOODX, angle=90)
    jar(m, (.060, .066, .010), .030, .080); gems(m, (.060, .069, .010), 21, .025, .026, 9); jar(m, (.130, .066, .015), .028, .066); [little(m, toys.shell, np.array([.130, .078 + .010 * i, .015]) + [.008 * (-1) ** i, 0, .004], rot(1.0, 2.1 * i, .4), .32) for i in range(3)]
    return m, dict(ground=.0, reach=.08, strength=.65)
def jug_lid():   # its rim at the origin
    r = B['r'][1]; return Model().add(lathe(fillet([(0, -.006), (r - .002, -.006), (r - .001, 0), (r + .006, 0), (r + .006, .009), (r * .72, .017), (0, .017)], [0, .001, .001, .002, .004, .006, 0], 2), 36), MINT, PLASTIC, angle=55).add(cyl(.019, .013, 26, .004, 3), '#fbeccb', PLASTIC, (0, .015, 0)), dict(ground=False, reach=.02, strength=.4)
def mixture():   # what is in the jug, one unit tall, as wide as the jug at that height; it whirls (renderer.js)
    r0, r1 = B['r']; return Model().add(lathe([(0, 0), (r0 - .002, 0), (mix(r0, r1, .25) - .001, .25), (mix(r0, r1, .5) - .001, .5), (mix(r0, r1, .75) - .001, .75), (r1 - .001, 1), (r1 * .66, 1), (r1 * .33, 1), (0, 1)], 30), '#ffffff', FIZZ, angle=60), dict(ground=False, strength=0)
def gem(): m = Model(); return m.add(ball(.011, 12, 8, .75), '#7fd0c8', PAINT, (0, .008, 0), angle=100), dict(ground=False, strength=0)
def fruit():   # a round slice of orange
    m = Model(); m.add(cyl(.017, .006, 26, .0012), '#f08a24', PLASTIC); m.add(cyl(.0150, .0064, 24, .0004), '#fde2b0', PLASTIC, (0, -.0002, 0))
    for i in range(8): a = TAU * i / 8; m.add(prism([(.0022 * math.cos(a), .0022 * math.sin(a))] + [(.0136 * math.cos(b), .0136 * math.sin(b)) for b in np.linspace(a - .33, a + .33, 4)], .0070, .0004, 1), '#f7a534', PLASTIC, (0, .003, 0), FRONT)
    return m, dict(ground=False, strength=0)
def scoop():   # the finished bottle: sand, a little sea, coral and weed; its finds are laid in by the page
    from finds import coral
    m = Model(); r, h = .034, .082; m.add(lathe(smooth([(0, .001), (r * .88, .001), (r, .008), (r, h * .30), (r, h * .60), (r * .86, h * .74), (r * .44, h * .85), (r * .40, h * .98)], 4), 32), '#dfeaf0', ACRYLIC, angle=100).add(torus(r * .41, .0026, 24, 6), '#cfe0e4', PLASTIC, (0, h * .97, 0), angle=100).add(cyl(r * .37, .020, 20, .004, 2, r * .43), '#c98f56', WOOD, (0, h * .94, 0))
    m.add(lathe([(0, .003), (r * .84, .003), (r * .93, .008), (r * .93, .017), (r * .6, .021), (0, .023)], 30, wobble=lambda a, y: 1 + (.03 * math.sin(a * 3) if y > .016 else 0)), '#f1d9a6', PLASTER, angle=70)
    coral(m, (-.014, .018, -.010), .026, 3); coral(m, (.016, .018, -.012), .018, 8, '#f3a45c')
    for i, (x, z) in enumerate(((-.002, -.018), (.008, -.016), (-.022, .001))): m.add(tube(smooth([(x, .016, z), (x + .003, .030, z), (x - .003, .042 + .004 * i, z + .002)], 4), np.linspace(.0024, .0008, 9), 6), '#4f9a5c', PLASTIC, angle=90)
    m.add(tube([(math.cos(a) * r * .43, h * .90 + .0012 * math.sin(a * 2), math.sin(a) * r * .43) for a in np.linspace(0, TAU, 20)], .0017, 6), '#e9d9b6', CLOTH, angle=100); return m, dict(ground=.0, reach=.03, strength=.5)

MODELS = dict(hs_room=room, hs_tan=capsule, hs_tan_lid=capsule_lid, hs_tan_dial=lambda: knob(T['dial']['r'] * .56, .011, '#fdf4e2', '#d8463a'), hs_rod=rod, hs_shades=shades, hs_sun=patch_sun, hs_star=patch_star,
    hs_valves=valves, hs_red=lambda: wheel(RED), hs_mint=lambda: wheel('#4fb3a4'), hs_lever=lever, hs_needle=lambda: needle(.031), hs_fizz=fizz,
    hs_bench=bench, hs_pedal=pedal, hs_puff=puff, hs_blend=table, hs_jug_lid=jug_lid, hs_knob=lambda: knob(.0135, .010, '#fdf4e2', '#2f7f78'), hs_mix=mixture, hs_gem=gem, hs_fruit=fruit, hs_bottle=scoop)
