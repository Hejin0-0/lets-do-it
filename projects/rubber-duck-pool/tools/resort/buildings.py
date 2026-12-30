"""What is built: the walls and the colonnade (56, with the finished picture's gable), the pool house (37, its gable and door as
in the finished picture), the pier (53), the rowboat (28) and the lamps (43, 44, 45, 47), and the signpost to the other places. The walls and the pier are made
in the block's own coordinates from src/pool/layout.js; the rest about their own origins."""
from kit import *
import json, subprocess, os
_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
L = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import{P}from'./src/pool/layout.js';import{JETTY}from'./src/pool/island.js';import{COLONNADE,HOLES}from'./src/pool/scenery.js';console.log(JSON.stringify({TER:P.TER,PORCH:P.PORCH,HALF:P.HALF,FRONT:P.FRONT,COLS:P.COLS,WALL_L:P.WALL_L,WALL_B:P.WALL_B,SEA:P.SEA,J:JETTY,C:COLONNADE,HOLES}))"], cwd=_root, capture_output=True, text=True, check=True).stdout)
WALL, TRIM, TILE, BRONZE = '#f3dfc1', '#fbeed8', '#dd7a48', '#6b5042'

def column(m, x, z, y0, h):
    m.add(rbox(.205, .085, .205, .012, 2), lin(TRIM) * .93, PLASTER, (x, y0 + .0425, z))
    p = fillet([(0, .080), (.094, .080), (.099, .105), (.090, .125), (.080, .130), (.078, .150), (.084, .30 * h + .04), (.080, .55 * h), (.066, h - .150), (.066, h - .140), (.078, h - .130), (.078, h - .108), (.066, h - .098), (.068, h - .080), (.090, h - .045), (0, h - .045)], [0, .010, .010, .008, .006, .02, .15, .10, .02, .003, .006, .006, .003, .01, .01, 0], 2)
    m.add(lathe(p, 18), TRIM, PLASTER, (x, y0, z), angle=60); return m.add(rbox(.205, .048, .225, .010, 2), TRIM, PLASTER, (x, y0 + h - .022, z))

def keystone(m, at, s=1.0):
    o = [(-.050, -.075), (.050, -.075), (.078, .062), (0, .078), (-.078, .062)]; m.add(prism([(x * s, y * s) for x, y in o], .05 * s, .008, 2), TRIM, PLASTER, at)
    m.add(prism([(x * s * .80, y * s * .80) for x, y in o], .012 * s, .004, 1), lin(WALL) * .92, PLASTER, np.array(at) + [0, 0, .026 * s]); return duck(m, np.array(at) + [.002 * s, -.006 * s, .030 * s], None, .092 * s, .5, TRIM, TRIM, PLASTER, lin(WALL) * .6)

def architecture():
    m = Model(); H, y0, lint, zc = L['HALF'], L['PORCH'], L['C']['lintel'], L['C']['z']; xs = L['C']['xs']; T, wl, wb = L['TER'], L['WALL_L'], L['WALL_B']; spring = y0 + .82; r = (xs[1] - xs[0]) / 2 - .095; top = lint + .17; d = .24
    # the colonnade: columns, the arches cut from one wall, a rolled moulding round each and its keystone
    out = [(wl, top), (wl, y0 - .02), (xs[0] - .10, y0 - .02), (xs[0] - .10, spring)]
    for a, b in zip(xs, xs[1:]): c = (a + b) / 2; out += [(c - r, spring)] + ring(r, 18, c, spring + .015, math.pi, 0) + [(c + r, spring)]
    out += [(xs[-1] + .10, spring), (xs[-1] + .10, y0 - .02), (H, y0 - .02), (H, top)]
    m.add(plate(out, (), d, .012, .28), WALL, PLASTER, (0, 0, zc), angle=40)
    for x in xs: column(m, x, zc, y0, .82)
    for a, b in zip(xs, xs[1:]):
        c = (a + b) / 2
        for s in (1, -1): m.add(tube([(x, y, zc + s * (d / 2 + .002)) for x, y in ring(r + .034, 20, c, spring + .012, math.pi, 0)], .026, 8, flat=(1, .8), up=(0, 0, 1)), TRIM, PLASTER, angle=70)
        keystone(m, (c, spring + r + .072, zc + d / 2 + .012))
    # cornice, roof and the parapet's gable with its medal
    m.add(rbox(H - wl + .02, .045, d + .07, .014, 2, (24, 0, 0)), TRIM, PLASTER, ((H + wl) / 2, top + .012, zc)); m.add(rbox(H - wl + .04, .040, d + .13, .016, 2, (24, 0, 0)), '#e3a878', PLASTER, ((H + wl) / 2, top + .052, zc))
    m.add(rbox(2 * H, .10, zc + d / 2 + H - .02, .02, 2, (24, 0, 4)), TRIM, PLASTER, (0, top + .105, (zc + d / 2 - H) / 2))
    m.add(rbox(H - wl + .02, .085, .13, .022, 2, (24, 0, 0)), TRIM, PLASTER, ((H + wl) / 2, top + .180, zc + d / 2 - .05))
    g = [(-1.45, 0), (1.45, 0), (1.45, .13), (1.34, .15), (1.10, .16), (.93, .20), (.80, .30), (.62, .345), (.44, .355), (.36, .40), (.24, .475), (0, .505), (-.24, .475), (-.36, .40), (-.44, .355), (-.62, .345), (-.80, .30), (-.93, .20), (-1.10, .16), (-1.34, .15), (-1.45, .13)]
    base = top + .14; gz = zc + d / 2 - .05; sm = np.vstack([g[:3], smooth([(x, y, 0) for x, y in g[3:]], 3)[:, :2]]); m.add(plate(sm, (), .16, .018, .3), WALL, PLASTER, (0, base, gz)); m.add(tube([(x, base + y + .012, gz) for x, y in sm[3:]], .030, 8, flat=(3.0, 1), up=(0, 1, 0)), TRIM, PLASTER, angle=70)
    medal(m, (0, base + .245, gz + .082), None, .165, GOLD, '#fff3d6', PLASTIC, BRASS)
    # the back wall and the right end's, with a round window
    m.add(rbox(2 * H, top - y0 + .06, H + wb, .012, 1, (30, 5, 0)), WALL, PLASTER, (0, (top + y0) / 2, -(H - wb) / 2 if wb < 0 else 0))
    zz = (zc + d / 2 - H) / 2; ln = zc + d / 2 + H; m.add(plate([(-ln / 2, y0 - .02), (ln / 2, y0 - .02), (ln / 2, top), (-ln / 2, top)], [ring(.24, 24, 0, y0 + .75)], .16, .012, .3), WALL, PLASTER, (H - .08, 0, zz), rot(0, math.pi / 2)); m.add(torus(.255, .034, 30, 8, (1, 1)), TRIM, PLASTER, (H + .004, y0 + .75, zz), rot(0, 0, math.pi / 2), angle=80)
    # the left wall: thick, capped, round windows ringed with stone, a pier at its end
    f, th = L['FRONT'], .20; wt = T + 1.58; xw = wl - th / 2; ln = f - wb
    m.add(plate([(-f, T - .30), (-wb, T - .30), (-wb, wt), (-f, wt)], [ring(r_, 34 if r_ > .2 else 22, -z, y) for z, y, r_ in L['HOLES']], th, .010, .26), '#f6ecd9', PLASTER, (xw, 0, 0), rot(0, math.pi / 2), angle=40)
    for z, y, r_ in L['HOLES']:
        for s in (1, -1): m.add(torus(r_ + .018, .032, 34 if r_ > .2 else 22, 8, (1.15, .7)), TRIM, PLASTER, (xw + s * th / 2, y, z), rot(0, 0, math.pi / 2), angle=80)
        m.add(torus(r_ - .012, .012, 34 if r_ > .2 else 22, 6), '#9fb4b0', METAL, (xw, y, z), rot(0, 0, math.pi / 2), angle=80)
    m.add(rbox(th + .08, .075, ln + .02, .022, 2, (0, 0, 26)), TRIM, PLASTER, (xw - .01, wt + .030, (f + wb) / 2)); m.add(rbox(th + .02, wt - T + .42, .26, .018, 2, (0, 6, 0)), WALL, PLASTER, (xw - .01, (wt + T - .30) / 2 + .02, f - .10)); m.add(rbox(th + .10, .085, .36, .024, 2), TRIM, PLASTER, (xw - .015, wt + .085, f - .10))
    return m, dict(ground=False, reach=.55, strength=.7)

def tiles(m, at, R, w, l, cols, rows, color=TILE, seed=1):
    """Barrel tiles on a slope: w across, l from the eave (y 0) up along its y; its face looks along +z."""
    q = rng(seed); tone = q.uniform(.84, 1.14, (cols, rows)); warm = q.uniform(-.05, .07, (cols, rows)); n = 6; V, F, col = [], [], []; c0 = lin(color)
    for i in range(cols):
        for j in range(rows):
            b = len(V); y0, y1 = l * j / rows - (.012 if j else .03), l * (j + 1) / rows + .01; jog = q.uniform(-.003, .003)
            for y, lift, r in ((y0, .030, 1.0), (y0, .046, 1.04), (y1, .020, .90)):
                for k in range(n + 1): a = math.pi * k / n; hw = w / cols / 2 * 1.02 * r; V.append((-w / 2 + w * (i + .5) / cols - hw * math.cos(a) + jog, y, (lift - .030 if y == y0 and lift < .04 else lift) + math.sin(a) * w / cols * .42 * (0.75 if lift < .04 and y == y0 else 1)))
            for r in range(2):
                for k in range(n): F.append([b + r * (n + 1) + k, b + r * (n + 1) + k + 1, b + (r + 1) * (n + 1) + k + 1, b + (r + 1) * (n + 1) + k]); col.append(c0 * tone[i, j] * [1, 1 + warm[i, j], 1 + warm[i, j]])
    return m.add((np.array(V), F), col, PLASTER, at, R, angle=60)

def poolhouse(part='shell'):
    """The pool house in four parts: its shell (three walls and the roof), the front that the page takes away to look in,
    the door on its hinge (house-plan.js) and the left window's lit pane, there while nobody is near enough to see in."""
    from house import H as PLAN
    h, f, d, g = Model(), Model(), Model(), Model(); W, D, H, rise = 1.86, 1.34, 1.10, .56; hw, zf = W / 2, D / 2; y0 = .09; sl = math.atan2(rise, hw)
    h.add(rbox(W + .16, .10, D + .16, .022, 2), TRIM, PLASTER, (0, .05, 0)).add(rbox(.86, .060, .30, .018, 2), TRIM, PLASTER, (0, .03, zf + .20)).add(rbox(.66, .050, .20, .016, 2), TRIM, PLASTER, (0, .083, zf + .14))
    top = y0 + H; peak = top + rise; edge = lambda x: peak + .075 - rise / hw * math.sqrt(x * x + .012) + .055 * math.exp(-(x / .16) ** 2); front = [(-hw, y0), (hw, y0)] + [(x, edge(x) - .03) for x in np.linspace(hw, -hw, 17)]
    dw, dh = .225, .60; door = [(-dw, y0), (dw, y0), (dw, y0 + dh)] + ring(dw, 14, 0, y0 + dh, 0, math.pi)[1:-1] + [(-dw, y0 + dh)]; fr = front[:1] + [(-dw, y0)] + door[:1:-1] + [(dw, y0 + dh), (dw, y0)] + front[1:]
    fr = [front[0], (-dw, y0)] + door[::-1][:-2] + [(dw, y0)] + front[1:]
    f.add(plate(fr, (), .10, .010, .26), WALL, PLASTER, (0, 0, zf - .05), angle=40); h.add(plate(front, (), .10, .010, .3), WALL, PLASTER, (0, 0, -zf + .05), angle=40)
    for s in (1, -1): h.add(plate([(-zf + .02, y0), (zf - .02, y0), (zf - .02, top + .03), (-zf + .02, top + .03)], [ring(.20, 26, 0, y0 + .66)], .10, .008, .26), WALL, PLASTER, (s * (hw - .05), 0, 0), rot(0, math.pi / 2), angle=40)
    for s in (1, -1):   # its round windows
        x = s * (hw - .02); R = rot(0, 0, math.pi / 2); (h if s > 0 else g).add(cyl(.20, .012, 56, .002, 1), '#ffe9b8', LAMP, (x - s * .045, y0 + .66, 0), R); h.add(torus(.212, .036, 60, 9), TRIM, PLASTER, (x + s * .024, y0 + .66, 0), R, angle=80).add(torus(.176, .018, 60, 8), TEAL, PLASTIC, (x, y0 + .66, 0), R, angle=80)
        h.add(rbox(.024, .36, .022, .006), TEAL, PLASTIC, (x, y0 + .66, 0)).add(rbox(.024, .022, .36, .006), TEAL, PLASTIC, (x, y0 + .66, 0))
    for sx in (-1, 1):   # quoins
        for sz in (-1, 1):   # long and short in turn round the corner, a finger proud of both walls
            for i in range(6): a, b = (.165, .100) if i % 2 else (.100, .165); (f if sz > 0 else h).add(rbox(a, .150, b, .009, 2), lin(TRIM) * (.97 + .05 * ((i * 7 + sx + 2 * sz) % 3) / 2), PLASTER, (sx * (hw + .0085 - a / 2), y0 + .082 + i * .163, sz * (zf + .0085 - b / 2)))
        h.add(rbox(.020, .125, D - .10, .006, 1), lin(WALL) * .90, PLASTER, (sx * (hw - .003), y0 + .060, 0)); w = hw - dw - .075; f.add(rbox(w, .125, .020, .006, 1), lin(WALL) * .90, PLASTER, (sx * (dw + .065 + w / 2), y0 + .060, zf - .003))   # the walls' foot, a shade darker
    h.add(rbox(W - .10, .125, .020, .006, 1), lin(WALL) * .90, PLASTER, (0, y0 + .060, -zf + .003))
    # the door: planks in a stone arch, the duck on it
    n = 5
    for i in range(n):
        a, b = -dw + 2 * dw * i / n + .003, -dw + 2 * dw * (i + 1) / n - .003; yt = lambda x: y0 + dh + math.sqrt(max(0, dw * dw - x * x)); xs = np.linspace(a, b, 4); d.add(prism([(a, y0 + .01), (b, y0 + .01)] + [(x, yt(x) - .004) for x in xs[::-1]], .036, .005, 1), '#1f8f84', PLASTIC, (0, 0, zf - .045))
    path = [(-dw - .028, y0, 0), (-dw - .028, y0 + dh, 0)] + [(x, y, 0) for x, y in ring(dw + .028, 18, 0, y0 + dh, math.pi, 0)[1:-1]] + [(dw + .028, y0 + dh, 0), (dw + .028, y0, 0)]; f.add(bar([(x, y, zf + .012) for x, y, _ in path], .070, .056, .014, up=(0, 0, 1)), TRIM, PLASTER, angle=45)
    medal(d, (0, y0 + dh + .01, zf - .026), None, .098, GOLD, '#fff3d6', PLASTIC, BRASS)
    for z in (-.012, -.078): d.add(ball(.019, 12, 8), GOLD, BRASS, (.165, y0 + .34, zf + z), angle=100)
    for y in (.16, .56):   # its strap hinges, and the battens behind
        d.add(bar([(-dw + .006, y0 + y, zf - .024), (-dw + .11, y0 + y, zf - .024), (-dw + .20, y0 + y, zf - .024)], .030, .008, .003, up=(0, 0, 1)), GOLD, BRASS, angle=45).add(cyl(.012, .060, 12, .003), GOLD, BRASS, (-dw + .004, y0 + y - .030, zf - .026), angle=60).add(rbox(2 * dw - .05, .050, .018, .004, 2), '#1b7f75', PLASTIC, (0, y0 + y, zf - .070))
    # the roof: two slopes of tiles over boards, a ridge, the front's stone verge and its medal
    length = math.hypot(hw + .10, (hw + .10) * math.tan(sl)); dp = D + .12
    for s in (1, -1):
        up = np.array([-s * math.cos(sl), math.sin(sl), 0]); nn = np.array([s * math.sin(sl), math.cos(sl), 0]); ac = np.cross(up, nn); R = np.stack([ac, up, nn], 1); e = np.array([s * (hw + .10), top - .10 * math.tan(sl) + .035, -.02])
        h.add(rbox(dp, length, .045, .012, 1, (4, 3, 0)), TRIM, PLASTER, e + up * length / 2 - nn * .012, R); tiles(h, e + nn * .012, R, dp - .02, length - .015, 11, 7, seed=5 + s)
    for i in range(9): z = -dp / 2 + (dp - .07) * (i + .5) / 9 - .02; h.add(tube([(0, peak + .052, z - .078), (0, peak + .058, z + .078)], [.052, .062], 10, flat=(1, .9)), lin(TILE) * (1.05 - .1 * (i % 2)), PLASTER, angle=60)
    verge = [(x, edge(x), 0) for x in np.linspace(-hw - .13, hw + .13, 41)]; f.add(bar([(x, y + .012, zf + .015) for x, y, _ in verge], .15, .085, .022, up=(0, 1, 0)), TRIM, PLASTER, angle=45)
    h.add(bar([(x, y + .006, -zf - .030) for x, y, _ in verge], .085, .070, .020, up=(0, 1, 0)), TRIM, PLASTER, angle=45)   # the back's
    for z in (-dp / 2 - .020, dp / 2 - .055): h.add(ball(.062, 14, 9, .95), lin(TILE) * 1.02, PLASTER, (0, peak + .054, z), angle=80)   # the ridge closed at both its ends
    medal(f, (0, peak - .085, zf + .012), None, .120, GOLD, '#fff3d6', PLASTIC, BRASS)
    # the awning on its brass arms
    aw, yh, out_ = .46, y0 + dh + .455, .30; ns = 9
    def an(u, v): x = (u * 2 - 1) * aw * (1 + .06 * v); return (x, yh - .165 * v ** 1.25 - .012 * math.sin(math.pi * v), zf + .03 + out_ * v)
    V, F = slab(lambda u, v: an(u, v), ns * 2, 6, .012); S = [int(np.clip((np.mean(V[f], 0)[0] / (aw * 1.04) * .5 + .5) * ns, 0, ns - 1)) % 2 for f in F]; f.add((V, F), [CREAM if q else TEAL for q in S], CLOTH, angle=60)
    def val(u, v): x, y, z = an(u, 1); return (x, y - v * (.060 + .016 * abs(math.sin(u * ns * math.pi))), z + .004 * math.sin(v * 3))
    V, F = slab(val, ns * 4, 2, .010); S = [int(np.clip((np.mean(V[f], 0)[0] / (aw * 1.06) * .5 + .5) * ns, 0, ns - 1)) % 2 for f in F]; f.add((V, F), [CREAM if q else TEAL for q in S], CLOTH, angle=60)
    for s in (1, -1): f.add(tube(smooth([(s * aw * 1.0, yh - .27, zf + .01), (s * aw * 1.0, yh - .24, zf + .14), (s * aw * 1.03, yh - .175, zf + out_)], 5), .011, 7), GOLD, BRASS, angle=80).add(cyl(.032, .016, 14, .004), GOLD, BRASS, (s * aw, yh - .27, zf - .002), rot(math.pi / 2))
    if part == 'door': (hx, hz) = PLAN["door"]["hinge"]; return Model().join(d, (-hx, 0, -hz)), dict(ground=False, reach=.06, strength=.5)
    if part == 'pane': return g, dict(ground=False, strength=0)
    return dict(shell=h, front=f)[part], dict(ground=.0, reach=.5, strength=.75)

def lamp_glass(m, at, w, h): return m.add(rbox(w, h, w, .008, 1), '#fff0cc', LAMP, at)
def pyramid(m, at, prof, color, kind): return m.add(lathe(prof, 4, start=math.pi / 4), color, kind, at, angle=30)

def lantern():   # 45
    m = Model(); m.add(rbox(.114, .062, .114, .014, 2), BRONZE, CAST, (0, .031, 0)).add(rbox(.117, .007, .117, .003), GOLD, BRASS, (0, .012, 0)).add(rbox(.080, .034, .080, .010, 2), BRONZE, CAST, (0, .076, 0)).add(rbox(.083, .006, .083, .003), GOLD, BRASS, (0, .066, 0))
    m.add(rbox(.046, .36, .046, .011, 2), BRONZE, CAST, (0, .27, 0)).add(rbox(.088, .024, .088, .008, 2), BRONZE, CAST, (0, .452, 0)).add(rbox(.092, .006, .092, .003), GOLD, BRASS, (0, .468, 0)).add(rbox(.158, .028, .158, .009, 2), BRONZE, CAST, (0, .484, 0))
    lamp_glass(m, (0, .560, 0), .114, .128)
    for x in (-1, 1):
        for z in (-1, 1): m.add(rbox(.024, .134, .024, .006), BRONZE, CAST, (x * .059, .560, z * .059))
    m.add(rbox(.150, .018, .150, .006), BRONZE, CAST, (0, .628, 0)); q = 2 ** .5; pyramid(m, (0, .632, 0), fillet([(0, 0), (.098 * q, 0), (.102 * q, .012), (.030 * q, .062), (0, .068)], [0, .004, .004, .01, 0], 2), BRONZE, CAST)
    for x in (-1, 1):
        for z in (-1, 1): m.add(tube([(x * .100, .646, z * .100), (x * .028, .697, z * .028)], .0055, 5), GOLD, BRASS, angle=80)
    m.add(cyl(.020, .014, 12, .004), GOLD, BRASS, (0, .694, 0)).add(ball(.0215, 14, 9), GOLD, BRASS, (0, .722, 0), angle=100)
    for a in (0, math.pi / 2): duck(m, rot(0, a) @ np.array([.002, .036, .057]), rot(0, a), .036, .4, GOLD, GOLD, BRASS, GOLD)
    return m, dict(ground=.0, reach=.12)

def hanglamp():   # 43; hung from its ring at the origin
    m = Model()
    for i in range(3): m.add(torus(.015, .0045, 18, 7, (1, 1)), BRONZE, CAST, (0, -.016 - i * .023, 0), rot(math.pi / 2, 0 if i % 2 else math.pi / 2), angle=100)
    m.add(ball(.021, 18, 11), BRONZE, CAST, (0, -.082, 0), angle=100).add(cyl(.020, .008, 18, .003), GOLD, BRASS, (0, -.106, 0)); y0, hs = -.205, .105
    sq = lambda a, r: (r / max(abs(math.cos(a)), abs(math.sin(a))) if r > .03 else r) * (.93 + .07 * abs(math.sin(2 * a)))   # square at the eaves, round at the top
    def roof(u, v): a = u * TAU; r = mix(.106, .017, v ** .62); return (sq(a, r) * math.cos(a), y0 + hs * v + .007 * (1 - v) ** 3 * abs(math.cos(2 * a)), sq(a, r) * math.sin(a))
    m.add(grid(roof, 48, 8, True), BRONZE, CAST, angle=50); m.add(tube([roof(i / 48, 0) for i in range(49)], .0052, 6, cap=False), GOLD, BRASS, angle=100); m.add(rbox(.150, .012, .150, .004), BRONZE, CAST, (0, y0 - .002, 0))
    lamp_glass(m, (0, -.285, 0), .116, .150)
    for x in (-1, 1):
        for z in (-1, 1): m.add(rbox(.020, .156, .020, .005, 2), BRONZE, CAST, (x * .060, -.285, z * .060))
    m.add(rbox(.154, .036, .154, .010, 2), BRONZE, CAST, (0, -.376, 0)).add(rbox(.132, .012, .132, .004), BRONZE, CAST, (0, -.355, 0))
    for a in (0, math.pi / 2, math.pi, -math.pi / 2):
        duck(m, rot(0, a) @ np.array([0, -.375, .077]), rot(0, a), .026, .4, GOLD, GOLD, BRASS, GOLD); [m.add(rbox(.032, .0030, .003, .001), GOLD, BRASS, rot(0, a) @ np.array([s * .042, -.376, .0772]), rot(0, a)) for s in (-1, 1)]
    return m, dict(ground=False, reach=.12)

def sconce():   # 47; its wall is x = 0, it reaches out along +x
    m = Model(); Rw = rot(0, math.pi / 2); pl = [(x, y) for x, y in ring(.040, 8, 0, .050, 0, math.pi)] + [(x, y) for x, y in ring(.040, 8, 0, -.050, math.pi, TAU)]
    m.add(prism(pl, .020, .005, 2), BRONZE, CAST, (.010, .075, 0), Rw); m.add(tube([(.021, .075 + y, -x) for x, y in pl + pl[:1]], .0042, 5, cap=False), GOLD, BRASS, angle=100); duck(m, (.020, .040, 0), Rw, .036, .4, GOLD, GOLD, BRASS, GOLD); m.add(cyl(.020, .014, 14, .004), GOLD, BRASS, (.018, .085, 0), rot(0, 0, -math.pi / 2))
    m.add(tube(smooth([(.024, .085, 0), (.040, .115, 0), (.066, .160, 0), (.094, .165, 0), (.110, .138, 0)], 4), .0095, 8), BRONZE, CAST, angle=100).add(ball(.015, 12, 8, .8), GOLD, BRASS, (.110, .134, 0), angle=100); q = 2 ** .5; c = np.array([.110, 0, 0])
    pyramid(m, c + [0, .088, 0], fillet([(0, 0), (.066 * q, -.002), (.070 * q, .006), (.034 * q, .028), (.014 * q, .042), (0, .044)], [0, .003, .003, .01, .004, 0], 2), BRONZE, CAST)
    m.add(lathe([(0, 0), (.040 * q, 0), (.055 * q, .088), (0, .088)], 4, start=math.pi / 4), '#fff0cc', LAMP, c, angle=30)
    for x in (-1, 1):
        for z in (-1, 1): m.add(tube([(.110 + x * .040, 0, z * .040), (.110 + x * .056, .090, z * .056)], .0062, 6), BRONZE, CAST, angle=80)
    e = .070; m.add(bar([(.110 - e, .093, -e), (.110 + e, .093, -e), (.110 + e, .093, e), (.110 - e, .093, e), (.110 - e, .093, -e)], .008, .008, .003), GOLD, BRASS, angle=40); m.add(rbox(.090, .010, .090, .004), BRONZE, CAST, c)
    pyramid(m, c + [0, -.028, 0], [(0, 0), (.016 * q, .004), (.042 * q, .026), (0, .026)], BRONZE, CAST); m.add(ball(.0095, 10, 7), GOLD, BRASS, c + [0, -.034, 0], angle=100); return m, dict(ground=False, reach=.1)

def torch():   # 44
    m = Model(); P = []
    for i in range(6): y = .72 * i / 6; P += [(.0215, y + .004), (.0195, y + .02), (.0195, y + .105), (.0215, y + .118)]
    m.add(lathe([(0, 0)] + P + [(0, .725)], 12), '#e0a83e', PLASTIC, angle=60)
    for i in range(1, 6): m.add(torus(.0215, .0035, 12, 5), '#b97c2a', PLASTIC, (0, .72 * i / 6, 0), angle=100)
    m.add(lathe(fillet([(0, .70), (.029, .70), (.036, .758), (0, .758)], [0, .004, .004, 0], 2), 18), CREAM, PLASTIC); duck(m, (0, .728, .0325), None, .030, .5, '#c98a3a', '#c98a3a', PLASTIC, '#8a5a24')
    r = lambda t: .035 + .022 * t ** .7; y = lambda t: .755 + .105 * t; m.add(lathe([(r(t) * .93, y(t)) for t in np.linspace(0, 1, 5)] + [(r(1) * .8, y(1) - .01), (0, y(1) - .03)], 18), '#a8703a', PLASTIC, angle=70)
    for s in (1, -1):   # the weave
        for i in range(9): a0 = TAU * i / 9; m.add(tube([((r(t) + .0015 + .002 * math.sin(t * 9 + i * 2 + s)) * math.cos(a0 + s * t * 1.5), y(t), (r(t) + .0015 + .002 * math.sin(t * 9 + i * 2 + s)) * math.sin(a0 + s * t * 1.5)) for t in np.linspace(0, 1, 7)], .0072, 4, cap=False, flat=(1, .35), up=(math.cos(a0 + s * .7), 0, math.sin(a0 + s * .7))), '#ecc684' if s > 0 else '#deb06a', PLASTIC, angle=70)
    m.add(torus(.058, .0065, 22, 7), '#dba657', PLASTIC, (0, .862, 0), angle=100)
    m.add(lathe([(.0045, .845), (.004, .868), (0, .870)], 8), '#3a2c22', PLASTIC); return m, dict(ground=.0, reach=.1)

def signpost():
    """A driftwood post with an arm to each place (ARMS, as src/pool/title.js has them for the hand): a painted board pointing its
    way, a cream line round it, its name in raised cream strokes (kit.py word), two brass nails; a duck on top."""
    m = Model(); q = rng(5); H = 1.12
    path = smooth([(0, -.06, 0), (.006, .25, .002), (-.005, .62, -.003), (.004, .92, .002), (0, H, 0)], 6); R = np.interp(path[:, 1], [-.06, 0, H], [.046, .043, .034])
    m.add(tube(path, R, 18), HONEY, WOOD, angle=80, shade=lambda P: .90 + .16 * ss(0, .5, P[:, 1])); m.add(lathe(fillet([(0, 0), (.041, 0), (.043, .016), (.030, .026), (0, .028)], [0, .005, .006, .006, 0], 2), 20), HONEY2, WOOD, (0, H - .004, 0))
    ropes(m, (0, .300, 0), .041, .0085, 5); m.add(tube(smooth([(.030, .305, .036), (.040, .270, .046), (.032, .232, .050), (.040, .200, .044)], 5), .0065, 6), CREAM, CLOTH, angle=100)
    for i in range(9): a = TAU * i / 9 + q.uniform(-.2, .2); s = q.uniform(.020, .036); m.add(ball(1, 8, 5, .62), ['#d8c8b0', '#c9b79d', '#e6d9c4'][i % 3], STONE, (math.cos(a) * .062, .004, math.sin(a) * .062), rot(0, a), scale=s, angle=70)
    duck(m, (0, H + .056, .012), None, .115, .95)
    for name, y, w, way, color, yaw, tilt in ARMS:
        h, tip, t = .162, .078, .030; A = Model(); shape = lambda k: [(-w / 2 + k, -h / 2 + k), (w / 2 - tip - k * .4, -h / 2 + k), (w / 2 - k * 1.45, 0), (w / 2 - tip - k * .4, h / 2 - k), (-w / 2 + k, h / 2 - k), (-w / 2 + .024 + k, 0)]
        turn = lambda o: [(way * x, y) for x, y in o]
        A.add(prism(turn(shape(0)), t, .007, 3), color, WOODX, angle=40)
        o = [(x, y, 0) for x, y in turn(shape(.0135))]; mid = tuple((np.array(o[0]) + o[1]) / 2); A.add(tube(fillet([mid, *o[1:], o[0], mid], .006, 2), .0028, 6, cap=False, flat=(1, .6), up=(0, 0, 1)), CREAM, PLASTIC, (0, 0, t / 2 + .0002), angle=100)
        word(A, name, w - tip - .072, .092, (-way * (tip * .5 - .016), 0, t / 2 + .0006))
        for s in (-1, 1): A.add(ball(.0066, 10, 6, .6), GOLD, BRASS, (way * -(w / 2 - .30 * w), s * .056, t / 2 + .001), rot(math.pi / 2), angle=100)
        m.join(A, (way * (w / 2 - .30 * w), y, .048), rot(0, yaw, tilt))
    return m, dict(ground=.0, reach=.12)
# name, how high, how wide, which way it points (1 right), its paint, turned, tilted
ARMS = [('The Pool', .955, .70, 1, '#2f9a94', -.06, .020), ('The Sanctuary', .765, .92, -1, '#cf5a3c', .05, -.015), ('After Hours', .575, .84, 1, '#2c4f78', .04, .012)]

def uplight():   # flush with the paving
    m = Model(); return m.add(lathe(fillet([(0, 0), (.040, 0), (.040, .010), (.028, .012), (0, .009)], [0, .003, .003, .002, 0], 2), 24), TRIM, PLASTER).add(cyl(.026, .004, 20, .001), '#fff0cc', LAMP, (0, .010, 0)), dict(ground=.0, reach=.08)

def post(m, x, z, y0, y1, s=1.0, color=HONEY):
    m.add(cyl(.056 * s, y1 - y0 - .05, 24, .006, 1, .054 * s), color, WOOD, (x, y0, z)); m.add(lathe(fillet([(0, 0), (.062 * s, 0), (.066 * s, .030), (.060 * s, .060), (0, .082)], [0, .006, .02, .03, 0], 3), 26), CREAM, PLASTIC, (x, y1 - .062, z), angle=80); m.add(torus(.0635 * s, .009, 26, 7, (.6, 1.3)), TEAL, PLASTIC, (x, y1 - .038, z), angle=100)
    return ropes(m, (x, y1 - .125, z), .055 * s, .0085, 3)

def swag(m, a, b, sag, r=.0085, n=12):
    a, b = np.array(a, float), np.array(b, float); return m.add(tube([a + (b - a) * t - np.array([0, sag * 4 * t * (1 - t), 0]) for t in np.linspace(0, 1, n + 1)], r, 6), CREAM, CLOTH, angle=100)

def pier():   # 53, as long as the block's jetty; its steps down from the bank
    HONEY, HONEY2 = '#c4946a', '#a0744e'; m = Model(); J = L['J']; x0, x1, z, y = J['x0'], J['x1'], J['z'], J['y']; hw = .45; q = rng(3); floor = -.55; a = x0 + .56; tone = lambda: lin(HONEY) * q.uniform(.78, 1.14) * np.array([1, q.uniform(.95, 1.05), q.uniform(.84, 1.14)])
    n = int(round((x1 - a) / .165))
    for i in range(n):
        w = (x1 - a) / n; m.add(rbox(w - .008, .040, hw * 2 + q.uniform(-.012, .012), .008, 1), tone(), WOODZ, (a + w * (i + .5), y - .020 + q.uniform(-.002, .002), z), rot(0, q.uniform(-.006, .006)))
        for s in (-1, 1): m.add(ball(.0085, 6, 3, .5), '#8c7a68', METAL, (a + w * (i + .5), y + .001, z + s * (hw - .055)), angle=100)
    for s in (-1, 1): beam(m, (a - .02, y - .085, z + s * (hw - .06)), (x1 - .01, y - .085, z + s * (hw - .06)), .055, .085, HONEY2, cuts=8)
    beam(m, (x1 - .012, y - .065, z - hw - .01), (x1 - .012, y - .065, z + hw + .01), .045, .12, HONEY)
    nb = 3; px = [a + .06 + (x1 - a - .10) * i / nb for i in range(nb + 1)]
    for i, x in enumerate(px):
        for s in (-1, 1): post(m, x, z + s * (hw + .045), floor, y + .30, 1, HONEY)
        beam(m, (x, y - .16, z - hw), (x, y - .16, z + hw), .06, .07, HONEY2)
        for s in (-1, 1): m.add(bar(smooth([(x, y - .34, z + s * (hw + .01)), (x, y - .23, z + s * (hw - .06)), (x, y - .17, z + s * (hw - .20))], 3), .045, .045, up=(1, 0, 0)), HONEY2, WOOD, angle=40)
    for a_, b_ in zip(px, px[1:]):
        for s in (-1, 1): swag(m, (a_ + .058, y + .19, z + s * (hw + .045)), (b_ - .058, y + .19, z + s * (hw + .045)), .085)
    medal(m, (x1 + .016, y - .066, z), rot(0, math.pi / 2), .082, GOLD, '#fff3d6', PLASTIC, BRASS)
    tx, tz = px[-1], z + hw + .045 + .062; m.add(rbox(.062, .46, .012, .003, 1), '#efe9da', PLASTIC, (tx, .89, tz)); [m.add(ball(.0048, 8, 4, .5), '#8c7a68', METAL, (tx, yy, tz + .006), rot(math.pi / 2), angle=100) for yy in (.675, 1.105)]   # the tide staff on its last pile: a bar every ten centimetres
    for i in range(8): m.add(rbox(.030 if i % 2 else .020, .012, .0016, .0004, 1), '#22262b' if i % 2 else '#b5322a', PLASTIC, (tx - (.015 if i % 2 else .020), .72 + .05 * i, tz + .0064))
    for i in range(4): word(m, str(i + 1), .022, .036, (tx + .016, .77 + .10 * i, tz + .0062), None, '#22262b', PLASTIC, .12)
    for i in range(4):   # the steps: from the bank (x0) down onto the deck
        t = (3 - i) / 4; m.add(rbox(.158, .040, .84, .009, 1), tone(), WOODZ, (x0 + .075 + i * .145, y + .02 + .285 * t, z)); m.add(rbox(.030, .070, .82, .006), HONEY2, WOODZ, (x0 + .140 + i * .145, y - .025 + .285 * t, z))
    for s in (-1, 1): beam(m, (x0 - .02, y + .235, z + s * .435), (a + .03, y - .035, z + s * .435), .045, .11, HONEY); post(m, x0 + .02, z + s * .47, y - .80, y + .56, .85, HONEY); m.add(rbox(.170, .10, .170, .022, 2), '#d9c9ab', PLASTER, (x0 + .02, y + (.315 if s < 0 else .215), z + s * .47))   # each on a stone set in the bank
    for s in (-1, 1): swag(m, (x0 + .068, y + .46, z + s * .474), (px[0] - .05, y + .20, z + s * .49), .05)
    # the ladder at the end's side and two cleats
    for dz in (-.10, .10): m.add(tube(fillet([(x1 - .25 + dz * 1.2, y - .02, z - hw + .10), (x1 - .25 + dz * 1.2, y + .16, z - hw + .06), (x1 - .25 + dz * 1.2, y + .16, z - hw - .045), (x1 - .25 + dz * 1.2, y - .50, z - hw - .045)], .06, 5), .012, 8), '#c9ced2', METAL, angle=80)
    for i in range(4): beam(m, (x1 - .37, y - .09 - i * .11, z - hw - .045), (x1 - .13, y - .09 - i * .11, z - hw - .045), .045, .018, HONEY)
    for x in (x1 - .42, a + 1.6): m.add(rbox(.13, .010, .042, .004), '#aeb4b8', METAL, (x, y + .005, z + hw - .10)).add(tube(smooth([(x - .075, y + .050, z + hw - .10), (x - .03, y + .044, z + hw - .10), (x + .03, y + .044, z + hw - .10), (x + .075, y + .050, z + hw - .10)], 3), .0125, 8), '#aeb4b8', METAL, angle=80); [m.add(cyl(.012, .040, 8, .002), '#aeb4b8', METAL, (x + s * .028, y + .006, z + hw - .10)) for s in (-1, 1)]
    c = np.array([x1 - .42, y + .034, z + hw - .10])   # the boat's line made fast round the end's cleat
    for k in (-1, 0, 1): m.add(torus(.034, .0085, 16, 7), CREAM, CLOTH, c + [.012 * k, .004 * abs(k), 0], rot(0, .55 * (k or .1) * 1.6, 0) @ rot(math.pi / 2) @ np.diag([1.7, 1, .62]), angle=100)
    return m, dict(ground=False, reach=.25, strength=.75)

def mooring():   # the line from the jetty's cleat to the boat's stem: one unit long along +x, hanging between (props.js stretches it)
    return Model().add(tube([(t, -.36 * t * (1 - t), 0) for t in np.linspace(0, 1, 15)], .0088, 7), CREAM, CLOTH, angle=100), dict(ground=False, strength=0)

def boat():   # 28; its bow along +x, the waterline at y = 0
    m = Model(); xs, xb = -.49, .60; nu, nv = 26, 12
    def sec(u):   # along the hull: half beam, gunwale height, keel height
        u = min(1, max(0, u)); b = .245 * max(0, 1 - max(0, (u - .42) / .58) ** 2.3) ** .8 * (.76 + .24 * min(1, u / .35) ** .7); return max(b, .004), .195 + .075 * abs(u - .42) ** 1.8 / .35, -.040 + .075 * max(0, (u - .72) / .28) ** 2
    def hull(k):
        def f(u, v):
            b, t, d = sec(u); s = v * 2 - 1; a = abs(s) ** 1.0; w = 1 - (1 - min(1, a)) ** 2.4; y = d + k * .5 + (t - d - k * .5) * a ** 1.7; return (xs + (xb - xs) * u + (.045 * a if u > .9 else 0) * (u - .9) * 10 + k * (0 if u > .5 else 1) * .6, y, math.copysign((b - k) * w, s) if b > k else 0)
        return f
    V, F = grid(hull(0), nu, nv * 2)
    m.add((V, F), [[TEAL, TEAL, TEAL, TEAL, TEAL, TEAL, TEAL, CREAM, TEAL, CREAM, CREAM, CREAM][int(abs((k % (nv * 2) + .5) / nv - 1) * nv)] for k in range(len(F))], PLASTIC, angle=60); Vi, Fi = grid(hull(.020), nu, nv * 2); m.add((Vi, [f[::-1] for f in Fi]), HONEY2, WOODX, angle=60)
    for s in (-1, 1):   # gunwale, rubbing strake
        G = np.array([hull(.006)(u, .5 + s * .5) for u in np.linspace(0, 1, 22)]); m.add(bar(G + [0, .008, 0], .036, .026, .009), HONEY, WOODX, angle=45)
        K = np.array([hull(-.008)(u, .5 + s * .425) for u in np.linspace(.0, .97, 18)]); m.add(tube(K, .0075, 6), CREAM, PLASTIC, angle=100)
    b, t, d = sec(0); tr = [(0, d + .01)] + [(((b) * (1 - (1 - a) ** 2.4)), d + (t - d) * a ** 1.7) for a in np.linspace(.2, 1, 6)]; tr = tr + [(-x, y) for x, y in tr[:0:-1]]; m.add(prism([(x, y) for x, y in tr], .030, .006, 1), CREAM, PLASTIC, (xs + .004, 0, 0), rot(0, math.pi / 2)); m.add(bar([(xs, t + .012, z) for z in np.linspace(-b, b, 5)], .040, .030, .009), CREAM, PLASTIC, angle=45)
    m.add(bar(smooth([(.27, -.040, 0), (.47, -.022, 0), (.585, .035, 0), (.632, .15, 0), (.640, .285, 0)], 4), .040, .046, .012, up=(0, 0, 1)), CREAM, PLASTIC, angle=45); m.add(rbox(.085, .034, .060, .012, 2), CREAM, PLASTIC, (.622, .292, 0))
    m.add(bar([(xs + .05, -.044, 0), (0, -.048, 0), (.30, -.042, 0)], .024, .024, .006), TEAL, PLASTIC, angle=45)
    fl = lambda x: sec((x - xs) / (xb - xs))
    for i in range(5): z = (i - 2) * .058; m.add(rbox(.74, .012, .052, .004, 1, (3, 0, 0)), lin(HONEY) * (1 - .06 * (i % 2)), WOODX, (-.03, .016 + .010 * abs(i - 2), z))
    for x, wd in ((-.33, .115), (.03, .095), (.33, .095)): b, t, d = fl(x + wd / 2 * (1 if x > 0 else -1)); b = b * (1 - (1 - ((.125 - d) / (t - d)) ** .588) ** 2.4) - .006; m.add(rbox(wd, .022, b * 2, .007, 2), HONEY, WOODZ, (x, .135, 0)); [m.add(rbox(.020, .10, .020, .004), HONEY2, WOOD, (x, .085, s * b * .5)) for s in (-1, 1)]
    for s in (-1, 1):   # oarlocks (the oars are a model of their own), a rope along the side, the duck at the bow
        for x in (-.12, .13): b, t, _ = fl(x); m.add(torus(.015, .0042, 12, 5), GOLD, BRASS, (x, t + .036, s * (b - .004)), rot(math.pi / 2), angle=100).add(rbox(.034, .010, .022, .003), CREAM, PLASTIC, (x, t + .021, s * (b - .004)))
        hang = [-.38, -.14, .10, .33]; at = [np.array([x, fl(x)[1] - .022, s * (fl(x)[0] + .010)]) for x in hang]
        for p in at: m.add(torus(.010, .0036, 10, 5), GOLD, BRASS, p, rot(math.pi / 2), angle=100)
        for p, q in zip(at, at[1:]): m.add(tube([p + (q - p) * t + np.array([0, -.052 * 4 * t * (1 - t), s * .006 * 4 * t * (1 - t)]) for t in np.linspace(0, 1, 9)], .0062, 6), CREAM, CLOTH, angle=100)
        u = .93; b, t, d = sec(u); p = np.array(hull(-.004)(u, .5 + s * .42)); nrm = unit([.75, .12, s * .66]); zc = nrm; xc = unit(np.cross([0, 1, 0], zc)); R = np.stack([xc, np.cross(zc, xc), zc], 1); duck(m, p + nrm * .002, R if s > 0 else R @ rot(0, 0, 0), .078, .5, GOLD, '#ee8a2c', PLASTIC)
    word(m, 'Homeward', .235, .050, (xs - .0112, .150, 0), rot(0, -math.pi / 2), '#1f7f78', PLASTIC, .12)   # its name on the stern
    return m, dict(ground=False, reach=.2, strength=.75)
def boat_oar():   # one oar of the boat, its oarlock at the origin, its blade out along +z (props.js lays it in the boat or rows with it)
    m = Model(); m.add(tube([(0, 0, -.150), (0, 0, .46)], .0095, 8), HONEY, WOODZ, angle=80); m.add(tube([(0, 0, -.158), (0, 0, -.075)], .0118, 8), HONEY2, WOODZ, angle=80)
    m.add(torus(.0125, .0042, 14, 6), CREAM, CLOTH, (0, 0, .012), rot(math.pi / 2), angle=100).add(torus(.0125, .0042, 14, 6), CREAM, CLOTH, (0, 0, -.012), rot(math.pi / 2), angle=100)   # leathered where it rests
    m.add(rbox(.058, .010, .17, .004, 1), CREAM, PLASTIC, (0, 0, .500)); [m.add(rbox(.0592, .0115, .020, .004), TEAL, PLASTIC, (0, 0, z)) for z in (.455, .548)]
    return m, dict(ground=False, reach=.1, strength=.4)
MODELS = dict(architecture=architecture, poolhouse=poolhouse, poolhouse_front=lambda: poolhouse('front'), poolhouse_door=lambda: poolhouse('door'), poolhouse_pane=lambda: poolhouse('pane'), lantern=lantern, hanglamp=hanglamp, sconce=sconce, torch=torch, uplight=uplight, signpost=signpost, pier=pier, boat=boat, boat_oar=boat_oar, mooring=mooring)
