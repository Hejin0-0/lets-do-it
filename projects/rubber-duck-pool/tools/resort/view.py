"""A look at built models before they go into the page: Blender -b --factory-startup -P tools/resort/view.py -- DIR OUT.jpg|png W H az el name[:dx,dz,yaw,tint]..."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, kit
A = sys.argv[sys.argv.index('--') + 1:]; src, out, W, H, az, el = A[0], A[1], int(A[2]), int(A[3]), math.radians(float(A[4])), math.radians(float(A[5]))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
lo, hi = np.full(3, 9e9), np.full(3, -9e9); mats = {}
def mat(rough, metal, glow, alpha=1):
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'C'
    t.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if alpha < 1:   # glass: nearly clear, its outline showing
        f = t.nodes.new('ShaderNodeLayerWeight'); q = t.nodes.new('ShaderNodeMath'); q.operation = 'POWER'; q.inputs[1].default_value = 4; k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = .7; k.inputs[2].default_value = alpha * .5
        t.links.new(f.outputs['Facing'], q.inputs[0]); t.links.new(q.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], b.inputs['Alpha']); t.links.remove(b.inputs['Base Color'].links[0]); b.inputs['Base Color'].default_value = (.25, .42, .46, 1)
    if glow: t.links.new(a.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
    return m
R = {0: (.25, 0, 0), 2: (.25, 1, 0), 4: (.4, 0, 0), 9: (.2, 0, 1.2), 10: (.05, 0, 0), 13: (.04, 0, 0, .10), 17: (.25, 1, 0)}
for spec in A[6:]:
    name, _, o = spec.partition(':'); o = o.split(',') if o else []; dx, dz, yaw = (float(v) for v in (o + ['0', '0', '0'])[:3]) if len(o) else (0, 0, 0); tint = kit.lin(o[3]) if len(o) > 3 else kit.lin('#e8405a')
    d = kit.load(os.path.join(src, name + '.npz')); P = d['P'] @ kit.rot(0, yaw, 0).T + [dx, 0, dz]; N = d['N'] @ kit.rot(0, yaw, 0).T; lo, hi = np.minimum(lo, P.min(0)), np.maximum(hi, P.max(0)); C = np.where(d['K'][:, None] == 7, d['C'] * tint, d['C'])
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], d['I'].tolist()); ca = me.color_attributes.new('C', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1))]).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in N]); ks = sorted(set(d['K'].tolist()))
    for k in ks: r = R.get(k, (.7, 0, 0)); mats.setdefault(r, mat(*r)) if r not in mats else 0; me.materials.append(mats[r])
    me.polygons.foreach_set('material_index', [ks.index(d['K'][t[0]]) for t in d['I']]); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
g = bpy.data.meshes.new('g'); s = 40; g.from_pydata([(-s, -s, lo[1]), (s, -s, lo[1]), (s, s, lo[1]), (-s, s, lo[1])], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); bpy.context.collection.objects.link(go); gm = bpy.data.materials.new('g'); gm.use_nodes = True
next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.82, .76, .66, 1); g.materials.append(gm)
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.85, .90, 1, 1); next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = .75
L = bpy.data.lights.new('s', 'SUN'); L.energy = 3.2; L.angle = .12; L.color = (1, .95, .86); lo_ = bpy.data.objects.new('s', L); lo_.rotation_euler = (math.radians(42), 0, math.radians(-38)); bpy.context.collection.objects.link(lo_)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co; cam.angle = math.radians(24); from mathutils import Vector
c = (lo + hi) / 2; rad = float(np.linalg.norm(hi - lo)) / 2; dist = rad / math.sin(math.radians(12)) * (.92 if W >= H else 1.0); e = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist; t = Vector((c[0], -c[2], c[1])); co.location = t + e; co.rotation_euler = (-e).to_track_quat('-Z', 'Y').to_euler()
r = sc.render; r.resolution_x, r.resolution_y, r.filepath = W, H, out; r.image_settings.file_format = 'JPEG' if out.endswith('jpg') else 'PNG'; sc.view_settings.view_transform = 'AgX' if False else 'Standard'
if out.endswith('png'): r.film_transparent = True; r.image_settings.color_mode = 'RGBA'; go.is_shadow_catcher = True; lo_.rotation_euler = (math.radians(16), 0, math.radians(-38)); L.energy = 2; L.angle = .5   # on nothing but its shadow: for the logbook's pictures (tools/book)
r.engine = 'CYCLES'; cy = sc.cycles; cy.samples = 40; cy.use_denoising = True; cy.max_bounces = 4
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d_, 'use', True) for d_ in pr.devices]; cy.device = 'GPU'
except Exception as x: print('cpu', x)
bpy.ops.render.render(write_still=True)
