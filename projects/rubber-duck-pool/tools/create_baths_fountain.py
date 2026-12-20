"""Build the Glass Baths fountain and its studio views in Blender."""

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / 'public/baths/fountain.glb'
EVIDENCE = ROOT.parents[1] / '.verify/baths/sculpt'


def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if name == 'marble':
        noise = mat.node_tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 65
        noise.inputs['Detail'].default_value = 3
        bump = mat.node_tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .14
        bump.inputs['Distance'].default_value = .025
        mat.node_tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        mat.node_tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return mat


def mesh_object(name, vertices, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    uv = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(poly.normal[i]))
        for loop_index in poly.loop_indices:
            co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            uv.data[loop_index].uv = ((co.y, co.z) if axis == 0 else (co.x, co.z) if axis == 1 else (co.x, co.y))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def lathe(name, profile, mat, count=96):
    vertices = []
    rings = []
    for radius, z in profile:
        if radius == 0:
            rings.append([len(vertices)])
            vertices.append((0, 0, z))
        else:
            rings.append(list(range(len(vertices), len(vertices) + count)))
            vertices.extend((radius * math.cos(2 * math.pi * i / count),
                             radius * math.sin(2 * math.pi * i / count), z) for i in range(count))
    faces = []
    for first, second in zip(rings, rings[1:]):
        for i in range(count):
            j = (i + 1) % count
            if len(first) == 1:
                faces.append((first[0], second[j], second[i]))
            elif len(second) == 1:
                faces.append((first[i], first[j], second[0]))
            else:
                faces.append((first[i], first[j], second[j], second[i]))
    return mesh_object(name, vertices, faces, mat)


def interpolated(keys, steps):
    result = []
    for i in range(len(keys) - 1):
        p0, p1 = keys[max(0, i - 1)], keys[i]
        p2, p3 = keys[i + 1], keys[min(len(keys) - 1, i + 2)]
        for n in range(steps):
            t = n / steps
            result.append(tuple(0.5 * (2 * b + (-a + c) * t + (2*a - 5*b + 4*c - d) * t*t
                                        + (-a + 3*b - 3*c + d) * t*t*t)
                                for a, b, c, d in zip(p0, p1, p2, p3)))
    result.append(keys[-1])
    return result


def sweep(name, keys, mat, side=(1, 0, 0), depth=(0, 1, 0), steps=5, segments=12):
    points = interpolated(keys, steps)
    side, depth = Vector(side), Vector(depth)
    up = Vector((0, 0, 1))
    vertices = []
    for i, (u, z, d, width, thickness) in enumerate(points):
        previous, following = points[max(0, i-1)], points[min(len(points)-1, i+1)]
        tangent = Vector((following[0] - previous[0], following[1] - previous[1])).normalized()
        cross = side * tangent.y - up * tangent.x
        center = side * u + up * z + depth * d
        for j in range(segments):
            angle = 2 * math.pi * j / segments
            position = center + cross * (width * math.cos(angle)) + depth * (thickness * math.sin(angle))
            vertices.append(tuple(position))
    faces = []
    for i in range(len(points)-1):
        for j in range(segments):
            k = (j+1) % segments
            faces.append((i*segments+j, i*segments+k, (i+1)*segments+k, (i+1)*segments+j))
    faces.extend([tuple(reversed(range(segments))), tuple((len(points)-1)*segments+j for j in range(segments))])
    return mesh_object(name, vertices, faces, mat)


def torus(name, radius, minor, z, mat):
    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=8, location=(0, 0, z),
                                     major_radius=radius, minor_radius=minor)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def sphere(name, center, scale, mat, segments=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def pedestal(marble, brass, enamel, glass):
    lathe('Stone basin', [(0, 0), (1.36, 0), (1.43, .04), (1.43, .12), (1.37, .18),
          (1.26, .22), (1.21, .28), (1.18, .33), (1.18, .69), (1.23, .75),
          (1.34, .80), (1.45, .89), (1.49, .98), (1.49, 1.08), (1.46, 1.13),
          (1.37, 1.13), (1.31, 1.08), (1.18, .98), (.78, .96), (.57, 1.03), (0, 1.03)], marble)
    lathe('Recessed frieze', [(0, .315), (1.188, .315), (1.188, .72), (0, .72)], enamel)
    for r, z, minor in [(1.397, .155, .017), (1.232, .267, .014), (1.212, .743, .016),
                         (1.418, .867, .012), (1.489, 1.078, .018)]:
        torus('Gilt molding', r, minor, z, brass)
    for i in range(36):
        a = math.tau * i / 36
        n = (math.cos(a), math.sin(a), 0)
        tangent = (-math.sin(a), math.cos(a), 0)
        sweep('Frieze flute', [(0, .34, 1.19, .012, .012), (0, .50, 1.195, .019, .016),
                               (0, .695, 1.19, .012, .012)], marble, tangent, n, 3, 8)
    for i in range(12):
        a = math.tau * i / 12
        n = (math.cos(a), math.sin(a), 0)
        tangent = (-math.sin(a), math.cos(a), 0)
        for j in range(-2, 3):
            end = j * .065
            top = .64 - abs(j) * .035
            sweep('Acanthus leaf', [(j*.007, .36+abs(j)*.001, 1.205, .009, .009),
                                    (end*.42, .46, 1.225, .035, .024),
                                    (end*.90, top-.06, 1.225, .034, .022),
                                    (end*1.12, top-.025, 1.22, .018, .014), (end, top, 1.205, .006, .006)],
                  brass if j == 0 else marble, tangent, n, 4, 8)
        for j in [-1, 1]:
            sweep('Acanthus gilt vein', [(j*.012, .405, 1.226, .003, .003),
                                          (j*.034, .49, 1.246, .005, .005),
                                          (j*.065, .59, 1.241, .003, .003)], brass, tangent, n, 3, 6)
    lathe('Water', [(0, 1.045), (1.335, 1.045), (1.335, 1.075), (0, 1.075)], glass)
    lathe('Sculpture footing', [(0, 1.04), (.59, 1.04), (.59, 1.12), (.55, 1.18),
          (.48, 1.23), (.46, 1.32), (0, 1.32)], marble, 64)
    torus('Footing gilt edge', .57, .012, 1.13, brass)
    for i in range(48):
        a = math.tau * i / 48
        sphere('Rim bead', (1.454 * math.cos(a), 1.454 * math.sin(a), 1.113),
               (.023, .023, .019), marble, 12, 6)


def crest(marble, brass):
    lathe('Central footing', [(0, 1.26), (.12, 1.26), (.13, 1.33), (.09, 1.42), (0, 1.46)], brass, 48)
    for side in [-1, 1]:
        sweep('Gilt climbing stem', [(side*.07, 1.34, side*.015, .035, .03),
                                      (side*.14, 1.65, side*.025, .032, .03),
                                      (side*.10, 1.95, side*.02, .025, .024),
                                      (side*.035, 2.20, side*.015, .018, .02),
                                      (side*.09, 2.48, side*.025, .022, .022),
                                      (side*.06, 2.80, side*.02, .021, .02),
                                      (side*.07, 3.10, side*.02, .025, .022),
                                      (side*.04, 3.38, side*.015, .02, .02),
                                      (side*.006, 3.68, side*.006, .012, .012)], brass, steps=5)
        for face in [-1, 1]:
            sweep('Finial acanthus', [(side*.025, 3.00, face*.035, .012, .02),
                                      (side*.13, 3.17, face*.045, .055, .035),
                                      (side*.19, 3.34, face*.035, .046, .03),
                                      (side*.10, 3.49, face*.03, .025, .02),
                                      (side*.045, 3.58, face*.02, .006, .008)], marble)
            sweep('Finial gilt vein', [(side*.03, 3.10, face*.08, .006, .006),
                                      (side*.13, 3.25, face*.08, .008, .008),
                                      (side*.10, 3.44, face*.06, .004, .004)], brass, segments=8)
            sweep('Central acanthus', [(side*.035, 1.32, face*.13, .009, .01),
                                        (side*.21, 1.55, face*.15, .07, .04),
                                        (side*.20, 1.82, face*.12, .055, .035),
                                        (side*.09, 1.98, face*.10, .008, .01)], marble)
            sweep('Central leaf', [(side*.035, 2.10, face*.06, .01, .01),
                                   (side*.13, 2.28, face*.07, .04, .025),
                                   (side*.18, 2.46, face*.06, .032, .024),
                                   (side*.15, 2.56, face*.04, .006, .006)], marble)
            sweep('Central leaf gilt vein', [(side*.055, 2.15, face*.08, .003, .003),
                                             (side*.13, 2.30, face*.097, .005, .005),
                                             (side*.16, 2.46, face*.085, .003, .003)], brass, segments=6)


def swan(side, marble, brass, enamel):
    def mirror(keys):
        return [(side*x, z, y, width, thickness) for x, z, y, width, thickness in keys]
    sweep('Carved swan body and neck', mirror([
        (.47, 1.36, -.02, .06, .08), (.53, 1.53, -.03, .22, .23),
        (.53, 1.77, -.04, .30, .28), (.46, 2.00, -.06, .25, .23),
        (.35, 2.19, -.09, .17, .17), (.37, 2.39, -.10, .12, .13),
        (.53, 2.65, -.10, .105, .12), (.55, 2.84, -.11, .11, .12),
        (.48, 2.98, -.12, .105, .115), (.34, 3.02, -.13, .105, .115),
        (.235, 2.96, -.14, .08, .09), (.19, 2.89, -.15, .055, .065)]), marble, steps=6, segments=20)
    wing = [
        (.59, 1.39, .15, .05, .07), (.78, 1.65, .15, .18, .15),
        (.94, 1.94, .14, .27, .20), (1.00, 2.25, .12, .28, .22),
        (.99, 2.54, .10, .22, .18), (.94, 2.80, .08, .14, .13),
        (.90, 3.08, .06, .012, .018)]
    sweep('Swept wing', mirror(wing), marble, steps=6, segments=20)
    wing_samples = interpolated(wing, 6)
    for face in [-1, 1]:
        for i in range(8):
            across = -.77 + i * .22
            end = 29 + round(3 * (1 - abs(across)))
            feather = []
            for j in range(6):
                index = round(8 + (end-8) * j / 5)
                x, z, y, width, thickness = wing_samples[index]
                before, after = wing_samples[index-1], wing_samples[index+1]
                slope = Vector((after[0]-before[0], after[1]-before[1])).normalized()
                x += across * width * slope.y
                z -= across * width * slope.x
                y += face * (thickness * math.sqrt(1 - across*across) + .003)
                size = .006 if j in (0, 5) else .027
                feather.append((x, z, y, size, .005 if j in (0, 5) else .016))
            sweep('Wing feather relief', mirror(feather), marble, steps=4, segments=8)
            if i in (1, 3, 5):
                vein = [(x, z, y + face*.017, .003 if j in (0, 5) else .005,
                         .003 if j in (0, 5) else .005)
                        for j, (x, z, y, _, _) in enumerate(feather)]
                sweep('Wing gilt vein', mirror(vein), brass, steps=4, segments=6)
        for i in range(5):
            sweep('Breast feather relief', mirror([
                (.45 + i*.023, 1.53 + i*.033, -.04 + face*.25, .008, .009),
                (.42 + i*.035, 1.68 + i*.033, -.04 + face*.29, .036, .025),
                (.39 + i*.04, 1.82 + i*.04, -.04 + face*.22, .006, .007)]), marble, steps=4, segments=8)
    sweep('Wing gilt edge', mirror([(.82, 1.63, -.03, .012, .012), (1.10, 2.00, -.02, .017, .016),
                                   (1.21, 2.30, -.015, .014, .012), (1.14, 2.65, -.01, .009, .008),
                                   (.91, 3.06, .03, .004, .005)]), brass, segments=8)
    sweep('Aged gilt bill', mirror([(.205, 2.91, -.16, .045, .054), (.17, 2.86, -.19, .038, .04),
                                    (.15, 2.82, -.22, .012, .017)]), brass, steps=5)
    for face in [-1, 1]:
        sphere('Eye setting', (side*.285, -.13 + face*.108, 2.967), (.016, .006, .012), brass, 12, 6)
        sphere('Eye inset', (side*.285, -.13 + face*.113, 2.967), (.007, .004, .006), enamel, 12, 6)
    sphere('Spout aperture', (side*.15, -.238, 2.821), (.014, .009, .014), enamel, 12, 6)


def scrolls(marble, brass):
    for face in [-1, 1]:
        for side in [-1, 1]:
            keys = [(side*.15, 1.28, face*.45, .035, .035), (side*.30, 1.40, face*.48, .065, .05),
                    (side*.51, 1.43, face*.49, .075, .055), (side*.70, 1.32, face*.49, .065, .052),
                    (side*.75, 1.22, face*.49, .052, .045), (side*.67, 1.18, face*.50, .045, .04),
                    (side*.57, 1.24, face*.50, .035, .03), (side*.61, 1.30, face*.50, .01, .012)]
            sweep('Stone volute', keys, marble, steps=6)
            sweep('Volute gilt line', [(x, z, y + face*.058, max(.006, r*.18), max(.006, t*.18))
                                       for x, z, y, r, t in keys], brass, steps=6, segments=8)
        for j in range(-3, 4):
            sweep('Shell lobe', [(j*.015, 1.19, face*.55, .008, .008), (j*.045, 1.29, face*.57, .035, .025),
                                  (j*.065, 1.42-abs(j)*.025, face*.55, .029, .02),
                                  (j*.07, 1.46-abs(j)*.025, face*.53, .006, .006)], marble, steps=4, segments=8)
        for side in [-1, 1]:
            sweep('Sculpture support leaf', [(side*.10, 1.17, face*.27, .015, .016),
                                             (side*.34, 1.30, face*.27, .10, .075),
                                             (side*.54, 1.50, face*.25, .11, .08),
                                             (side*.65, 1.70, face*.19, .045, .035),
                                             (side*.60, 1.79, face*.16, .008, .008)], marble, steps=5)
            sweep('Support gilt vein', [(side*.12, 1.20, face*.35, .007, .007),
                                        (side*.36, 1.34, face*.35, .011, .01),
                                        (side*.54, 1.52, face*.32, .007, .008)], brass, steps=4, segments=8)


def join_by_material():
    for mat in bpy.data.materials:
        objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH' and mat in obj.data.materials.values()]
        if not objects:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        objects[0].name = 'Fountain | ' + mat.name
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def studio():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.world = bpy.data.worlds.new('Studio world')
    scene.world.color = (.20, .20, .20)
    scene.render.resolution_x = 768
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    for name, location, power, size in [('Key', (3, -5, 7), 900, 5), ('Fill', (-4, -3, 5), 650, 4),
                                         ('Rim', (1, 4, 6), 1050, 3)]:
        bpy.ops.object.light_add(type='AREA', location=location)
        light = bpy.context.object
        light.name = 'Studio | ' + name
        light.data.energy = power
        light.data.shape = 'DISK'
        light.data.size = size
        point_at(light, (0, 0, 1.9))
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    camera.name = 'Studio | Camera'
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 4.45
    scene.camera = camera
    for name, location, target in [('front', (0, -8, 2.7), (0, 0, 1.83)),
                                   ('three-quarter', (5.8, -7, 4.4), (0, 0, 1.83)),
                                   ('side', (8, 0, 2.7), (0, 0, 1.83)),
                                   ('back', (0, 8, 2.7), (0, 0, 1.83)),
                                   ('top', (0, 0, 9), (0, 0, 0))]:
        camera.location = location
        point_at(camera, target)
        scene.render.filepath = str(EVIDENCE / (name + '.png'))
        bpy.ops.render.render(write_still=True)
    for obj in list(scene.objects):
        if obj.name.startswith('Studio | '):
            bpy.data.objects.remove(obj, do_unlink=True)


def build(dry_run, skip_renders, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    marble = material('marble', (.62, .55, .44), 0, .60)
    brass = material('brass', (.38, .245, .09), .72, .42)
    enamel = material('enamel', (.12, .19, .16), .08, .52)
    glass = material('glass', (.19, .39, .36), .12, .19)
    pedestal(marble, brass, enamel, glass)
    crest(marble, brass)
    for side in [-1, 1]:
        swan(side, marble, brass, enamel)
    scrolls(marble, brass)
    join_by_material()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    triangles = sum(sum(len(p.vertices)-2 for p in obj.data.polygons) for obj in meshes)
    if not dry_run:
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        if not skip_renders:
            studio()
        output.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_apply=True,
                                  export_yup=True, export_texcoords=True, export_normals=True)
    print(json.dumps({'asset': str(output), 'dry_run': dry_run, 'triangles': triangles, 'materials': len(meshes)}))


parser = argparse.ArgumentParser(description=__doc__)
commands = parser.add_subparsers(dest='command', required=True)
command = commands.add_parser('build', help='Build and export the fountain')
command.add_argument('--dry-run', action='store_true', help='Construct but do not render or write the GLB')
command.add_argument('--skip-renders', action='store_true', help='Export without rendering the studio views')
command.add_argument('--output', type=Path, default=ASSET, help='Output GLB path')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
build(args.dry_run, args.skip_renders, args.output)
