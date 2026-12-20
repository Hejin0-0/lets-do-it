"""Check the Glass Baths fountain GLB with Blender's glTF importer."""

import json
import math
import struct
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


asset = Path(__file__).resolve().parents[1] / 'public/baths/fountain.glb'
if not asset.is_file():
    raise SystemExit(f'Fountain asset is missing: {asset}; run create_baths_fountain.py first')

blob = asset.read_bytes()
magic, version, length = struct.unpack_from('<4sII', blob)
assert (magic, version, length) == (b'glTF', 2, len(blob)), 'Invalid GLB header'
json_size, json_tag = struct.unpack_from('<I4s', blob, 12)
assert json_tag == b'JSON', 'GLB has no JSON chunk'
doc = json.loads(blob[20:20 + json_size])
assert not doc.get('images') and not doc.get('textures'), 'The asset must not contain image maps'
primitives = [p for mesh in doc.get('meshes', []) for p in mesh['primitives']]
assert primitives and all('indices' in p for p in primitives), 'Mesh primitives must be indexed'
assert all('TEXCOORD_0' in p['attributes'] for p in primitives), 'Every primitive needs UV coordinates'
assert all('NORMAL' in p['attributes'] for p in primitives), 'Every primitive needs normals'
accessors = doc['accessors']
index_count = sum(accessors[p['indices']]['count'] for p in primitives)
vertex_count = sum(accessors[p['attributes']['POSITION']]['count'] for p in primitives)
assert index_count > vertex_count, 'The exported geometry is not sharing indexed vertices'
assert {'marble', 'brass', 'enamel', 'glass'} <= {m['name'] for m in doc['materials']}, 'Required materials are missing'
assert not any('camera' in node or 'KHR_lights_punctual' in node.get('extensions', {}) for node in doc['nodes']), 'Studio objects leaked into GLB'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(asset))
objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
assert objects, 'The GLB contains no mesh objects'
vertices = [obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices]
assert all(math.isfinite(n) for vertex in vertices for n in vertex), 'Non-finite vertex position'
low = min(v.z for v in vertices)
high = max(v.z for v in vertices)
radius = max(math.hypot(v.x, v.y) for v in vertices)
center = ((min(v.x for v in vertices) + max(v.x for v in vertices)) / 2,
          (min(v.y for v in vertices) + max(v.y for v in vertices)) / 2)
assert abs(low) < 0.001, f'Base must start at zero, found {low:.4f}'
assert max(abs(n) for n in center) < .005, f'Base pivot must be centered, bounds center is {center}'
assert 3.55 <= high <= 3.9, f'Height must be 3.55–3.9 m, found {high:.4f}'
assert radius <= 1.54 + 0.001, f'Radius must be at most 1.54 m, found {radius:.4f}'
triangles = 0
nonmanifold = 0
degenerate = 0
inconsistent = 0
for obj in objects:
    obj.data.calc_loop_triangles()
    triangles += len(obj.data.loop_triangles)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.000001)
    nonmanifold += sum(not edge.is_manifold for edge in bm.edges)
    inconsistent += sum(edge.is_manifold and not edge.is_contiguous for edge in bm.edges)
    degenerate += sum(face.calc_area() < 1e-10 for face in bm.faces)
    bm.free()
assert not nonmanifold and not degenerate and not inconsistent, (
    f'Geometry has {nonmanifold} nonmanifold edges, {inconsistent} inconsistent edges and {degenerate} zero-area faces')

def tree(obj):
    return BVHTree.FromPolygons([obj.matrix_world @ v.co for v in obj.data.vertices],
                                [p.vertices[:] for p in obj.data.polygons])


water = next(obj for obj in objects if obj.data.materials[0].name == 'glass')
water_top = max((water.matrix_world @ v.co).z for v in water.data.vertices)
water_tree = tree(water)
solid_trees = [(obj.name, tree(obj)) for obj in objects if obj != water]
enamel_tree = next(t for name, t in solid_trees if name.endswith('enamel'))
duration = math.sqrt((2.821 - water_top) / 4.905)
landings = []
for side in [-1, 1]:
    def point(t):
        return Vector((side * (.15 + .68*t), -(.247 + 1.14*t), 2.821 - 4.905*t*t))

    assert enamel_tree.find_nearest(point(0), .015)[0] is not None, 'A jet does not start at its nozzle'
    for i in range(100):
        a = point(.003 + (duration-.003)*i/100)
        b = point(.003 + (duration-.003)*(i+1)/100)
        delta = b-a
        for name, solid in solid_trees:
            assert solid.ray_cast(a, delta.normalized(), delta.length)[0] is None, f'Jet intersects {name}'
    landing = point(duration)
    assert water_tree.ray_cast(landing + Vector((0, 0, .1)), Vector((0, 0, -1)), .2)[0] is not None, 'Jet misses the water'
    landings.append([round(landing.x, 4), round(landing.z, 4), round(-landing.y, 4)])

print(json.dumps({'check': 'ok', 'height_m': round(high - low, 4), 'radius_m': round(radius, 4),
                  'triangles': triangles, 'nonmanifold_edges': nonmanifold,
                  'inconsistent_edges': inconsistent, 'degenerate_faces': degenerate,
                  'indexed_vertices': vertex_count, 'indices': index_count, 'mesh_objects': len(objects),
                  'materials': sorted(m['name'] for m in doc['materials']), 'bytes': len(blob),
                  'water_height_m': round(water_top, 4), 'jet_duration_seconds': round(duration, 4),
                  'jet_landing_browser_xyz_m': landings}, indent=2))
