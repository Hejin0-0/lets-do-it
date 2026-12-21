"""
Blender 5.3 Cycles Exterior Texture Baker (Apple Metal GPU):
Bakes real raytraced Cycles Ambient Occlusion onto non-overlapping UV2 (`UVMap_CyclesAO`)
for the Sanctuary's exterior architectural meshes & new hero props, wiring each baked AO map
into glTF 2.0's native `glTF Material Output -> Occlusion` (`TEXCOORD_1`) so WebGPU and
WebGL2 receive genuine Cycles contact shadows under eaves, planters, stairs, coping, and clasps.
"""

import json
import math
import os
import sys
import bpy
from mathutils import Vector

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
if SRC_DIR not in sys.path:
    sys.path.insert(0, SRC_DIR)

from cfg import BLEND_PATH, TEX_DIR, RENDERS_DIR

CONFIG_PATH = os.path.join(SRC_DIR, "lookdev_config.json")
BAKE_DIR = os.path.join(TEX_DIR, "cycles_exterior_bake")
AO_UV_NAME = "UVMap_CyclesAO"


def _configure_cycles_gpu(samples=48):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.use_adaptive_sampling = True
    scene.render.use_persistent_data = False
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 8
    scene.render.bake.margin_type = 'ADJACENT_FACES'
    scene.render.bake.use_clear = True

    prefs = bpy.context.preferences.addons.get('cycles')
    if prefs:
        prefs.preferences.compute_device_type = 'METAL'
        prefs.preferences.get_devices()
        has_metal = False
        for dev in prefs.preferences.devices:
            if dev.type == 'METAL':
                dev.use = True
                has_metal = True
            else:
                dev.use = False
        if not has_metal:
            scene.cycles.device = 'CPU'


def _get_or_create_gltf_output_group():
    ng = bpy.data.node_groups.get("glTF Material Output")
    if ng is None:
        ng = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    has_occ = any(
        item.item_type == 'SOCKET' and item.in_out == 'INPUT' and item.name == 'Occlusion'
        for item in ng.interface.items_tree
    )
    if not has_occ:
        ng.interface.new_socket(name="Occlusion", in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def _ensure_unique_object_materials(obj, suffix):
    """Give `obj` independent material copies so its UV2 Cycles AO never leaks onto other meshes."""
    if obj.type != 'MESH' or obj.data is None:
        return []
    out_mats = []
    for slot in obj.material_slots:
        mat = slot.material
        if mat is None:
            continue
        users = sum(
            1 for o in bpy.data.objects
            if o.type == 'MESH' and o.data is not None and any(s.material == mat for s in o.material_slots)
        )
        if users > 1:
            copy_name = f"{mat.name}__CE_{suffix}"
            existing = bpy.data.materials.get(copy_name)
            if existing is None:
                existing = mat.copy()
                existing.name = copy_name
            slot.material = existing
            out_mats.append(existing)
        else:
            out_mats.append(mat)
    return out_mats


def _ensure_ao_uv_layer(obj):
    """Create a clean non-overlapping UV2 (`UVMap_CyclesAO`) while keeping UV0 untouched."""
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    base_uv = me.uv_layers[0]
    base_uv.active_render = True

    ao_uv = me.uv_layers.get(AO_UV_NAME)
    if ao_uv is None:
        ao_uv = me.uv_layers.new(name=AO_UV_NAME)
    me.uv_layers.active = ao_uv
    base_uv.active_render = True

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=0.02,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers[0].active = True
    me.uv_layers[0].active_render = True
    return AO_UV_NAME


def _wire_gltf_occlusion_node(mat, img):
    """Attach Cycles-baked AO image on UV2 (`UVMap_CyclesAO`) to `glTF Material Output -> Occlusion`."""
    if not mat.use_nodes:
        mat.use_nodes = True
    nt = mat.node_tree
    ng = _get_or_create_gltf_output_group()

    for n in list(nt.nodes):
        if n.name in ("CyclesExt_UV2", "CyclesExt_AO_Tex", "CyclesExt_glTF_Out"):
            nt.nodes.remove(n)

    uv_node = nt.nodes.new("ShaderNodeUVMap")
    uv_node.name = "CyclesExt_UV2"
    uv_node.uv_map = AO_UV_NAME
    uv_node.location = (-420, -820)

    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.name = "CyclesExt_AO_Tex"
    tex_node.image = img
    tex_node.location = (-160, -820)

    gltf_out = nt.nodes.new("ShaderNodeGroup")
    gltf_out.name = "CyclesExt_glTF_Out"
    gltf_out.node_tree = ng
    gltf_out.location = (180, -820)

    nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])
    nt.links.new(tex_node.outputs["Color"], gltf_out.inputs["Occlusion"])
    mat["cycles_ext_ao_baked"] = True


def bake_cycles_exterior_into_scene(force_rebake=False):
    with open(CONFIG_PATH, "r", encoding="utf-8") as fh:
        cfg = json.load(fh)
    targets = cfg.get("cyclesExteriorBakeTargets", [])
    if not targets:
        return []

    os.makedirs(BAKE_DIR, exist_ok=True)
    _configure_cycles_gpu(samples=48)

    world = bpy.context.scene.world
    if world and hasattr(world, "light_settings"):
        world.light_settings.distance = 1.25

    # Hide transparent glass, water, volumes, and moving ducks during static architectural AO bake
    hidden_prev = []
    for o in bpy.data.objects:
        nm = o.name
        if (
            nm.startswith(("Duck_", "CyclesOnly_", "TrophyDuck_"))
            or nm in (
                "L02_Conservatory_Glass_Vault",
                "L04_Rippling_Sanctuary_Water",
                "L04_Siphon_Bell_And_ReturnTube",
                "L04_Onsen_Volumetric_Steam",
                "L05_Pool_Toys_Inflatables_Lanterns",
                "L05_Water_Lilies_And_Lotus",
                "Book_FlipLeaf",
            )
        ):
            hidden_prev.append((o, o.hide_render))
            o.hide_render = True

    baked_summary = []
    try:
        for spec in targets:
            obj_name = spec["object"]
            bake_id = spec["id"]
            res = int(spec.get("res", 512))
            samples = int(spec.get("samples", 40))
            ao_dist = float(spec.get("aoDistance", 1.2))
            out_path = os.path.join(BAKE_DIR, f"cycles_ao_{bake_id}.png")

            obj = bpy.data.objects.get(obj_name)
            if obj is None or obj.type != 'MESH':
                print(f"CYCLES_BAKE_SKIP missing object: {obj_name}")
                continue

            mats = _ensure_unique_object_materials(obj, bake_id)
            if not mats:
                continue

            ao_uv = _ensure_ao_uv_layer(obj)

            if not force_rebake and os.path.exists(out_path):
                img = bpy.data.images.load(out_path, check_existing=True)
                img.colorspace_settings.name = 'Non-Color'
                img.pack()
                for mat in mats:
                    _wire_gltf_occlusion_node(mat, img)
                baked_summary.append({"object": obj_name, "id": bake_id, "res": res, "cached": True, "path": out_path})
                print(f"CYCLES_AO_CACHED {obj_name} -> {out_path}")
                continue

            img_name = f"cycles_ao_{bake_id}"
            old_img = bpy.data.images.get(img_name)
            if old_img is not None:
                bpy.data.images.remove(old_img)
            img = bpy.data.images.new(img_name, width=res, height=res, alpha=False, float_buffer=False)
            img.colorspace_settings.name = 'Non-Color'
            img.filepath_raw = out_path
            img.file_format = 'PNG'

            temp_nodes = []
            for mat in mats:
                if not mat.use_nodes:
                    mat.use_nodes = True
                nt = mat.node_tree
                t_bake = nt.nodes.new("ShaderNodeTexImage")
                t_bake.name = "_Temp_Cycles_AO_Target"
                t_bake.image = img
                for n in nt.nodes:
                    n.select = False
                t_bake.select = True
                nt.nodes.active = t_bake
                temp_nodes.append((nt, t_bake))

            bpy.context.scene.cycles.samples = samples
            if world and hasattr(world, "light_settings"):
                world.light_settings.distance = ao_dist

            ao_uv_layer = obj.data.uv_layers[ao_uv]
            obj.data.uv_layers.active = ao_uv_layer
            ao_uv_layer.active = True
            ao_uv_layer.active_render = True
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj

            bpy.ops.object.bake(
                type='AO',
                uv_layer=ao_uv,
                margin=8,
                use_clear=True,
            )

            img.save()
            img.pack()

            for nt, t_bake in temp_nodes:
                if t_bake.name in nt.nodes:
                    nt.nodes.remove(t_bake)

            base_layer = obj.data.uv_layers[0]
            obj.data.uv_layers.active = base_layer
            base_layer.active = True
            base_layer.active_render = True
            for mat in mats:
                _wire_gltf_occlusion_node(mat, img)

            baked_summary.append({"object": obj_name, "id": bake_id, "res": res, "cached": False, "path": out_path})
            print(f"CYCLES_AO_BAKED {obj_name} ({res}x{res}, {samples} spp) -> {out_path}")
    finally:
        for o, prev in hidden_prev:
            o.hide_render = prev

    return baked_summary


def render_cycles_qa_stills(out_dir=None):
    """Render Blender 5.3 Cycles Metal GPU exterior & new prop verification stills."""
    out_dir = out_dir or RENDERS_DIR
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    _configure_cycles_gpu(samples=64)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.use_compositing = True

    cam = scene.camera
    if cam is None:
        cam_d = bpy.data.cameras.new("CyclesExt_QA_Cam")
        cam = bpy.data.objects.new("CyclesExt_QA_Cam", cam_d)
        scene.collection.objects.link(cam)
        scene.camera = cam

    shots = [
        ("cycles53_ext_01_hero.png", (-0.6, -31.0, 14.5), (-0.4, -2.6, 1.25), 25.0, (1280, 720), 64, -0.15),
        ("cycles53_ext_02_two_books_cu.png", (-9.26, -6.68, 1.66), (-9.28, -5.06, 0.96), 28.0, (1280, 720), 64, -0.02),
        ("cycles53_ext_03_noticeboard_cu.png", (-10.68, -6.48, 1.38), (-11.18, -4.25, 1.18), 32.0, (1280, 720), 64, -0.06),
    ]
    flip_leaf = bpy.data.objects.get("Book_FlipLeaf")
    prev_flip_hide = flip_leaf.hide_render if flip_leaf else None
    if flip_leaf:
        flip_leaf.hide_render = True
    rendered = []
    try:
        for fname, pos, target, lens, res, spp, exp in shots:
            if "--only-books" in sys.argv and fname != "cycles53_ext_02_two_books_cu.png":
                continue
            scene.render.resolution_x, scene.render.resolution_y = res
            scene.cycles.samples = spp
            scene.view_settings.exposure = exp
            cam.data.type = 'PERSP'
            cam.data.lens = lens
            cam.data.dof.use_dof = False
            p_vec, t_vec = Vector(pos), Vector(target)
            cam.location = p_vec
            cam.rotation_euler = (t_vec - p_vec).to_track_quat('-Z', 'Y').to_euler()
            fp = os.path.join(out_dir, fname)
            scene.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            rendered.append(fp)
            print("CYCLES53_RENDERED", fp)
    finally:
        if flip_leaf and prev_flip_hide is not None:
            flip_leaf.hide_render = prev_flip_hide
    return rendered


def main():
    force = "--force" in sys.argv
    do_render = "--render-qa" in sys.argv
    out_dir = None
    if "--out-dir" in sys.argv:
        idx = sys.argv.index("--out-dir")
        if idx + 1 < len(sys.argv):
            out_dir = sys.argv[idx + 1]

    bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
    summary = bake_cycles_exterior_into_scene(force_rebake=force)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("CYCLES_EXTERIOR_BAKE_DONE", json.dumps(summary, indent=2))
    if do_render:
        render_cycles_qa_stills(out_dir=out_dir)


if __name__ == "__main__":
    main()
