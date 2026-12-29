"""The island's plants, after the sheets: palm (25), fern (61), agave (62), oleander and hibiscus bushes (65), the
bougainvillea (29) and the potted ones (30, 46). Leaves are single sheets (the page lights whichever side it sees)."""
from kit import *

DEEP, MID, LIME, TIP = lin('#2f7f35'), lin('#57a336'), lin('#9ccb3b'), lin('#c3dc52')
BARK, SOIL = '#b17c4b', '#6b4a33'

def leaf(m, base, d, up, L, W, droop=.6, fold=.25, nu=4, nv=2, root=DEEP, tip=MID, kind=LEAF, rib=1.25, edge=1.0, wide=.8, blunt=.75, bend=None, cut=None):
    """One leaf: from base out along d, bending down away from up as it goes; its midrib a crease. cut: how wide it is where, for a round outline."""
    d = unit(d); s = unit(np.cross(d, up)); n = np.cross(s, d); V, S = [], []; p = np.array(base, float); root, tip = lin(root), lin(tip); us, ws = cut or (np.linspace(0, 1, nu + 1), None); nu = len(us) - 1
    for i, u in enumerate(us):
        a = -droop * u ** 1.3; t = d * math.cos(a) + n * math.sin(a); q = -d * math.sin(a) + n * math.cos(a)
        w = W * (math.sin(math.pi * min(1, .10 + .90 * u) ** wide) ** blunt if i < nu else .06) if ws is None else W * ws[i]
        for j in range(nv * 2 + 1):
            v = j / nv - 1; av = abs(v)
            V.append(p + s * v * w + q * (fold * av * w + .10 * w * math.sin(math.pi * av)))
            S.append(mix(root, tip, u ** .8 * .75 + .25 * av) * (rib if j == nv else mix(1, edge, av)))
        if i < nu: p = p + t * L * (us[i + 1] - u)
    k = nv * 2 + 1
    F = [[i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1] for i in range(nu) for j in range(nv * 2)]
    return m.add((np.array(V), F), (1, 1, 1), kind, shade=np.array(S), angle=100, bend=bend)

OVAL = (0, .10, .27, .50, .73, .91, 1), (.10, .44, .85, 1, .82, .42, .04); PETAL = (0, .22, .48, .72, .90, .98, 1), (.12, .36, .76, 1, .88, .56, .24)

def frond(m, base, yaw, L, W, lobes=8, rise=.9, droop=1.9, side=.85, nq=4, nt=3, root=DEEP, tip=MID, twist=0, ribr=.012, start=.10, notch=.40, sweep=.55, ribcol='#c9a33c', puff=.10, bend=None):
    """A palm's or a fern's frond: a rib arching out and down, its lobes swept toward the tip, each a soft pillow with a cut between."""
    root, tip = lin(root), lin(tip); N = lobes * nq; ss_ = np.linspace(0, 1, 41); ph = rise - droop * ss_ ** 1.25
    x = np.concatenate([[0], np.cumsum((np.cos(ph[1:]) + np.cos(ph[:-1])) / 2) / 40]) * L; y = np.concatenate([[0], np.cumsum((np.sin(ph[1:]) + np.sin(ph[:-1])) / 2) / 40]) * L
    at = lambda s: (np.interp(s, ss_, x), np.interp(s, ss_, y), np.interp(s, ss_, ph)); V, S, F = [], [], []; k = nt + 1; R = rot(0, -yaw, 0); base = np.asarray(base, float)
    for sg in (1, -1):
        o = len(V)
        for i in range(N + 1):
            f = i / N; s = start + (1 - start) * f; q = (i % nq) / nq if i < N else 0; px, py, a = at(s)
            T, Q = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0]); B = np.array([0, 0, sg])
            E = W * (math.sin(math.pi * (.13 + .87 * f) ** .72) ** .72 if f < 1 else .05)
            e = 1 - notch + notch * math.sin(math.pi * min(1, .04 + .90 * q ** 1.25)) ** .62   # round-tipped, swept to the tip
            for j in range(k):
                t = j / nt; w = E * e * t; b = side * t * (.75 + .5 * f) + twist * sg
                p = np.array([px, py, 0]) + T * sweep * E * t ** 1.5 * (.4 + .6 * e) + B * w * math.cos(b) - Q * w * math.sin(b) + Q * puff * E * math.sin(math.pi * min(1, q + .12)) * math.sin(math.pi * min(1, t * .85 + .1))
                V.append(p); S.append(mix(root, tip, np.clip(.15 + .55 * t + .35 * f, 0, 1)) * (.80 + .28 * math.sin(math.pi * min(1, q * .9 + .1))) * (1.18 if j == 0 else 1))
        for i in range(N):
            for j in range(nt):
                a = [o + i * k + j, o + (i + 1) * k + j, o + (i + 1) * k + j + 1, o + i * k + j + 1]; F.append(a if sg < 0 else a[::-1])
    m.add((np.array(V), F), (1, 1, 1), LEAF, base, R, shade=np.array(S), angle=100, bend=bend)
    if ribr:
        r = np.linspace(0, .93, 9); P = np.array([[at(s)[0], at(s)[1] + ribr * L * .25, 0] for s in r]); g = np.clip(r / .5, 0, 1)[:, None]
        tb = tube(P, ribr * L * (1.5 - 1.25 * r), 5, cap=False); sh = np.repeat(mix(lin(ribcol), tip * 1.15, g), 5, 0); m.add(tb, (1, 1, 1), LEAF, base, R, shade=sh, angle=100)
    return m

def trunk(m, path, r0, r1, rings=9, seg=14):
    """A palm's trunk (23, 25): thin rings round it, each on its own slant, on a flared foot."""
    P = smooth(path, 12); n = len(P) - 1; pts, rs, sh = [], [], []; hi, lo = lin('#d0a06a') / lin(BARK), lin('#8a5a34') / lin(BARK)
    pos = lambda u: np.array([np.interp(u * n, range(n + 1), P[:, a]) for a in range(3)])
    for i in range(rings):
        a, b = (i / rings) ** .92, ((i + 1) / rings) ** .92
        for f, k, c in ((.02, .965, lo), (.10, .990, .92), (.80, 1.005, 1.0), (.93, 1.030, hi), (.995, .985, hi)):
            u = a + (b - a) * f; q = mix(r0, r1, u ** .75) * (1 + .34 * math.exp(-u * 16)); pts.append(pos(u)); rs.append(q * k); sh.append(np.ones(3) * c)
    V, F = tube(pts, rs, seg, cap=False); V = np.array(V); k = np.arange(len(V)); ring = k // seg // 5; V[:, 1] += .20 * np.repeat(rs, seg) * np.sin(TAU * (k % seg) / seg + 1.9 * np.sin(ring * 2.3)) * np.clip(ring, 0, 1)
    m.add((V, F), BARK, WOOD, shade=np.repeat(np.array(sh), seg, 0), angle=70); return pos(1.0)

def blade(m, base, yaw, L, W, lobes=8, rise=.9, droop=1.9, close=1.15, root=DEEP, tip=MID, rib='#c9b13e', q=None, start=.13, nq=5, nt=6, twist=0, cut=.5):
    """A palm's frond as the sheets have it (23, 25): one broad smooth blade folded like a roof along a raised yellow rib, its lower
    edge cut here and there into round lobes swept to the tip, the edge rolled under so the leaf has a thickness."""
    root, tip = lin(root), lin(tip); u = np.linspace(0, 1.12, 57); ph = rise - droop * u ** 1.3; d = np.diff(u) * L; mid = (ph[1:] + ph[:-1]) / 2
    X = np.concatenate([[0], np.cumsum(np.cos(mid) * d)]); Y = np.concatenate([[0], np.cumsum(np.sin(mid) * d)]); R = rot(0, -yaw, 0); base = np.asarray(base, float)
    wide = lambda f: W * float(np.interp(f, (0, .05, .14, .30, .48, .66, .80, .91, 1), (.14, .44, .80, 1, 1, .85, .56, .25, .02)))
    def at(a, b, lift, sg):   # a along the rib (in lengths), b out from it: the half rolls over like a roof's
        x, y, h = np.interp(a, u, X), np.interp(a, u, Y), np.interp(a, u, ph); c0, c1 = .10 + twist * sg, close * (.62 + .5 * a); k = b / W; g = np.linspace(0, k, 5); th = c0 + (c1 - c0) * g ** .8
        z, drop = np.trapezoid(np.cos(th), g) * W, np.trapezoid(np.sin(th), g) * W; t = np.interp(k, g, th); T, Q, B = np.array([math.cos(h), math.sin(h), 0]), np.array([-math.sin(h), math.cos(h), 0]), np.array([0, 0, sg])
        return np.array([x, y, 0]) + B * z - Q * drop + (Q * math.cos(t) + B * math.sin(t)) * lift
    rows = np.concatenate([np.linspace(0, 1, nt + 1) ** .85, [1.0, .97]]); under = [0] * (nt + 1) + [-.055, -.075]; nr = len(rows); V, S, F = [], [], []; c = np.linspace(0, 1, lobes + 1) ** .92
    for sg in (1, -1):
        deep = [1] + [cut + (.42 if q.random() < (.55 if sg > 0 else .35) else 0) + q.uniform(-.06, .10) for _ in range(lobes - 2)] + [1, 1]; edge = [None] * nr
        for i in range(lobes):
            ids = np.zeros((nq + 1, nr), int)
            for k in range(nq + 1):
                v = k / nq
                for j in range(nr):
                    t = rows[j]
                    if k == 0 and i and j <= nt and t <= min(1, deep[i]): ids[k, j] = edge[j]; continue
                    open_ = lambda e: float(ss(e, 1, t)) * .30 if e < .9 else 0; lo, hi = open_(deep[i]) * .8, open_(deep[i + 1]); w = mix(lo, 1 - hi, v); f = mix(c[i], c[i + 1], w); fw = mix(1.05, .40, f)   # fw: how far its veins lean to the tip
                    a0, a1 = deep[i] < .9, deep[i + 1] < .9; r = 1 - (.20 * (1 - v) ** 2.2 if a0 else 0) - (.13 * v ** 3.0 if a1 else 0); E = wide(f) * r * t
                    a = start + (1 - start) * f + E / L * (.95 - .15 * fw) * t ** .35 * (1 - .55 * f); a = min(a, 1.03 + .05 * (1 - t)); b = E
                    crease = math.sin(math.pi * np.clip(w, 0, 1)) ** .6; lift = W * (.050 * crease * math.sin(math.pi * min(1, .10 + t * .86)) + under[j]); p = at(a, b, lift, sg)
                    ids[k, j] = len(V); V.append(p); g = np.clip(.10 + .50 * t + .42 * f, 0, 1); S.append(mix(root, tip, g) * (.90 + .13 * crease) * (.80 if under[j] else 1) * (1.10 if t > .93 and not under[j] else 1))
            for k in range(nq):
                for j in range(nr - 1): f4 = [ids[k, j], ids[k + 1, j], ids[k + 1, j + 1], ids[k, j + 1]]; F.append(f4 if sg < 0 else f4[::-1])
            edge = ids[nq].copy()
    m.add((np.array(V), F), (1, 1, 1), LEAF, base, R, shade=np.array(S), angle=75)
    r = np.linspace(0, .97, 13); P = np.array([[np.interp(k, u, X), np.interp(k, u, Y) + .004 * L, 0] for k in r]); w = W * (.070 * (1 - r) ** .9 + .016); g = np.clip(r / .75, 0, 1)[:, None]
    m.add(tube(P, w, 6, cap=False, flat=(1.25, .8)), (1, 1, 1), LEAF, base, R, shade=np.repeat(mix(lin(rib), mix(tip, lin('#d8e070'), .45), g), 6, 0), angle=100); return m

SUN, LEAFL, LEAFM, LEAFD = lin('#e6d52a'), lin('#a5cc35'), lin('#56a336'), lin('#1f7440')

def palm(seed, H, lean, r0, r1, L, n=11, rings=11, nuts=3, wrap=True):
    """One beach palm (23, 25): eleven broad fronds, two or three of them gone sun-yellow, deep green ones under them; a crown of
    copper sheaths; a trunk of slanted rings on a plain flared foot with the duck carved in it, a rope wound twice above."""
    q = rng(seed); m = Model(); path = smooth([(0, 0, 0), (lean * .10, H * .30, 0), (lean * .42, H * .66, 0), (lean, H, 0)], 14); n_ = len(path) - 1
    pos = lambda k: np.array([np.interp(k * n_, range(n_ + 1), path[:, a]) for a in range(3)]); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; dirn = lambda k: unit([np.interp(k * n_, range(n_ + 1), T[:, a]) for a in range(3)])
    turned = lambda d: np.stack([unit(np.cross(d, [0, 0, 1])), d, np.cross(unit(np.cross(d, [0, 0, 1])), d)], 1)   # (it leans along x only: its own frame never flips)
    fat = lambda k: mix(r0, r1, k ** .62) * (1 + .13 * math.exp(-k * 22)); seg = 22; hi, lo, mid = lin('#e0a05c'), lin('#7e4a28'), lin('#bd7a44'); foot = .135
    ys = np.concatenate([[0], foot + (1 - foot) * np.linspace(0, 1, rings + 1) ** .94]); V, S, F = [], [], []; row = 0
    turn = tilt = 0.0
    for i in range(rings + 1):   # each ring a cuff over the one above it: a rolled lip, a soft swell, tucked in under the next
        a, b = ys[i], ys[i + 1]; nx = (q.uniform(.10, .24), (turn if i else q.uniform(0, 6)) + q.uniform(-1.1, 1.1)) if i < rings else (0, 0); tone = q.uniform(.90, 1.08)
        for f, k, c in ((0, .940, lo), (.05, .990, mix(lo, mid, .5)), (.16, 1.012, mid), (.50, 1.004, mix(mid, hi, .30)), (.80, 1.008, mix(mid, hi, .55)), (.92, 1.026, hi), (.985, 1.018, mix(hi, mid, .4)), (1.0, .955, lo)):
            if i == 0 and f == 0: k, c = 1.03, mix(lo, mid, .7)
            u = a + (b - a) * f; p, d = pos(u), dirn(u); fr = turned(d); r = fat(u) * k
            for j in range(seg):
                an = TAU * j / seg; o = fr[:, 0] * math.cos(an) + fr[:, 2] * math.sin(an); ti = mix(0 if i == 0 else tilt * math.cos(an - turn), nx[0] * math.cos(an - nx[1]), f) if i else nx[0] * math.cos(an - nx[1]) * f
                V.append(p + o * r + d * ti * r); S.append(c * tone * (1 + .05 * math.sin(3 * an + i * 2.1)))
        tilt, turn = nx
    V = np.array(V); R_ = len(V) // seg
    for i in range(R_ - 1):
        for j in range(seg): F.append([i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg])
    m.add((V, F), (1, 1, 1), WOOD, shade=np.array(S), angle=62)
    if wrap:   # the rope: two strands laid round each other, twice round and a little askew
        for w, k in enumerate((foot + .040, foot + .072)):
            p, d = pos(k), dirn(k); fr = turned(d); rr = fat(k) * 1.03; tk = r0 * .060; ph = q.uniform(0, 6)
            for st in (0, 1):
                N = 72; pts = [p + (fr[:, 0] * math.cos(a) + fr[:, 2] * math.sin(a)) * (rr + tk * .55 + tk * .50 * math.cos(a * 13 + st * math.pi)) + d * (tk * .62 * math.sin(a * 13 + st * math.pi) + rr * .07 * math.sin(a + ph)) for a in np.linspace(0, TAU, N + 1)]
                m.add(tube(pts, tk * .62, 5, cap=False), '#ecd9ae', CLOTH, angle=100)
    top = pos(1.0); up = dirn(1.0); c = top + up * r1 * .7; m.add(ball(r1 * 1.12, 14, 8, 1.0), '#9c5a2c', WOOD, top + up * r1 * .25, frame(up), angle=100)
    X = frame(up)
    for tier, (k, ln, wd, out, high) in enumerate(((8, 2.1, .95, .55, .15), (7, 1.75, .85, 1.25, .75))):   # the sheaths the old fronds left: a cup of copper scales turned out and down
        for i in range(k):
            a = TAU * (i + .5 * tier + .15 * q.random()) / k; o = X[:, 0] * math.cos(a) + X[:, 2] * math.sin(a); g = q.random()
            leaf(m, top + o * r1 * .80 + up * r1 * high, unit(o * out - up * .8), unit(o + up * .4), r1 * ln * q.uniform(.92, 1.08), r1 * wd, -.55, .34, 0, 2, mix(lin('#a35a2c'), lin('#bd7038'), g), mix(lin('#d98842'), lin('#eba35a'), g), WOOD, 1.12, .90, cut=HEART)
    for i in range(nuts): a = .5 + TAU * (i + .2 * q.random()) / max(nuts, 1); o = X[:, 0] * math.cos(a) + X[:, 2] * math.sin(a); m.add(ball(r1 * .80, 14, 9, 1.14), mix(lin('#8f9a34'), lin('#c2b23c'), q.random()), PLASTIC, top + o * r1 * 1.55 - up * r1 * .55, angle=100)
    yellow = set(int(v) for v in q.permutation(n - 3)[:2] + 2)
    for i in range(n):
        t = (i + .5) / n; tier = i * 3 // n; k_ = n // 3 + (tier < n % 3); a = TAU * (i - sum(n // 3 + (v < n % 3) for v in range(tier))) / k_ + tier * 1.1 + q.uniform(-.13, .13); hue = np.clip(1.05 - t * 1.15 + q.uniform(-.10, .10), 0, 1); y = i in yellow and t < .8
        r_, t_ = (mix(LEAFM, LEAFL, .45), SUN * [.96, .98, 1]) if y else (mix(LEAFD, LEAFM, hue * .75), mix(mix(LEAFM, LEAFL, .12), LEAFL, hue)); k = .90 + .16 * t ** .6
        blade(m, c + up * r1 * .55 * (1 - t), a, L * k * q.uniform(.95, 1.05), L * q.uniform(.235, .265), 7 + i % 2, (1.22, .86, .34)[tier] + q.uniform(-.08, .08), (1.75, 1.95, 1.70)[tier] + q.uniform(-.10, .10), 1.05 + .30 * t, r_, t_, q=q, twist=q.uniform(-.10, .10))
    duck(m, (0, H * foot * .56, fat(foot * .5) * 1.0), rot(-.06), r0 * .92, .32, '#dc9c58', '#dc9c58', WOOD, '#6d3f22'); return m

def bush(seed, W, H, D, stems=5, ros=13, L=.125, w=.026, flowers=0, bloom=TINT, cluster=1, bare=.20, cols=(DEEP, MID, LIME), buds=0, m=None, y0=0.0, stemc='#a2734a', pr=.045, core=True, leaves=(6, 5, 2), skirt=11):
    """A shrub (65): rosettes of oval leaves over a dome, each dark and drooping below and lime and upright within, a dark
    skirt under them, on a few stout stems that part near the ground; its flowers in clusters with their buds."""
    q = rng(seed); m = m or Model(); ga = math.pi * (3 - math.sqrt(5)); deep, mid, lime = (lin(c) for c in cols); mid0 = (0, y0 + H * .35, 0); cy = y0 + H * (bare + (1 - bare) * .42); ry = H * (1 - bare) * .46
    for i in range(stems):
        a = TAU * (i + .3 * q.random()) / stems; e = np.array([math.cos(a) * W * .30, H * .50, math.sin(a) * D * .30])
        m.add(tube(smooth([(math.cos(a) * W * .03, y0 - .01, math.sin(a) * D * .03), (e[0] * .52, y0 + e[1] * .42, e[2] * .52), e + [0, y0, 0]], 3), np.linspace(.095, .045, 7) * W * .5, 6, cap=False), stemc, WOOD, angle=80)
    if core: m.add(ball(1, 12, 7), deep * .42, LEAF, (0, cy, 0), np.diag([W * .33, ry * .86, D * .33]), angle=100)   # the dark within
    def one(c, dd, ax, l, ww, drp, c0, c1, bend=.22): leaf(m, c, dd, ax, l, ww, drp, .20, 0, 1, c0, c1, rib=1.10, edge=1.06, bend=(mid0, bend), cut=OVAL)
    for i in range(skirt):   # hanging all round, under the rosettes
        a = TAU * (i + .5 * q.random()) / skirt; o = np.array([math.cos(a), 0, math.sin(a)]); one([o[0] * W * .27, cy - ry * .18, o[2] * D * .27], o + [0, -.35 - .3 * (i % 2), 0], unit(o * .4 + [0, 1, 0]), L * q.uniform(.95, 1.15), w * 1.12, .75, deep * .72, mix(deep, mid, .40), .35)
    fl = [int(v) for v in np.linspace(1, ros * .72, flowers).round()] if flowers else []
    for i in range(ros):
        f = (i + .35) / ros; ph = math.acos(1 - f * 1.22); a = i * ga + .25 * q.random(); o = np.array([math.sin(ph) * math.cos(a), math.cos(ph), math.sin(ph) * math.sin(a)])
        c = np.array([o[0] * W * .30, cy + o[1] * ry * .92, o[2] * D * .30]); ax = unit(o + [0, .35, 0]); X = frame(ax); lit = float(ss(-.15, .9, o[1])); k = q.uniform(.92, 1.10)
        for t, n in enumerate(leaves):   # below, within, the shoot
            n = n if lit > .15 else max(2, n - 1)
            for j in range(n):
                b = TAU * (j + .25 * q.random() + .5 * (t == 1)) / n; el = (.10, .62, 1.12)[t] + q.uniform(-.10, .10); dd = (X[:, 0] * math.cos(b) + X[:, 2] * math.sin(b)) * math.cos(el) + ax * math.sin(el)
                g = np.clip((.05, .74, 1.1)[t] * (.35 + .65 * lit) + q.uniform(-.10, .10), 0, 1); c1 = mix(mid, lime, g * .74) if t else mix(mix(deep, mid, .25), mid, lit * .70); one(c + ax * L * (.02, .10, .16)[t], dd, ax, L * k * (1.06, .88, .56)[t], w * k * (1.08, .92, .62)[t], (.95, .60, .30)[t], mix(deep, mid, .15 + .5 * g), c1 * q.uniform(.93, 1.07))
        if i in fl:
            for j in range(cluster):
                b = TAU * j / cluster + a; e = c + ax * L * (.62 if cluster < 2 else .60) + (X[:, 0] * math.cos(b) + X[:, 2] * math.sin(b)) * (0 if cluster < 2 else pr * .92); flower(m, e, unit(ax + (e - c - ax * L * .60) * 6), pr * q.uniform(.92, 1.06), bloom, 5, q)
            for j in range(buds):
                b = TAU * (j + .5) / max(buds, 1) + a; dd = unit(ax + (X[:, 0] * math.cos(b) + X[:, 2] * math.sin(b)) * .55); m.add(ball(pr * .20, 6, 4, 2.3), (1, 1, 1), bloom, c + dd * (L * .60 + pr * .75), frame(dd), angle=100)
    return m

def flower(m, at, ax, r, kind=TINT, petals=5, q=None, col=(1, 1, 1), heart='#f6c93a', cup=.30):
    """Five round petals, darker at the throat, about a short gold column."""
    X = frame(ax); o = q.random() * TAU if q is not None else 0; at = np.asarray(at, float)
    for j in range(petals):
        b = o + TAU * j / petals; d = X[:, 0] * math.cos(b) * math.cos(cup) + X[:, 2] * math.sin(b) * math.cos(cup) + ax * math.sin(cup)
        leaf(m, at + ax * r * .02 * (j % 2), d, ax, r, r * .47, .85, .16, 0, 2, lin(col) * .66, lin(col) * 1.14, kind, .88, 1.05, cut=PETAL)
    m.add(ball(r * .13, 6, 4, 1.7), heart, PLASTIC, at + ax * r * .22, X, angle=100); return m

HEART = (0, .08, .26, .50, .76, 1), (.42, .84, 1, .84, .44, .03); BRACT = (0, .22, .48, .76, 1), (.20, .78, 1, .62, .04)

def bract(m, at, ax, r, q, col, n=6):
    """A bougainvillea's bloom: broad pointed bracts, three over three, round two white flowers."""
    X = frame(ax); o = q.random() * TAU; at = np.asarray(at, float)
    for j in range(n):
        inner = j % 2; b = o + TAU * j / n; el = .85 if inner else .35; d = (X[:, 0] * math.cos(b) + X[:, 2] * math.sin(b)) * math.cos(el) + ax * math.sin(el); k = .84 if inner else 1
        leaf(m, at, d, ax, r * k, r * .40 * k, .55, .20, 0, 1, lin(col) * .58, lin(col) * (1.12 if inner else .98), TINT, .86, 1.06, cut=BRACT)
    for j in range(2): b = o + j * 2.6; m.add(ball(r * .10, 5, 3), '#fff6dc', PLASTIC, at + ax * r * .42 + (X[:, 0] * math.cos(b) + X[:, 2] * math.sin(b)) * r * .13, angle=100)
    return m

def bougain(seed=5, W=.94, drops=((-.32, .40), (.01, .30), (.33, .37)), rows=.040):
    """A swag of it over a wall's top (29), on the origin (the top's inner edge), hanging down the +x face; along z: shingled
    heart leaves over a band and its tapering drops, blooms in clusters down each."""
    q = rng(seed); m = Model(); spots = []
    m.add(rbox(.11, .09, W * .94, .04, 1, (0, 0, 4)), DEEP * .45, LEAF, (-.02, .0, 0), angle=100)
    for z, d in drops: m.add(ball(1, 9, 7), DEEP * .42, LEAF, (.035, -d * .36, z), np.diag([.045, d * .42, .085]), angle=100)
    def put(z, y, side, out, hang):   # a leaf or a bloom at (z, y) on the face, out from it, turned to its side
        ax = unit([1 - .75 * (1 - hang), .25 + 1.1 * (1 - hang), side * .8]); return np.array([out, y, z]), ax
    for lay, (y, out, hang, n) in enumerate(((.050, -.060, 0, 12), (.054, .000, .15, 14), (.046, .042, .6, 15), (.004, .068, .95, 15), (-.046, .078, 1, 13))):   # the band along the wall's top
        for i in range(n): spots.append((*put(-W / 2 + W * (i + .5 + q.uniform(-.25, .25)) / n, y + q.uniform(-.012, .012), q.uniform(-.5, .5), out + q.uniform(-.008, .008), hang), .3))
    for z, d in drops:
        n = int(d / rows)
        for i in range(n):
            t = (i + .6) / n; wide = .155 * (1 - t) ** .75; k = 1 + int(wide / .042)
            for j in range(k): f = (j + .5) / k * 2 - 1 if k > 1 else 0; spots.append((*put(z + f * wide + q.uniform(-.010, .010) + .012 * math.sin(i * 2.1), -.045 - (d - .045) * t, f, .055 + .045 * math.sin(math.pi * min(1, .35 + .65 * t)) * (1 - .5 * abs(f)), 1), t))
    for i, (p, ax, t) in enumerate(spots):
        dn = unit(np.array([.15, -1, ax[2] * .9 + q.uniform(-.55, .55)]) if ax[0] > .5 else np.array([q.uniform(-.7, 1), -.25, q.uniform(-1, 1)])); g = q.random(); leaf(m, p, dn, ax, q.uniform(.078, .098), q.uniform(.034, .040), .65, .22, 0, 1, mix(DEEP, MID, .30 + .4 * g), mix(MID, LIME, .15 + g * .85), rib=1.12, edge=1.05, cut=HEART)
    blooms = []
    for i in q.permutation(len(spots)):   # the blooms on top, none on another
        p, ax, t = spots[i]
        if all(np.linalg.norm(p - o) > .066 for o in blooms) and len(blooms) < 36: blooms.append(p); v = mix(np.array([1., 1, 1]), np.array([1.22, 1.1, 1.2]), q.random() * .6); bract(m, p + ax * (.030 if ax[0] > .5 else .006), ax, q.uniform(.052, .064), q, v)
    return m

def pot(m, H=.17, R=.112, r=.070, color=TERRA, round_=False):
    """A clay pot with a rolled rim (30), or a full-bellied one tied with a cord (46)."""
    if round_:
        P = fillet([(0, 0), (r * 1.02, 0), (r * 1.08, H * .06), (r * .98, H * .12), (R * .98, H * .36), (R * 1.0, H * .60), (R * .80, H * .82), (R * .95, H * .88), (R * .97, H), (R * .80, H), (R * .74, H * .86), (0, H * .86)], [0, .006, .008, .006, .05, .05, .02, .008, .008, .006, .01, 0], 3)
    else:
        P = fillet([(0, 0), (r * 1.06, 0), (r * 1.06, H * .07), (r, H * .10), (R * .90, H * .80), (R * 1.02, H * .82), (R * 1.04, H), (R * .86, H), (R * .80, H * .88), (0, H * .88)], [0, .006, .006, .005, .008, .008, .012, .008, .01, 0], 3)
    m.add(lathe(P, 28), lambda p: lin(SOIL) if p[1] > H * .84 and math.hypot(p[0], p[2]) < R * .80 else lin(color), PLASTER, angle=60)
    if round_: m.add(torus(R * .86, .0052, 28, 6), CREAM, CLOTH, (0, H * .815, 0), angle=100)
    return duck(m, (0, H * .46, R * (.985 if round_ else .88)), rot(0 if round_ else .22), R * .42, .3, lin(color) * 1.12, lin(color) * 1.12, PLASTER, lin(color) * .5)

def tuft(seed, n=20, H=.18, W=.013, cols=(MID, TIP)):
    q = rng(seed); m = Model()
    for i in range(n):
        a = TAU * i / n + q.random() * .5; e = q.uniform(.75, 1.4); d = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)]); leaf(m, (math.cos(a) * .012, 0, math.sin(a) * .012), d, (0, 1, 0) if e < 1.3 else (math.cos(a), .3, math.sin(a)), H * q.uniform(.7, 1.15), W, q.uniform(.7, 1.3), .35, 4, 1, cols[0], cols[1], wide=.55, blunt=.6)
    return m

def fern(seed, n=(10, 8), L=.29, m=None, y0=.01, cols=(MID, LIME, TIP)):
    q = rng(seed); m = m or Model()
    for i in range(n[0]): frond(m, (0, y0, 0), TAU * (i + .5 * q.random()) / n[0], L * q.uniform(.95, 1.1), L * .21, 8, q.uniform(1.02, 1.24), q.uniform(1.75, 2.05), .55, 3, 2, cols[0] * .8, mix(cols[1], cols[2], q.random() * .4), q.uniform(-.1, .1), .016, .16, .34, .35, '#7a9a3a')
    for i in range(n[1]): frond(m, (0, y0 + .01, 0), TAU * (i + .5 * q.random()) / n[1], L * q.uniform(.85, 1.0), L * .20, 8, q.uniform(1.34, 1.52), q.uniform(1.25, 1.65), .5, 3, 2, cols[0], mix(cols[1], cols[2], .3 + q.random() * .6), q.uniform(-.1, .1), .016, .16, .34, .35, '#8aa83e')
    return m

def agave(seed):
    q = rng(seed); m = Model(); a0, a1, ed = lin('#3b8574'), lin('#7fbda0'), 1.45
    for n, e, L in ((7, .30, .155), (6, .72, .20), (5, 1.05, .20), (3, 1.36, .15)):
        for i in range(n):
            a = TAU * (i + .35 * q.random()) / n + e * 3; d = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)])
            leaf(m, d * .012 + [0, .012, 0], d, (0, 1, 0), L * q.uniform(.92, 1.08), .047, .42, .30, 6, 2, a0, a1, rib=.96, edge=ed, wide=1.0, blunt=.72)
    return m

def potted(kind):
    m = Model()
    if kind == 'potflower': pot(m, .19, .120, .080, round_=True); return bush(31, .30, .21, .30, 0, 11, .092, .021, 7, m=m, y0=.160, bare=0, pr=.044, skirt=9)
    if kind == 'potshrub': pot(m); return bush(32, .29, .21, .29, 0, 11, .098, .023, 0, m=m, y0=.145, bare=0, skirt=9, cols=('#2f7f35', '#4f9d36', '#86bd3c'))
    if kind == 'potpalm': pot(m, .19, .125, .080); return fern(33, (9, 7), .34, m, .165, (DEEP, MID, LIME))
    if kind == 'urnflower':   # the arcade's ends: a cream urn full of bougainvillea
        pot(m, .24, .155, .095, CREAM, True); q = rng(34); bush(35, .36, .27, .36, 0, 12, .085, .021, 0, m=m, y0=.21, bare=0, leaves=(5, 4, 0)); ga = 2.39996
        for i in range(40):
            f = (i + .5) / 40; ph = math.acos(1 - f * 1.25); a = i * ga; o = np.array([math.sin(ph) * math.cos(a), math.cos(ph), math.sin(ph) * math.sin(a)]); bract(m, np.array([o[0] * .185, .34 + o[1] * .135, o[2] * .185]), unit(o + [0, .3, 0]), q.uniform(.050, .062), q, (1, 1, 1), 4)
        return m

MODELS = {
    'palm': lambda: palm(3, 1.34, .34, .115, .058, .84, 13),
    'palm2': lambda: palm(8, .86, -.12, .100, .053, .70, 11, 8, 0),
    'palm3': lambda: palm(14, 1.12, .20, .106, .055, .78, 12, 10, 2),
    'shrub': lambda: bush(1, .42, .33, .38, 5, 13),
    'shrub2': lambda: bush(2, .34, .25, .32, 4, 10, .112, .024, cols=('#3a8a34', '#74b43a', '#b4d64a')),
    'oleander': lambda: bush(4, .44, .36, .40, 5, 14, flowers=5, cluster=3, buds=3, pr=.044),
    'flowerbush': lambda: bush(6, .46, .31, .42, 5, 14, .122, .029, flowers=9, pr=.064),
    'fern': lambda: fern(9), 'agave': lambda: agave(10), 'tuft': lambda: tuft(12),
    'bougain': bougain, 'potflower': lambda: potted('potflower'), 'potshrub': lambda: potted('potshrub'), 'potpalm': lambda: potted('potpalm'), 'urnflower': lambda: potted('urnflower'),
}
