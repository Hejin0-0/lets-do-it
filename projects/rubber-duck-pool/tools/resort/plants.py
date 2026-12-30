"""The island's plants, after the sheets: palm (25), fern (61), agave (62), oleander and hibiscus bushes (65), the
bougainvillea (29) and the potted ones (30, 46). Leaves are single sheets (the page lights whichever side it sees)."""
from kit import *

DEEP, MID, LIME, TIP = lin('#2f7f35'), lin('#57a336'), lin('#9ccb3b'), lin('#c3dc52')
BARK, SOIL = '#b17c4b', '#6b4a33'

SUN, LEAFL, LEAFM, LEAFD = lin('#ebd62c'), lin('#9cc736'), lin('#4f9c34'), lin('#226e3c')
DEAD_MID, DEAD_TIP = lin('#8f6636'), lin('#593b1d')
BARK_GROOVE, BARK_LO, BARK_MID, BARK_HI = lin('#6b3c1e'), lin('#965b30'), lin('#bd7b42'), lin('#dd9e5a')
SHEATH_LO, SHEATH_MID, SHEATH_HI = lin('#8c4922'), lin('#b86832'), lin('#de8f48')
NUT_GREEN, NUT_GOLD, NUT_BROWN = lin('#7c8434'), lin('#9e7c38'), lin('#82572c')
ROPE_COL = '#ecd9ae'
DUCK_COL, DUCK_EYE = '#e4a658', '#5c3318'

# 1 model unit = 2 m in the island's scale
PALM_TRUNK_SEG = 28
PALM_FOOT_END = 0.145
PALM_FOOT_BELOW = 0.035
PALM_FOOT_FLARE = 1.20
PALM_RING_TILT_MAX = 0.12
PALM_RING_LIP = 1.024
PALM_RING_GROOVE = 0.958

PALM_ROPE_TURNS = 2
PALM_ROPE_START = 0.024
PALM_ROPE_PITCH = 5.4
PALM_ROPE_SEG = 56
PALM_ROPE_THICK = 0.074
PALM_DUCK_Y_FRAC = 0.56
PALM_DUCK_SCALE = 0.94

PALM_NUT_RADIUS = 0.56
PALM_NUT_ELONG = 1.12
PALM_NUT_LOBE = 0.048
PALM_NUT_OUT = 1.08
PALM_NUT_DROP = 0.42

FERN_PINNA_PAIRS = 15
FERN_PINNA_FILL = 0.29
FERN_PINNA_FOLD = 0.40
AGAVE_CUP = 0.30
AGAVE_COLORS = (lin('#2a6c5e'), lin('#6ca68d'), lin('#c8ba7c'), lin('#4a301e'))

def leaf(m, base, d, up, L, W, droop=.6, fold=.25, nu=4, nv=2, root=DEEP, tip=MID, kind=LEAF, rib=1.25, edge=1.0, wide=.8, blunt=.75, bend=None, cut=None, veins=6):
    """One leaf: from base out along d, bending down away from up as it goes; its midrib a crease. cut: how wide it is where, for a round outline."""
    d = unit(d); s = unit(np.cross(d, up)); n = np.cross(s, d); V, S, Q = [], [], []; p = np.array(base, float); root, tip = lin(root), lin(tip); us, ws = cut or (np.linspace(0, 1, nu + 1), None); nu = len(us) - 1
    for i, u in enumerate(us):
        a = -droop * u ** 1.3; t = d * math.cos(a) + n * math.sin(a); q = -d * math.sin(a) + n * math.cos(a)
        w = W * (math.sin(math.pi * min(1, .10 + .90 * u) ** wide) ** blunt if i < nu else .06) if ws is None else W * ws[i]
        for j in range(nv * 2 + 1):
            v = j / nv - 1; av = abs(v)
            V.append(p + s * v * w + q * (fold * av * w + .10 * w * math.sin(math.pi * av)))
            S.append(mix(root, tip, u ** .8 * .75 + .25 * av) * (rib if j == nv else mix(1, edge, av))); Q.append(1 + veins * (u + .3 * (1 - av)))
        if i < nu: p = p + t * L * (us[i + 1] - u)
    k = nv * 2 + 1
    F = [[i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j] for i in range(nu) for j in range(nv * 2)]
    return m.add((np.array(V), F), (1, 1, 1), kind, shade=np.array(S), angle=100, bend=bend, vein=Q)

OVAL = (0, .10, .27, .50, .73, .91, 1), (.10, .44, .85, 1, .82, .42, .04); PETAL = (0, .22, .48, .72, .90, .98, 1), (.12, .36, .76, 1, .88, .56, .24)

def _leaflet_strip(V, S, F, p0, d0, q_ref, t_ref, length, hw, grav, arch, fold, nu, col_root, col_tip, brown, q, split=False, rib_boost=1.13):
    """Append one narrow V-folded leaflet (or wind-split leaflet) whose front-face normal points skyward/adaxially."""
    us = np.linspace(0.0, 1.0, nu + 1)
    widths = np.interp(us, (0.0, 0.14, 0.38, 0.70, 0.92, 1.0), (0.28, 0.86, 1.0, 0.76, 0.30, 0.04))
    p = p0.copy()
    G = np.array([0.0, -1.0, 0.0])
    d = unit(d0)
    prev_up = None

    def basis(dir_v, prev):
        w_ax = t_ref - dir_v * (t_ref @ dir_v)
        if np.linalg.norm(w_ax) < 1e-5:
            w_ax = np.cross(dir_v, q_ref)
        w_ax = unit(w_ax)
        up_ax = unit(np.cross(w_ax, dir_v))
        ref = q_ref if prev is None else prev
        if up_ax @ ref < 0:
            up_ax = -up_ax
            w_ax = -w_ax
        return w_ax, up_ax

    split_i = max(1, nu // 2) if (split and nu >= 2) else nu + 1
    rows = []
    for i, u in enumerate(us):
        if i > 0:
            du = us[i] - us[i - 1]
            gu = grav * (u ** 1.72)
            d = unit(d0 * max(0.08, 1.0 - gu) + G * gu - q_ref * (arch * u ** 1.40))
            p = p + d * (length * du)
        w_ax, up_ax = basis(d, prev_up)
        prev_up = up_ax
        w = hw * float(widths[i])
        base_c = mix(col_root, col_tip, u ** 0.85)
        if brown > 0 and u > 0.55:
            bt = float(ss(0.55, 0.96, u)) * brown
            base_c = mix(base_c, mix(DEAD_MID, DEAD_TIP, float(ss(0.65, 1.0, u))), bt)
        if i <= split_i:
            o = len(V)
            V.append(p - w_ax * w - up_ax * (fold * w))
            V.append(p + up_ax * (fold * w * 0.45))
            V.append(p + w_ax * w - up_ax * (fold * w))
            S.append(base_c * 0.94)
            S.append(base_c * rib_boost)
            S.append(base_c * 0.94)
            rows.append(o)
            if i == split_i:
                split_state = (p.copy(), d.copy(), w_ax.copy(), up_ax.copy(), o)
                break
    for i in range(len(rows) - 1):
        a, b = rows[i], rows[i + 1]
        F.append([a, a + 1, b + 1, b])
        F.append([a + 1, a + 2, b + 2, b + 1])

    if split_i < nu:
        sp, sd, sw, sup, so = split_state
        for side_s, extra_g, drift in ((-1.0, q.uniform(0.14, 0.30), -0.42), (1.0, q.uniform(-0.04, 0.14), 0.42)):
            ps = sp.copy()
            prev_u = sup
            prev_pair = (so, so + 1) if side_s < 0 else (so + 1, so + 2)
            for i in range(split_i + 1, nu + 1):
                u = us[i]; du = u - us[i - 1]
                gu = (grav + extra_g) * (u ** 1.72)
                ds = unit(d0 * max(0.06, 1.0 - gu) + G * gu - q_ref * (arch * u ** 1.40) + sw * (drift * (u - us[split_i])))
                ps = ps + ds * (length * du)
                wa, ua = basis(ds, prev_u)
                prev_u = ua
                w = hw * float(widths[i])
                base_c = mix(col_root, col_tip, u ** 0.85)
                if brown > 0 and u > 0.55:
                    bt = float(ss(0.55, 0.96, u)) * brown
                    base_c = mix(base_c, mix(DEAD_MID, DEAD_TIP, float(ss(0.65, 1.0, u))), bt)
                o = len(V)
                if side_s < 0:
                    V.append(ps - wa * w - ua * (fold * w))
                    V.append(ps - wa * (0.08 * w) + ua * (fold * w * 0.35))
                    S.append(base_c * 0.93); S.append(base_c * 1.06)
                else:
                    V.append(ps + wa * (0.08 * w) + ua * (fold * w * 0.35))
                    V.append(ps + wa * w - ua * (fold * w))
                    S.append(base_c * 1.06); S.append(base_c * 0.93)
                F.append([prev_pair[0], prev_pair[1], o + 1, o])
                prev_pair = (o, o + 1)

def frond(m, base, yaw, L, W, lobes=8, rise=.9, droop=1.9, side=.85, nq=4, nt=3, root=DEEP, tip=MID, twist=0, ribr=.012, start=.10, notch=.40, sweep=.55, ribcol='#c9a33c', puff=.10, bend=None, q=None, brown_p=0.0):
    """A fern's or potted palm's frond: a slim arched rib with separated V-folded pinnae along both sides."""
    root, tip = lin(root), lin(tip)
    q = rng(int(abs(yaw * 997 + L * 503 + lobes * 31)) + 1) if q is None else q
    ss_ = np.linspace(0, 1, 33)
    ph = rise - droop * ss_ ** 1.28
    x = np.concatenate([[0], np.cumsum((np.cos(ph[1:]) + np.cos(ph[:-1])) / 2) / 32]) * L
    y = np.concatenate([[0], np.cumsum((np.sin(ph[1:]) + np.sin(ph[:-1])) / 2) / 32]) * L
    at = lambda s: (float(np.interp(s, ss_, x)), float(np.interp(s, ss_, y)), float(np.interp(s, ss_, ph)))
    R = rot(0, -yaw, 0); base = np.asarray(base, float)
    V, S, F = [], [], []
    n_pairs = max(3, int(lobes))
    nu_p = max(1, min(3, int(nt)))
    pitch = (0.98 - start) * L / n_pairs
    for sg in (1, -1):
        for i in range(n_pairs):
            f = (i + 0.5) / n_pairs
            s = min(0.985, max(start, start + (0.985 - start) * (f + q.uniform(-0.14, 0.14) / n_pairs + 0.005 * sg)))
            px, py, a = at(s)
            T = np.array([math.cos(a), math.sin(a), 0.0])
            Q = np.array([-math.sin(a), math.cos(a), 0.0])
            B = np.array([0.0, 0.0, float(sg)])
            roll = twist * s
            Qr = Q * math.cos(roll) + np.array([0.0, 0.0, math.sin(roll)])
            Br = B * math.cos(roll) - Q * (sg * math.sin(roll))
            env = float(np.interp(f, (0.0, 0.10, 0.30, 0.55, 0.78, 0.94, 1.0), (0.34, 0.72, 1.0, 0.94, 0.68, 0.34, 0.14)))
            llen = W * env * q.uniform(0.90, 1.08)
            hw = pitch * FERN_PINNA_FILL * (0.68 + 0.32 * env) * q.uniform(0.90, 1.10)
            sw = sweep * (0.55 + 0.65 * f) + q.uniform(-0.08, 0.08)
            lift = 0.28 - 0.18 * side * (0.5 + 0.5 * f) + q.uniform(-0.08, 0.08)
            d0 = unit(Br * math.cos(sw) + T * math.sin(sw) + Qr * lift)
            tone = q.uniform(0.93, 1.07)
            c0 = mix(root, tip, np.clip(0.08 + 0.32 * f, 0, 1)) * tone
            c1 = mix(root, tip, np.clip(0.45 + 0.55 * f, 0, 1)) * tone
            br = q.uniform(0.45, 0.85) if (brown_p > 0 and q.random() < brown_p) else 0.0
            p0 = np.array([px, py, 0.0]) + Br * (ribr * L * 0.55 * (1.2 - 0.8 * s))
            _leaflet_strip(V, S, F, p0, d0, Qr, T, llen, hw, 0.34 + 0.32 * side * (0.6 + 0.4 * f), 0.18 * side, FERN_PINNA_FOLD, nu_p, c0, c1, br, q, split=False, rib_boost=1.10)
    m.add((np.array(V), F), (1, 1, 1), LEAF, base, R, shade=np.array(S), angle=65, bend=bend)
    if ribr:
        r = np.linspace(0, .97, 9); P = np.array([[at(s)[0], at(s)[1] + ribr * L * .15, 0] for s in r]); g = np.clip(r / .65, 0, 1)[:, None]
        tb = tube(P, ribr * L * (1.15 - .95 * r), 4, cap=False); sh = np.repeat(mix(lin(ribcol), tip * 1.10, g), 4, 0); m.add(tb, (1, 1, 1), LEAF, base, R, shade=sh, angle=100)
    return m

def trunk(m, path, r0, r1, rings=9, seg=14, seed=7):
    """A small palm's trunk (used by finds.py): layered slightly tilted rings on a flared foot."""
    q = rng(seed)
    P = smooth(path, 12); n = len(P) - 1; pts, rs, sh = [], [], []
    pos = lambda u: np.array([np.interp(u * n, range(n + 1), P[:, a]) for a in range(3)])
    ys = np.linspace(0.0, 1.0, rings + 1) ** 0.94
    for i in range(rings):
        a, b = ys[i], ys[i + 1]; tone = q.uniform(0.92, 1.08)
        for f, k, c in ((0.0, 0.950, BARK_GROOVE), (0.09, 1.028, BARK_HI), (0.50, 1.000, BARK_MID), (0.94, 0.988, mix(BARK_MID, BARK_LO, 0.25))):
            u = a + (b - a) * f; rad = mix(r0, r1, u ** 0.72) * (1.0 + 0.34 * math.exp(-u * 16.0))
            pts.append(pos(u)); rs.append(rad * k); sh.append(c * tone)
    V, F = tube(pts, rs, seg, cap=False); V = np.array(V)
    k = np.arange(len(V)); ring = k // seg // 4; ang = TAU * (k % seg) / seg
    V[:, 1] += 0.04 * np.repeat(rs, seg) * np.sin(ang + 2.39 * ring) * np.clip(ring, 0, 1)
    m.add((V, F), (1, 1, 1), PALM_BARK, shade=np.repeat(np.array(sh), seg, 0), angle=55)
    return pos(1.0)

def blade(m, base, yaw, L, W, lobes=8, rise=.9, droop=1.9, close=1.15, root=DEEP, tip=MID, rib='#c9b13e', q=None, start=.13, nq=5, nt=6, twist=0, cut=.5, veins=28):
    """A palm's frond as the sheets have it (23, 25): one broad smooth blade folded like a roof along a raised yellow rib, its lower
    edge cut here and there into round lobes swept to the tip, the edge rolled under so the leaf has a thickness."""
    root, tip = lin(root), lin(tip); u = np.linspace(0, 1.12, 57); ph = rise - droop * u ** 1.3; d = np.diff(u) * L; mid = (ph[1:] + ph[:-1]) / 2
    X = np.concatenate([[0], np.cumsum(np.cos(mid) * d)]); Y = np.concatenate([[0], np.cumsum(np.sin(mid) * d)]); R = rot(0, -yaw, 0); base = np.asarray(base, float)
    wide = lambda f: W * float(np.interp(f, (0, .05, .14, .30, .48, .66, .80, .91, 1), (.14, .44, .80, 1, 1, .85, .56, .25, .02)))
    def at(a, b, lift, sg):   # a along the rib (in lengths), b out from it: the half rolls over like a roof's
        x, y, h = np.interp(a, u, X), np.interp(a, u, Y), np.interp(a, u, ph); c0, c1 = .10 + twist * sg, close * (.62 + .5 * a); k = b / W; g = np.linspace(0, k, 5); th = c0 + (c1 - c0) * g ** .8
        z, drop = np.trapezoid(np.cos(th), g) * W, np.trapezoid(np.sin(th), g) * W; t = np.interp(k, g, th); T, Q, B = np.array([math.cos(h), math.sin(h), 0]), np.array([-math.sin(h), math.cos(h), 0]), np.array([0, 0, sg])
        return np.array([x, y, 0]) + B * z - Q * drop + (Q * math.cos(t) + B * math.sin(t)) * lift
    rows = np.concatenate([np.linspace(0, 1, nt + 1) ** .85, [1.0, .97]]); under = [0] * (nt + 1) + [-.026, -.036]; nr = len(rows); V, S, F, Q = [], [], [], []; c = np.linspace(0, 1, lobes + 1) ** .92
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
                    crease = math.sin(math.pi * np.clip(w, 0, 1)) ** .6; lift = W * (.072 * crease * math.sin(math.pi * t * .96) + under[j]); p = at(a, b, lift, sg)
                    ids[k, j] = len(V); V.append(p); Q.append(1 + veins * f); g = np.clip(.10 + .50 * t + .42 * f, 0, 1); S.append(mix(root, tip, g) * (.90 + .13 * crease) * (.80 if under[j] else 1) * (1.04 if t > .93 and not under[j] else 1))
            for k in range(nq):
                for j in range(nr - 1): f4 = [ids[k, j], ids[k + 1, j], ids[k + 1, j + 1], ids[k, j + 1]]; F.append(f4 if sg < 0 else f4[::-1])
            edge = ids[nq].copy()
    m.add((np.array(V), F), (1, 1, 1), LEAF, base, R, shade=np.array(S), angle=75, vein=Q)
    r = np.linspace(0, .97, 13); P = np.array([[np.interp(k, u, X), np.interp(k, u, Y) + .004 * L, 0] for k in r]); w = W * (.056 * (1 - r) ** .9 + .012); g = np.clip(r / .75, 0, 1)[:, None]
    m.add(tube(P, w, 6, cap=False, flat=(1.25, .8)), (1, 1, 1), LEAF, base, R, shade=np.repeat(mix(lin(rib), mix(tip, lin('#d8e070'), .45), g), 6, 0), angle=100); return m

def _add_crown_sheaths(m, top, up, r1, q):
    """The sheaths the old fronds left (25): a bud of broad copper scales, each ridged down its middle and rolled in at its sides."""
    X = frame(up); m.add(ball(r1 * 1.06, 14, 8, 1.02), SHEATH_LO, PALM_BARK, top + up * r1 * .28, X, angle=95)
    for tier, (k, ln, wd, out, high) in enumerate(((7, 2.15, 1.10, .50, .10), (6, 1.80, 1.02, 1.15, .78))):
        for i in range(k):
            a = TAU * (i + .5 * tier + .15 * q.random()) / k; o = X[:, 0] * math.cos(a) + X[:, 2] * math.sin(a); g = q.random()
            leaf(m, top + o * r1 * .92 + up * r1 * high, unit(o * out - up * .8), unit(o + up * .4), r1 * ln * q.uniform(.92, 1.08), r1 * wd, -.62, -.42, 0, 3, mix(SHEATH_LO, SHEATH_MID, g), mix(SHEATH_HI, lin('#efb064'), g), PALM_BARK, 1.12, .84, cut=HEART)

def _add_coconuts(m, top, up, r1, nuts, q):
    """At most 2-3 small matte coconuts tucked snugly beneath the brown crown sheaths."""
    if nuts <= 0:
        return
    nuts = min(nuts, 3)
    X = frame(up)
    bunch_yaw = q.uniform(0.3, TAU - 0.3)
    for i in range(nuts):
        spread = (i - (nuts - 1) * 0.5) * 0.72 + q.uniform(-0.10, 0.10)
        a = bunch_yaw + spread
        o = X[:, 0] * math.cos(a) + X[:, 2] * math.sin(a)
        nr = r1 * PALM_NUT_RADIUS * q.uniform(0.92, 1.05)
        out_d = r1 * (PALM_NUT_OUT + 0.10 * (i % 2))
        drop_d = r1 * (PALM_NUT_DROP + 0.16 * (i % 2))
        center = top + o * out_d - up * drop_d
        axis = unit(-up + o * q.uniform(0.18, 0.36))
        R_nut = frame(axis)
        prof = []
        rings_n = 7
        for ri in range(rings_n + 1):
            th = math.pi * ri / rings_n
            rad = nr * math.sin(th) * (1.0 - 0.07 * math.cos(th)) if 0 < ri < rings_n else 0.0
            prof.append((rad, -nr * PALM_NUT_ELONG * math.cos(th)))
        ph_n = q.uniform(0, TAU)
        Vn, Fn = lathe(prof, 12, wobble=lambda ang, y_: 1.0 + PALM_NUT_LOBE * math.cos(3.0 * ang + ph_n))
        col_nut = mix(NUT_GREEN, NUT_GOLD, q.random()) if i > 0 else mix(NUT_GOLD, NUT_BROWN, 0.45)
        m.add((Vn, Fn), col_nut, PALM_BARK, center, R_nut, angle=95, shade=lambda P_: 0.88 + 0.20 * ss(-nr, nr, P_[:, 1] - center[1]))

def _add_rope_wrap(m, pos, dirn, turned, fat, H, r0, q):
    """A rope of two strands laid round each other, twice round the trunk above the carved duck."""
    tk = r0 * PALM_ROPE_THICK
    u0 = PALM_FOOT_END + PALM_ROPE_START
    du_turn = (tk * PALM_ROPE_PITCH) / H
    for w in range(PALM_ROPE_TURNS):
        u_w = u0 + w * du_turn
        p, d = pos(u_w), dirn(u_w)
        fr = turned(d)
        rr = fat(u_w) * 1.015
        ph = q.uniform(0, TAU)
        for st in (0, 1):
            pts = [
                p
                + (fr[:, 0] * math.cos(a) + fr[:, 2] * math.sin(a)) * (rr + tk * 0.52 + tk * 0.46 * math.cos(a * 14 + st * math.pi))
                + d * (tk * 0.56 * math.sin(a * 14 + st * math.pi) + rr * 0.042 * math.sin(a + ph))
                for a in np.linspace(0, TAU, PALM_ROPE_SEG + 1)
            ]
            m.add(tube(pts, tk * 0.60, 5, cap=False), ROPE_COL, CLOTH, angle=100)

def palm(seed, H, lean, r0, r1, L, n=11, rings=12, nuts=3, wrap=True):
    """One beach palm (23, 25): broad fronds, two gone sun-yellow and deep green ones under them; a crown of copper sheaths with
    two or three small nuts in it; a trunk of layered rings on a round foot that goes into the sand, the duck carved in it and a rope above."""
    q = rng(seed); m = Model()
    path = smooth([(0, 0.0, 0), (lean * 0.10, H * 0.30, 0), (lean * 0.42, H * 0.66, 0), (lean, H, 0)], 14)
    n_ = len(path) - 1
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]

    def pos(k):
        if k < 0.0:
            return path[0] + T[0] * (k * H)
        return np.array([np.interp(k * n_, range(n_ + 1), path[:, a]) for a in range(3)])

    def dirn(k):
        k_c = max(0.0, min(1.0, k))
        return unit([np.interp(k_c * n_, range(n_ + 1), T[:, a]) for a in range(3)])

    turned = lambda d: np.stack([unit(np.cross(d, [0, 0, 1])), d, np.cross(unit(np.cross(d, [0, 0, 1])), d)], 1)
    fat = lambda k: mix(r0 * PALM_FOOT_FLARE, r1, max(k, 0.0) ** 0.52)

    seg = PALM_TRUNK_SEG
    u_bot = -PALM_FOOT_BELOW / H
    weights = q.uniform(0.90, 1.12, rings) * np.linspace(1.12, 0.86, rings)
    ys = np.concatenate([[u_bot], PALM_FOOT_END + (1.0 - PALM_FOOT_END) * np.concatenate([[0.0], np.cumsum(weights) / weights.sum()])])

    V, S, F = [], [], []
    turn = q.uniform(0, TAU)
    tilt = 0.0
    ring_tones = [mix(BARK_MID, BARK_HI, q.uniform(-0.18, 0.22)) / BARK_MID for _ in range(rings + 1)]
    for i in range(rings + 1):
        a, b = ys[i], ys[i + 1]
        nx_tilt = q.uniform(0.012, PALM_RING_TILT_MAX) if i < rings else 0.0
        nx_turn = turn + 2.39996 + q.uniform(-0.6, 0.6)
        tone = ring_tones[i] * q.uniform(0.93, 1.07)
        if i == 0:
            profile = (
                (0.00, 1.000, mix(BARK_LO, BARK_MID, 0.65)),
                (0.22, 1.000, BARK_MID),
                (0.65, 1.000, mix(BARK_MID, BARK_HI, 0.22)),
                (0.95, 0.996, mix(BARK_MID, BARK_HI, 0.30)),
            )
        else:
            profile = (
                (0.00, PALM_RING_GROOVE, BARK_GROOVE),
                (0.09, PALM_RING_LIP, BARK_HI),
                (0.24, 1.015, mix(BARK_MID, BARK_HI, 0.42)),
                (0.64, 1.000, BARK_MID),
                (0.93, 0.988, mix(BARK_MID, BARK_LO, 0.25)),
            )
            if i == rings:
                profile = profile + ((1.00, PALM_RING_GROOVE, BARK_GROOVE),)
        for f_p, k_r, col_p in profile:
            u = a + (b - a) * f_p
            p, d = pos(u), dirn(u); fr = turned(d); r = fat(u) * k_r
            level_blend = float(ss(u_bot, PALM_FOOT_END * 0.55, u)) if i == 0 else 1.0
            rx_ax = unit(mix(np.array([1.0, 0.0, 0.0]), fr[:, 0], level_blend))
            rz_ax = unit(mix(np.array([0.0, 0.0, 1.0]), fr[:, 2], level_blend))
            p_base = np.array([p[0] * level_blend, -PALM_FOOT_BELOW, 0.0]) if (i == 0 and f_p == 0.0) else p
            for j in range(seg):
                an = TAU * j / seg
                o = rx_ax * math.cos(an) + rz_ax * math.sin(an)
                if i == 0:
                    ti = nx_tilt * math.cos(an - nx_turn) * (max(0.0, f_p - 0.5) * 2.0)
                else:
                    ti = mix(tilt * math.cos(an - turn), nx_tilt * math.cos(an - nx_turn), f_p)
                V.append(p_base + o * r + d * (ti * r))
                S.append(col_p * tone * (1.0 + 0.03 * math.sin(3 * an + i * 2.1)))
        tilt, turn = nx_tilt, nx_turn

    V = np.array(V); R_ = len(V) // seg
    for i in range(R_ - 1):
        for j in range(seg):
            jn = (j + 1) % seg
            F.append([i * seg + j, (i + 1) * seg + j, (i + 1) * seg + jn, i * seg + jn])
    m.add((V, F), (1, 1, 1), PALM_BARK, shade=np.array(S), angle=100)

    if wrap:
        _add_rope_wrap(m, pos, dirn, turned, fat, H, r0, q)

    u_dk = PALM_FOOT_END * PALM_DUCK_Y_FRAC
    p_dk, d_dk = pos(u_dk), dirn(u_dk)
    fr_dk = turned(d_dk)
    r_dk = fat(u_dk)
    slope_dk = math.atan2(fat(max(0.0, u_dk - 0.02)) - fat(u_dk + 0.02), 0.04 * H)
    duck(m, p_dk + fr_dk[:, 2] * (r_dk * 0.995), rot(-slope_dk), r0 * PALM_DUCK_SCALE, 0.36, DUCK_COL, DUCK_COL, PALM_BARK, DUCK_EYE)

    top = pos(1.0); up = dirn(1.0); c = top + up * r1 * 0.68
    _add_crown_sheaths(m, top, up, r1, q)
    _add_coconuts(m, top, up, r1, nuts, q)

    yellow = set(int(v) for v in q.permutation(n - 3)[:2] + 2)
    for i in range(n):
        t = (i + .5) / n; tier = i * 3 // n; k_ = n // 3 + (tier < n % 3); a = TAU * (i - sum(n // 3 + (v < n % 3) for v in range(tier))) / k_ + tier * 1.1 + q.uniform(-.13, .13); hue = np.clip(1.05 - t * 1.15 + q.uniform(-.10, .10), 0, 1); y = i in yellow and t < .8
        r_, t_ = (mix(LEAFM, LEAFL, .45), SUN * [.96, .98, 1]) if y else (mix(LEAFD, LEAFM, hue * .75), mix(mix(LEAFM, LEAFL, .12), LEAFL, hue)); k = .90 + .16 * t ** .6
        blade(m, c + up * r1 * .55 * (1 - t), a, L * k * q.uniform(.95, 1.05), L * q.uniform(.235, .265), 7 + i % 2, (1.22, .86, .34)[tier] + q.uniform(-.08, .08), (1.75, 1.95, 1.70)[tier] + q.uniform(-.10, .10), 1.05 + .30 * t, r_, t_, q=q, twist=q.uniform(-.10, .10))
    return m

def bush(seed, W, H, D, stems=5, ros=13, L=.125, w=.026, flowers=0, bloom=TINT, cluster=1, bare=.20, cols=(DEEP, MID, LIME), buds=0, m=None, y0=0.0, stemc='#a2734a', pr=.045, core=True, leaves=(6, 5, 2), skirt=11):
    """A shrub (65): rosettes of oval leaves over a dome, each dark and drooping below and lime and upright within, a dark
    skirt under them, on a few stout stems that part near the ground; its flowers in clusters with their buds."""
    q = rng(seed); m = m or Model(); ga = math.pi * (3 - math.sqrt(5)); deep, mid, lime = (lin(c) for c in cols); mid0 = (0, y0 + H * .35, 0); cy = y0 + H * (bare + (1 - bare) * .42); ry = H * (1 - bare) * .46
    for i in range(stems):
        a = TAU * (i + .3 * q.random()) / stems; e = np.array([math.cos(a) * W * .30, H * .50, math.sin(a) * D * .30])
        m.add(tube(smooth([(math.cos(a) * W * .03, y0 - .01, math.sin(a) * D * .03), (e[0] * .52, y0 + e[1] * .42, e[2] * .52), e + [0, y0, 0]], 3), np.linspace(.095, .045, 7) * W * .5, 6, cap=False), stemc, WOOD, angle=80)
    if core: m.add(ball(1, 12, 7), deep * .42, LEAF, (0, cy, 0), np.diag([W * .33, ry * .86, D * .33]), angle=100)
    def one(c, dd, ax, l, ww, drp, c0, c1, bend=.22): leaf(m, c, dd, ax, l, ww, drp, .20, 0, 1, c0, c1, rib=1.10, edge=1.06, bend=(mid0, bend), cut=OVAL)
    for i in range(skirt):
        a = TAU * (i + .5 * q.random()) / skirt; o = np.array([math.cos(a), 0, math.sin(a)]); one([o[0] * W * .27, cy - ry * .18, o[2] * D * .27], o + [0, -.35 - .3 * (i % 2), 0], unit(o * .4 + [0, 1, 0]), L * q.uniform(.95, 1.15), w * 1.12, .75, deep * .72, mix(deep, mid, .40), .35)
    fl = [int(v) for v in np.linspace(1, ros * .72, flowers).round()] if flowers else []
    for i in range(ros):
        f = (i + .35) / ros; ph = math.acos(1 - f * 1.22); a = i * ga + .25 * q.random(); o = np.array([math.sin(ph) * math.cos(a), math.cos(ph), math.sin(ph) * math.sin(a)])
        c = np.array([o[0] * W * .30, cy + o[1] * ry * .92, o[2] * D * .30]); ax = unit(o + [0, .35, 0]); X = frame(ax); lit = float(ss(-.15, .9, o[1])); k = q.uniform(.92, 1.10)
        for t, n in enumerate(leaves):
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
    def put(z, y, side, out, hang):
        ax = unit([1 - .75 * (1 - hang), .25 + 1.1 * (1 - hang), side * .8]); return np.array([out, y, z]), ax
    for lay, (y, out, hang, n) in enumerate(((.050, -.060, 0, 12), (.054, .000, .15, 14), (.046, .042, .6, 15), (.004, .068, .95, 15), (-.046, .078, 1, 13))):
        for i in range(n): spots.append((*put(-W / 2 + W * (i + .5 + q.uniform(-.25, .25)) / n, y + q.uniform(-.012, .012), q.uniform(-.5, .5), out + q.uniform(-.008, .008), hang), .3))
    for z, d in drops:
        n = int(d / rows)
        for i in range(n):
            t = (i + .6) / n; wide = .155 * (1 - t) ** .75; k = 1 + int(wide / .042)
            for j in range(k): f = (j + .5) / k * 2 - 1 if k > 1 else 0; spots.append((*put(z + f * wide + q.uniform(-.010, .010) + .012 * math.sin(i * 2.1), -.045 - (d - .045) * t, f, .055 + .045 * math.sin(math.pi * min(1, .35 + .65 * t)) * (1 - .5 * abs(f)), 1), t))
    for i, (p, ax, t) in enumerate(spots):
        dn = unit(np.array([.15, -1, ax[2] * .9 + q.uniform(-.55, .55)]) if ax[0] > .5 else np.array([q.uniform(-.7, 1), -.25, q.uniform(-1, 1)])); g = q.random(); leaf(m, p, dn, ax, q.uniform(.078, .098), q.uniform(.034, .040), .65, .22, 0, 1, mix(DEEP, MID, .30 + .4 * g), mix(MID, LIME, .15 + g * .85), rib=1.12, edge=1.05, cut=HEART)
    blooms = []
    for i in q.permutation(len(spots)):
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

def fern(seed, n=(10, 8), L=.29, m=None, y0=.01, cols=(MID, LIME, TIP), pairs=FERN_PINNA_PAIRS, brown_p=0.06):
    q = rng(seed); m = m or Model()
    for i in range(n[0]):
        frond(m, (0, y0, 0), TAU * (i + .45 * q.random()) / n[0], L * q.uniform(.92, 1.10), L * .23, pairs, q.uniform(1.00, 1.24), q.uniform(1.68, 2.00), .58, 3, 3, cols[0] * .84, mix(cols[1], cols[2], q.random() * .42), q.uniform(-.12, .12), .013, .15, .34, .60, '#7a9a3a', q=q, brown_p=brown_p)
    for i in range(n[1]):
        frond(m, (0, y0 + .01, 0), TAU * (i + .45 * q.random()) / n[1], L * q.uniform(.82, 1.00), L * .21, max(10, pairs - 1), q.uniform(1.32, 1.52), q.uniform(1.20, 1.60), .50, 3, 3, cols[0], mix(cols[1], cols[2], .3 + q.random() * .6), q.uniform(-.12, .12), .013, .15, .34, .58, '#8aa83e', q=q, brown_p=brown_p * 0.4)
    return m

def agave(seed):
    """A rosette of cupped fleshy agave leaves with pale creamy margins and dark terminal spines."""
    q = rng(seed); m = Model(); a0, a1, marg, spine = AGAVE_COLORS
    m.add(ball(0.022, 8, 5, 1.35), a0 * 0.72, LEAF, (0.0, 0.024, 0.0), angle=100)
    for tier, (n, e, L) in enumerate(((7, .30, .155), (6, .72, .20), (5, 1.05, .20), (4, 1.34, .145))):
        for i in range(n):
            a = TAU * (i + .35 * q.random()) / n + e * 3
            d = unit([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)])
            s_ax = unit(np.cross(d, (0.0, 1.0, 0.0)))
            n_ax = np.cross(s_ax, d)
            ll = L * q.uniform(.92, 1.08); ww = 0.044 * q.uniform(0.92, 1.08)
            drp = (0.48, 0.40, 0.30, 0.16)[tier] + q.uniform(-0.04, 0.04)
            us = np.linspace(0.0, 1.0, 9)
            p = np.array([math.cos(a) * 0.005, 0.008 + 0.004 * tier, math.sin(a) * 0.005])
            Va, Sa = [], []
            for idx, u in enumerate(us):
                ang = -drp * u ** 1.3
                t_v = d * math.cos(ang) + n_ax * math.sin(ang)
                q_v = -d * math.sin(ang) + n_ax * math.cos(ang)
                w = ww * (math.sin(math.pi * min(1.0, 0.14 + 0.86 * u)) ** 0.72 if idx < len(us) - 1 else 0.02)
                serr = 1.0 + (0.06 if (idx % 2 == 1 and 1 <= idx <= 6) else 0.0)
                for j, vt in enumerate((-1.0, -0.5, 0.0, 0.5, 1.0)):
                    av = abs(vt)
                    cup = AGAVE_CUP * w * (av ** 1.7 - 0.35)
                    Va.append(p + s_ax * (vt * w * (serr if av > 0.9 else 1.0)) + q_v * cup)
                    col = mix(a0, a1, u ** 0.85 * 0.80 + 0.18 * av)
                    if av > 0.9 and idx < len(us) - 1:
                        col = mix(col, marg, 0.45)
                    if u > 0.82:
                        col = mix(col, spine, float(ss(0.82, 1.0, u)))
                    Sa.append(col * (0.94 + 0.08 * av))
                if idx < len(us) - 1:
                    p = p + t_v * ll * (us[idx + 1] - u)
            Fa = [[idx * 5 + j, idx * 5 + j + 1, (idx + 1) * 5 + j + 1, (idx + 1) * 5 + j] for idx in range(len(us) - 1) for j in range(4)]
            m.add((np.array(Va), Fa), (1, 1, 1), LEAF, shade=np.array(Sa), angle=80)
    return m

def potted(kind):
    m = Model()
    if kind == 'potflower': pot(m, .19, .120, .080, round_=True); return bush(31, .30, .21, .30, 0, 11, .092, .021, 7, m=m, y0=.160, bare=0, pr=.044, skirt=9)
    if kind == 'potshrub': pot(m); return bush(32, .29, .21, .29, 0, 11, .098, .023, 0, m=m, y0=.145, bare=0, skirt=9, cols=('#2f7f35', '#4f9d36', '#86bd3c'))
    if kind == 'potpalm': pot(m, .19, .125, .080); return fern(33, (9, 7), .34, m, .165, (DEEP, MID, LIME), pairs=15, brown_p=0.10)
    if kind == 'urnflower':
        pot(m, .24, .155, .095, CREAM, True); q = rng(34); bush(35, .36, .27, .36, 0, 12, .085, .021, 0, m=m, y0=.21, bare=0, leaves=(5, 4, 0)); ga = 2.39996
        for i in range(40):
            f = (i + .5) / 40; ph = math.acos(1 - f * 1.25); a = i * ga; o = np.array([math.sin(ph) * math.cos(a), math.cos(ph), math.sin(ph) * math.sin(a)]); bract(m, np.array([o[0] * .185, .34 + o[1] * .135, o[2] * .185]), unit(o + [0, .3, 0]), q.uniform(.050, .062), q, (1, 1, 1), 4)
        return m

MODELS = {
    'palm': lambda: palm(3, 1.34, .34, .115, .058, .84, 13),
    'palm2': lambda: palm(8, .86, -.12, .100, .053, .70, 11, 9, 2),
    'palm3': lambda: palm(14, 1.12, .20, .106, .055, .78, 12, 11, 2),
    'shrub': lambda: bush(1, .42, .33, .38, 5, 13),
    'shrub2': lambda: bush(2, .34, .25, .32, 4, 10, .112, .024, cols=('#3a8a34', '#74b43a', '#b4d64a')),
    'oleander': lambda: bush(4, .44, .36, .40, 5, 14, flowers=5, cluster=3, buds=3, pr=.044),
    'flowerbush': lambda: bush(6, .46, .31, .42, 5, 14, .122, .029, flowers=9, pr=.064),
    'fern': lambda: fern(9), 'agave': lambda: agave(10), 'tuft': lambda: tuft(12),
    'bougain': bougain, 'potflower': lambda: potted('potflower'), 'potshrub': lambda: potted('potshrub'), 'potpalm': lambda: potted('potpalm'), 'urnflower': lambda: potted('urnflower'),
}
