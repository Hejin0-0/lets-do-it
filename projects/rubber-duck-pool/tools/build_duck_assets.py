# The fifteen ducks of the pool, from their models (assets/02_models/ducks/*.glb, or the folder in DUCKS; read, never
# written). Each design keeps its own shape and its own pictures: turned into the pool's space (beak along +x, y up,
# standing on y = 0, the body 0.175 tall), its small and hidden parts cut down, its stuffs told apart by a kind a vertex.
# Run with npm run assets:ducks (Blender 5: blender -b --factory-startup -P tools/build_duck_assets.py).
# Writes public/flock/flock.bin (vertices of 28 bytes: position 3 x f32; normal 3 x i16 and the kind; uv 2 x u16; colour
# and roughness 4 x u8; then u32 indices; of each the solid parts' first, then the see-through ones'), src/pool/duck-shape.js (each design's index ranges, the physics spheres, the
# head for hats), and into DUCK_TMP_DIR two pictures a design for tools/build-ducks.mjs to pack: <id>.png (colour, with
# (1 + metal) / 2 in its alpha) and <id>-skin.png (the normal's x and y, y down the picture, and the roughness).
import os
import sys
import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.environ.get('DUCKS') or os.path.join(ROOT, 'assets', '02_models', 'ducks')
OUT = os.path.join(ROOT, 'public', 'flock')
TMP = os.environ['DUCK_TMP_DIR']
SHAPE = os.path.join(ROOT, 'src', 'pool', 'duck-shape.js')
TALL, PX = 0.175, 1024
SMALLER = {'08-snorkel_diver': 0.9}   # its ring stands out past the body: a little smaller, it keeps off the walls

SKIN, PLAIN, METAL, CANDY, GLINT, SHELL, LIQUID, JELLY = 0, 1, 2, 3, 4, 10, 11, 12   # from SHELL on: see-through, drawn apart
KINDS = [('Catchlight', GLINT), ('Beak', CANDY), ('MelonSoda_Beak', PLAIN), ('Water', LIQUID), ('MelonSoda_Jelly', JELLY), ('Collar', METAL), ('CollarCobalt', PLAIN), ('Glass_', SHELL)]
CUT = {'Duck_03_ShipCaptain': 8000, 'Duck_03_GlassShell': 5200, 'Duck_03_WaterWaves': 1600, 'Duck_03_Eyes': 900, 'Duck_09_Bubbles': 800, 'Duck_09_IceCreamCherry': 3600,
       'Duck_12_GlassHelmet': 2600, 'Duck_12_HelmetCollar': 1600, 'Duck_13_Eyes': 900, 'Duck_13_GlassShell': 5200, 'Duck_13_Koi_A': 1500, 'Duck_13_Koi_B': 1500,
       'Duck_13_LotusLilypad': 3200, 'Duck_13_Pebbles': 2600, 'Duck_13_PondWater': 1500}   # the most triangles of a part
TILE = {'Duck_13_Koi_A': (0, 0), 'Duck_13_Koi_B': (0, 0), 'Duck_13_LotusLilypad': (1, 0)}   # parts that share one picture: which quarter


def kind_of(mat):
    got = SKIN if picture(mat, 'Base Color') and 'Cork' not in mat.name else PLAIN
    if got == PLAIN:
        for word, k in KINDS:
            if word in mat.name and not (word == 'Glass_' and got not in (PLAIN,)):
                got = k
                if word != 'Beak' and word != 'Water' and word != 'Collar':
                    break
        if mat.name.startswith('Glass_') and mat.name.endswith('Beak'):
            got = CANDY
    return got


def head_of(p, c, r0):
    """The ball a design's own head is (x and y of its middle, its radius), looked for about the plain duck's (c, r0): the one
    most of the skin round it lies on, so that a crest, goggles or the bill count for nothing."""
    p = p[(p[:, 1] > c[1] - 0.02) & (np.sqrt((p[:, 0] - c[0]) ** 2 + (p[:, 1] - c[1]) ** 2 + p[:, 2] ** 2) < r0 * 1.4)].astype(float)
    cell = np.unique(np.round(p / 0.004), axis=0, return_index=True)[1]   # as many points for a place finely meshed as for a plain one
    p = p[cell]
    best, at, step = -1, (c[0], c[1], r0), 0.008
    while step > 0.0004:
        x0, y0, q0 = at
        for x in x0 + step * np.arange(-2, 3):
            for y in y0 + step * np.arange(-2, 3):
                d = np.sqrt((p[:, 0] - x) ** 2 + (p[:, 1] - y) ** 2 + p[:, 2] ** 2)
                for r in q0 + step * np.arange(-2, 3):
                    n = np.exp(-((d - r) / 0.002) ** 2).sum()
                    if n > best:
                        best, at = n, (x, y, r)
        step /= 2
    return [round(float(v), 4) for v in at]


def principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def picture(mat, socket):
    """The image behind an input of the material, through a separate-colour or normal-map node."""
    todo = [link.from_node for link in principled(mat).inputs[socket].links]
    while todo:
        n = todo.pop()
        if n.type == 'TEX_IMAGE':
            return n.image
        todo += [link.from_node for i in n.inputs for link in i.links]
    return None


def pixels(img):
    """The picture as it is stored, rows from the bottom, at PX square."""
    if img.size[0] != PX:
        img = img.copy()
        img.scale(PX, PX)
    a = np.empty(PX * PX * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(PX, PX, 4)


def save(name, a):
    img = bpy.data.images.new(name, PX, PX, alpha=True)
    img.alpha_mode = 'CHANNEL_PACKED'
    img.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(TMP, name + '.png')
    img.file_format = 'PNG'
    img.save()


def part_mesh(o, most):
    """The object's mesh in world space, triangles only, cut down to at most `most` of them (seams welded first)."""
    me = o.data.copy()
    me.transform(o.matrix_world)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if not most or tris <= most:
        return me
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    tmp = bpy.data.objects.new('cut', me)
    bpy.context.collection.objects.link(tmp)
    m = tmp.modifiers.new('cut', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = most / tris, True
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    me.shade_smooth()
    return me


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT, exist_ok=True)
    names = sorted(f[:-4] for f in os.listdir(SRC) if f[:2].isdigit() and f.endswith('.glb'))
    verts, index, count, designs = {False: [], True: []}, {False: [], True: []}, {False: 0, True: 0}, []
    for name in ['base_reference'] + names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + '.glb'))
        bpy.context.view_layer.update()
        S = TALL * SMALLER.get(name, 1)
        colour, skin, runs, top = np.ones((PX, PX, 4), np.float32), np.ones((PX, PX, 4), np.float32), {False: [], True: []}, 0
        colour[..., :3], colour[..., 3], skin[..., :3] = 0.5, 0.5, (0.5, 0.5, 0.5)
        for o in sorted((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: o.name):
            me = part_mesh(o, CUT.get(o.name.split('.')[0]))
            me.calc_loop_triangles()
            n = len(me.loops)
            co = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', co)
            vi = np.empty(n, np.int32)
            me.loops.foreach_get('vertex_index', vi)
            nrm = np.empty(n * 3, np.float32)
            me.corner_normals.foreach_get('vector', nrm)
            uv = np.zeros(n * 2, np.float32)
            if me.uv_layers:
                me.uv_layers.active.data.foreach_get('uv', uv)
            tri = np.empty(len(me.loop_triangles) * 3, np.int32)
            me.loop_triangles.foreach_get('loops', tri)
            mi = np.empty(len(me.loop_triangles), np.int32)
            me.loop_triangles.foreach_get('material_index', mi)
            tri, uv = tri.reshape(-1, 3), uv.reshape(-1, 2)
            # Blender has the model looking along -y with z up: (x, y, z) is (-y, z, -x) in the pool
            p, d = co.reshape(-1, 3)[vi], nrm.reshape(-1, 3)
            p, d = np.stack([-p[:, 1], p[:, 2], -p[:, 0]], 1) * S, np.stack([-d[:, 1], d[:, 2], -d[:, 0]], 1)
            top = max(top, float(p[:, 1].max()))
            if name == 'base_reference':
                body = p
                continue
            quarter = TILE.get(o.name.split('.')[0])
            if quarter is not None:
                uv = np.stack([uv[:, 0] * 0.5 + 0.5 * quarter[0], uv[:, 1] * 0.5 + 0.5 * (1 - quarter[1])], 1)
            for slot, mat in enumerate(me.materials):
                t = tri[mi == slot]
                if not len(t):
                    continue
                kind, B = kind_of(mat), principled(mat)
                rgb, rough = [1, 1, 1], B.inputs['Roughness'].default_value
                if kind == SKIN:
                    maps = [pixels(picture(mat, s)) for s in ('Base Color', 'Normal', 'Roughness')]
                    where = (slice(None), slice(None)) if quarter is None else (slice(PX // 2 * (1 - quarter[1]), PX // 2 * (2 - quarter[1])), slice(PX // 2 * quarter[0], PX // 2 * (quarter[0] + 1)))
                    if quarter is not None:
                        maps = [m[::2, ::2] for m in maps]
                    colour[where][..., :3], colour[where][..., 3] = maps[0][..., :3], (1 + maps[2][..., 2]) / 2
                    skin[where][..., 0], skin[where][..., 1], skin[where][..., 2] = maps[1][..., 0], 1 - maps[1][..., 1], maps[2][..., 1]
                elif 'Cork' in mat.name:
                    rgb = [0.42, 0.22, 0.10]
                else:
                    rgb = list(B.inputs['Base Color'].default_value)[:3]
                if mat.name == 'Duck_Eye':   # they sit under the jelly's skin: out through it
                    for side in (1, -1):
                        own = np.unique(t.ravel())
                        own = own[p[own, 2] * side > 0]
                        mid = p[own].mean(0)
                        p[own] = mid + (p[own] - mid) * 1.22 + np.array([0.0012, 0, 0.0012 * side])
                row = np.zeros(len(t) * 3, np.dtype([('p', '<f4', 3), ('n', '<i2', 4), ('t', '<u2', 2), ('c', 'u1', 4)]))
                l = t.ravel()
                row['p'] = np.round(p[l], 6)
                row['n'][:, :3] = np.round(d[l] * 32767)
                row['n'][:, 3] = kind
                row['t'] = np.round(np.clip(np.stack([uv[l, 0], 1 - uv[l, 1]], 1), 0, 1) * 65535)
                row['c'] = np.round(np.clip([*(np.power(np.clip(rgb, 0, 1), 1 / 2.2)), rough], 0, 1) * 255)
                once, back = np.unique(row, return_inverse=True)
                clear = kind >= SHELL
                verts[clear].append(once)
                runs[clear].append(back.astype(np.uint32) + count[clear])
                count[clear] += len(once)
                print(f'  {name} {o.name}/{mat.name[:24]} kind {kind}: {len(t)} triangles, {len(once)} vertices')
        if name == 'base_reference':
            continue
        at = [sum(map(len, index[k])) for k in (False, True)]
        for k in (False, True):
            index[k] += runs[k]
        designs.append(dict(id=name, solid=[at[0], sum(map(len, runs[False]))], clear=[at[1], sum(map(len, runs[True]))], top=round(top, 4)))
        save(name, colour)
        save(name + '-skin', skin)

    # physics and the head for hats, from the plain duck every design was made over
    def box(sel):
        return sel.min(0), sel.max(0)
    lo, hi = box(body)
    head_lo, head_hi = box(body[body[:, 1] > 0.62 * TALL])
    head_r = (head_hi[2] - head_lo[2]) / 2
    crown_lo, crown_hi = box(body[body[:, 1] > 0.88 * TALL])   # above the bill
    head = (float((crown_lo[0] + crown_hi[0]) / 2), float(head_hi[1] - head_r), 0.0)
    low_lo, low_hi = box(body[body[:, 1] < 0.5 * TALL])
    body_r = 0.46 * min(low_hi[0] - low_lo[0], low_hi[2] - low_lo[2])
    tail_lo, tail_hi = box(body[body[:, 0] < lo[0] + 0.22 * (hi[0] - lo[0])])
    tail_r = 0.5 * min(tail_hi[1] - tail_lo[1], tail_hi[2] - tail_lo[2])
    spheres = [[(low_lo[0] + low_hi[0]) / 2, body_r * 0.75, 0, body_r], [tail_lo[0] + tail_r, (tail_lo[1] + tail_hi[1]) / 2, 0, tail_r], [head[0], head[1], 0, head_r]]
    r4 = lambda a: '[' + ', '.join(f'{round(float(v), 4) + 0:g}' for v in a) + ']'
    with open(os.path.join(OUT, 'flock.bin'), 'wb') as f:
        for k in (False, True):
            f.write(np.concatenate(verts[k]).tobytes())
        for k in (False, True):
            f.write(np.concatenate(index[k]).astype('<u4').tobytes())
    for d in designs:
        own = [np.concatenate(verts[k])['p'][np.unique(np.concatenate(index[k])[at:at + n])] for k, (at, n) in ((False, d['solid']), (True, d['clear'])) if n and not (k and 'astronaut' in d['id'])]   # a glass duck's head is glass; the astronaut's is inside its helmet
        d['head'] = head_of(np.concatenate(own), head, head_r)
    with open(SHAPE, 'w') as f:
        f.write('// Made by tools/build_duck_assets.py from the duck models (npm run assets:ducks); not edited by hand.\n')
        f.write('// stride: bytes a vertex; vertices, indices: how many of the solid and of the see-through parts, in that order in public/flock/flock.bin;\n// designs: the first index and the count of each one\'s, how high it stands and the ball its head is (x and y of the middle, radius: hats); spheres: [x, y, z, r] the body floats on;\n// head: where a hat sits.\n')
        f.write(f'export const DUCK_SHAPE = {{\n  stride: 28,\n  vertices: [{count[False]}, {count[True]}], indices: [{sum(map(len, index[False]))}, {sum(map(len, index[True]))}],\n  bounds: [{r4(lo)}, {r4(hi)}],\n')
        f.write(f'  spheres: [{", ".join(r4(s) for s in spheres)}],\n  head: {{ centre: {r4(head)}, r: {round(float(head_r), 4)} }},\n  designs: {{\n')
        for d in designs:
            f.write(f"    '{d['id']}': {{ solid: {d['solid']}, clear: {d['clear']}, top: {d['top']}, head: {d['head']} }},\n")
        f.write('  },\n};\n')
    print(f'{len(designs)} ducks: {sum(count.values())} vertices, {sum(map(len, index[False] + index[True])) // 3} triangles')


main()
