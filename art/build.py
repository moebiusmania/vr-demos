"""Builds every asset the web app ships, from nothing but these scripts.

    blender -b --factory-startup --python-exit-code 1 -P art/build.py -- <task> [--draft]

Run `art/build.sh` to do all of them and convert the renders to WebP. Renders land in
art/.render; models go straight to public/world.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh
import bpy
from mathutils import Matrix, Vector

import characters
import fort
import kit
import labyrinth
import ride
import room
import route
import sets
import studio

ROOT = os.path.dirname(kit.HERE)
RENDER = os.path.join(kit.HERE, ".render")
WORLD = os.path.join(ROOT, "public", "world")
args = sys.argv[sys.argv.index("--") + 1:]
TASK, DRAFT = args[0], "--draft" in args
EYE = 1.6
PANO = (1536, 768) if DRAFT else (6144, 3072)
SAMPLES = 24 if DRAFT else 160

# Parts of the panorama that get their own pass, in degrees: left, right, bottom, top.
# The app reads the same numbers from src/world/views.json.
VIEWS = json.load(open(os.path.join(ROOT, "src", "world", "views.json")))


def out(name):
    os.makedirs(RENDER, exist_ok=True)
    return os.path.join(RENDER, name)


def border(crop):
    left, right, bottom, top = crop
    return (0.5 + left / 360, 0.5 + right / 360, 0.5 + bottom / 180, 0.5 + top / 180)


def scene_for(place_name):
    """Room, set and light for one place. Returns (set or None, eye position, yaw)."""
    kit.reset()
    _, coll = room.build(**(ride.OPEN if place_name == "train" else {}))
    if place_name == "train":  # only its light is rendered from one point: the middle of the ride
        room.light_room("dusk", coll)
        return None, (0, -0.35 * room.SCALE, 0.6 * room.SCALE), 0.0
    if place_name == "labyrinth":
        room.light_room("night", coll)
        return None, (0.75 * room.SCALE, -0.35 * room.SCALE, EYE), 0.0
    if place_name == "robots":  # only its light is rendered from one point
        s = fort.set_up()
        room.light_room("early", coll)
        eye = s.root.matrix_world @ Vector((fort.LEVEL["middle"]["x"], -fort.LEVEL["middle"]["z"], EYE))
        return s, tuple(eye), s.root.rotation_euler.z
    s = sets.hub() if place_name == "hub" else sets.cube_stage()
    room.light_room("dusk" if place_name == "hub" else "morning", coll)
    o = s.root
    return s, tuple(o.location + Vector((0, 0, EYE))), o.rotation_euler.z


def hide_from_camera(roots):
    for r in roots:
        for ob in (r, *kit.descendants(r)):
            ob.visible_camera = False


def render_place(place_name, what):
    s, eye, yaw = scene_for(place_name)
    scene = bpy.context.scene
    studio.setup(scene, *PANO, samples=SAMPLES)
    studio.panorama(eye, yaw)
    if s:
        hide_from_camera(s.actors)
    if what == "env":
        scene.render.resolution_x, scene.render.resolution_y = 256, 128
        scene.cycles.samples = 512
        studio.render(os.path.join(WORLD, place_name + ".hdr"), "HDR")
        return
    if what == "room" and s:
        hide_from_camera(s.near.values())  # the clean plate behind the foreground set
    crop = VIEWS.get(place_name, {}).get(what)
    studio.render(out(f"{place_name}-{what}.png"), border=border(crop) if crop else None)


# ---------------------------------------------------------------- models

def merged(name, roots, inverse, budget):
    """One position-only mesh from everything under roots, in place-local coordinates."""
    bm = bmesh.new()
    dg = bpy.context.evaluated_depsgraph_get()
    for r in roots:
        for ob in (r, *kit.descendants(r)):
            if ob.type not in {"MESH", "CURVE"}:
                continue
            ev = ob.evaluated_get(dg)
            me = ev.to_mesh()
            me.transform(inverse @ ob.matrix_world)
            bm.from_mesh(me)
            ev.to_mesh_clear()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for a in [a.name for a in me.attributes if not a.is_required and not a.is_internal]:
        me.attributes.remove(me.attributes[a])
    me.materials.clear()
    if name in bpy.data.objects:  # the source group has the name the app looks for
        bpy.data.objects[name].name = name + "Source"
    ob = kit.link(bpy.data.objects.new(name, me))
    assert ob.name == name
    tris = len(me.polygons)
    if tris > budget:
        ob.modifiers.new("Decimate", "DECIMATE").ratio = budget / tris
        kit.bake_mesh(ob)
    print("proxy", name, tris, "->", len(ob.data.polygons))
    return ob


def export(path, objects, **options):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
        if "export_vertex_color" in options and ob.type == "MESH":  # colour and shading live in this layer
            layers = ob.data.color_attributes  # the exporter takes the one marked for rendering
            layers.render_color_index = layers.find("Color")
            assert layers.render_color_index >= 0, f"{ob.name} has no colours"
    settings = dict(export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_animations=False,
                    export_texcoords=False, export_normals=True, export_cameras=False, export_lights=False)
    settings.update(options)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    print(bpy.ops.export_scene.gltf(filepath=path, **settings), path, os.path.getsize(path) // 1024, "KB")


def proxies(place_name):
    """Stand-in geometry: gives the rendered foreground its true depth in each eye."""
    s, _, _ = scene_for(place_name)
    bpy.context.view_layer.update()
    inverse = s.root.matrix_world.inverted()
    obs = [merged(n, [e], inverse, {"SetHint": 2500, "SetTrain": 9000}.get(n, 8000 if place_name == "hub" else 14000)) for n, e in s.near.items()]
    obs.append(merged("Mid", s.mid, inverse, 14000 if place_name == "hub" else 22000))
    if place_name == "hub":
        ground = [(-45, -45), (45, -45), (45, 45), (-45, 45)]
    else:  # the desk top; past its edge there is only the far room
        ground = [tuple((inverse @ Vector((x * room.SCALE, y * room.SCALE, room.DESK_Z * room.SCALE)))[:2]) for x, y in ((-0.44, 1.89), (1.24, 1.89), (1.24, 2.49), (-0.44, 2.49))]
    me = bpy.data.meshes.new("Ground")
    me.from_pydata([(x, y, 0) for x, y in ground], [], [(0, 1, 2, 3)])
    obs.append(kit.link(bpy.data.objects.new("Ground", me)))
    if place_name == "hub":  # the live engine on the little ride follows this
        obs.append(ride.path_data("Path", *route.samples(route.MINI, 1)))
    export(os.path.join(WORLD, place_name + ".glb"), obs, export_normals=False, export_materials="NONE", export_extras=True)


MOVING = ("Eye", "Pupil", "Lid", "Arm", "Key", "Wheel", "Winder", "Head", "Step", "Push")


def fuse(root, trim=()):
    """Join a character's meshes per moving part, so it costs few draw calls, and bake occlusion.
    trim: materials that become one, robot_trim, with their colour in the vertices."""
    bpy.context.view_layer.update()
    owners = {}

    def owner(ob):
        while ob is not root and not (ob.name.split(".")[0][:-1] in MOVING or ob.name.split(".")[0] in MOVING):
            ob = ob.parent
        return ob

    for ob in kit.descendants(root):
        if ob.type in {"MESH", "CURVE"}:
            owners.setdefault(owner(ob).name, []).append(ob.name)
    for own, names in owners.items():
        holder = bpy.data.objects[own]
        own_loc = holder.matrix_world.copy()
        meshes = []
        for n in names:
            ob = bpy.data.objects[n]
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
            me.transform(own_loc.inverted() @ ob.matrix_world)
            meshes.append((n, me))
        mats, bm = [], bmesh.new()
        for n, me in meshes:
            remap = []
            for m in me.materials:
                if m not in mats:
                    mats.append(m)
                remap.append(mats.index(m))
            idx = [remap[p.material_index] if remap else 0 for p in me.polygons]
            me.polygons.foreach_set("material_index", idx)
            bm.from_mesh(me)
        joined = bpy.data.meshes.new(own + "Mesh")
        bm.to_mesh(joined)
        bm.free()
        for m in mats:
            joined.materials.append(m)
        for n, _ in meshes:
            if n != own:
                bpy.data.objects.remove(bpy.data.objects[n])
        if holder.type == "MESH":
            holder.modifiers.clear()
            holder.data = joined
        else:
            place_ob = kit.place(bpy.data.objects.new(own + "Shape", joined), parent=holder)
            place_ob.matrix_parent_inverse = Matrix()
    bpy.context.view_layer.update()
    parts = [o for o in kit.descendants(root) if o.type == "MESH"]
    for ob in parts:
        labyrinth.tint(ob, "#ffffff")
        for i, m in enumerate(ob.data.materials):
            if m.name in trim:
                color, corners = tuple(kit.Nodes(m).bsdf.inputs["Base Color"].default_value), ob.data.color_attributes["Color"].data
                for p in ob.data.polygons:
                    if p.material_index == i:
                        for c in p.loop_indices:
                            corners[c].color = color
        if any(m.name in trim for m in ob.data.materials):
            shared = kit.material("robot_trim", "#ffffff", 0.3)
            slots = [shared if m.name in trim else m for m in ob.data.materials]
            unique = list(dict.fromkeys(slots))
            faces = [unique.index(slots[p.material_index]) for p in ob.data.polygons]
            ob.data.materials.clear()
            for m in unique:
                ob.data.materials.append(m)
            ob.data.polygons.foreach_set("material_index", faces)
    for ob in parts:
        if not ob.name.startswith(("Pupil", "Lid")):
            labyrinth.occlude(ob, [p for p in parts if p is not ob and not p.name.startswith("Lid")], rays=32, reach=0.5, floor=False, strength=0.8)
    print(root.name, "tris", sum(len(p.vertices) - 2 for o in parts for p in o.data.polygons), "parts", len(parts))
    return [root, *kit.descendants(root)]


def plain(colors=()):
    """The exporter only understands plain sockets: drop procedural links, keep the base values."""
    for m in bpy.data.materials:
        if m.node_tree:
            n = kit.Nodes(m)
            for link in [l for l in m.node_tree.links if l.to_node == n.bsdf]:
                m.node_tree.links.remove(link)
            if m.name in dict(colors):
                n.bsdf.inputs["Base Color"].default_value = kit.rgb(dict(colors)[m.name])
            n.bsdf.inputs["Subsurface Weight"].default_value = 0
            n.bsdf.inputs["Sheen Weight"].default_value = 0


def models():
    kit.reset()
    obs = []
    for make in (characters.build_cube, characters.build_star, characters.build_home, characters.build_engine, characters.build_wagon):
        obs += fuse(make())
    for make in (characters.build_robot_box, characters.build_robot_drum, characters.build_robot_egg):
        obs += fuse(make(), trim=("home_cream", "robot_ink", "eye_white", "eye_ink"))
    plain({"home_wood": "#d9a05c", "train_wood": "#e6b478"})
    export(os.path.join(WORLD, "characters.glb"), obs, export_vertex_color="ACTIVE", export_all_vertex_colors=False)


def fort_toys():
    kit.reset()
    obs = [*fuse(fort.build_blaster()), *fuse(fort.build_button())]
    dart = fort.build_dart()
    print("Dart tris", sum(len(p.vertices) - 2 for p in dart.data.polygons))
    plain({"train_wood": "#e6b478"})
    export(os.path.join(WORLD, "robots.glb"), [*obs, dart], export_vertex_color="ACTIVE", export_all_vertex_colors=False)


def kit_models():
    kit.reset()
    books, post = labyrinth.build()
    m = kit.material("printed", "#ffffff", 0.62)
    for ob in (*books, post):
        ob.data.materials.clear()
        ob.data.materials.append(m)
        print(ob.name, sum(len(p.vertices) - 2 for p in ob.data.polygons))
    export(os.path.join(WORLD, "labyrinth.glb"), [*books, post], export_vertex_color="ACTIVE", export_all_vertex_colors=False)


def mat_texture():
    """The foam mat, seen from straight above under an even dome: colour with soft creases."""
    scene = kit.reset()
    labyrinth.mat_tiles()
    size = 512 if DRAFT else 1024
    studio.setup(scene, size, size, samples=SAMPLES)
    studio.sky("#ffffff", 1.0)
    cam = studio.camera((2, 2, 10), (2, 2, 0), 35)
    cam.rotation_euler = (0, 0, 0)
    cam.data.type, cam.data.ortho_scale = "ORTHO", 4
    scene.view_settings.view_transform = "Standard"
    studio.render(out("labyrinth-mat.png"))


def ride_world():
    """The whole bedroom with its light baked in, and the track with its path."""
    os.makedirs(RENDER, exist_ok=True)
    obs, path = ride.build(RENDER, out("train-room.png"), 2048 if DRAFT else 4096, 16 if DRAFT else 64)
    folder, uv = RENDER if DRAFT else WORLD, dict(export_texcoords=True, export_normals=False)
    export(os.path.join(folder, "train-room.glb"), [o for o in obs if o.name.startswith("Room")], **uv)
    export(os.path.join(folder, "train.glb"), [*(o for o in obs if not o.name.startswith("Room")), path], export_extras=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, **uv)


def fort_level():
    """The cardboard fort and the bedroom around it, with their light baked in."""
    size = 2048 if DRAFT else 4096
    obs = fort.build(RENDER, (out("robots-level.png"), out("robots-around.png")), (size, size), 16 if DRAFT else 64)
    export(os.path.join(RENDER if DRAFT else WORLD, "robots-level.glb"), obs, export_texcoords=True, export_normals=False)


def ride_track():
    kit.reset()
    ride.track_picture((1536, 640))
    studio.render(out("train-track.png"))


# ---------------------------------------------------------------- stills

def pose_hero(coll=None):
    cube = characters.build_cube(coll, "HeroCube")
    characters.build_viewer(cube, coll)
    for ob in cube.children:
        if ob.name.startswith(("ArmL", "ArmR")):
            s = -1 if ob.name.startswith("ArmL") else 1
            ob.rotation_euler, ob.scale = (0.1, -s * 1.5, 0), (1.35,) * 3
    return cube


def hero(portrait):
    s, _, _ = scene_for("hub")
    scene = bpy.context.scene
    for r in (*s.near.values(), *s.actors):
        for ob in (r, *kit.descendants(r)):
            ob.hide_render = True
    cube = pose_hero(s.coll)
    cube.parent = s.root
    cube.location, cube.scale, cube.rotation_euler = (0.0, 3.2, 0), (1.55,) * 3, (0, 0.03, 0.12)
    st = characters.build_star(s.coll, "HeroStar")
    st.parent = s.root
    st.location, st.scale, st.rotation_euler = (1.22, 3.3, 2.25), (0.66,) * 3, (0.05, 0.22, -0.25)
    bpy.context.view_layer.update()
    at = lambda x, y, z: s.root.matrix_world @ Vector((x, y, z))
    lit = bpy.data.collections.new("HeroLit")
    for r in (cube, st):
        for ob in kit.descendants(r):
            lit.objects.link(ob)
    for energy, color, loc in ((150, "#fff0dc", (-3.2, -0.6, 4.8)), (230, "#ffb070", (3.4, 5.6, 3.4))):
        lamp = studio.light("AREA", "HeroKey", energy, color, at(*loc), at(0.2, 3.2, 1.0), s.coll, size=1.8)
        lamp.light_linking.receiver_collection = lit
    if portrait:
        w, h, lens, eye, look = 1290, 2200, 37, (0.1, -1.9, 1.35), (0.16, 3.2, 0.98)
    else:
        w, h, lens, eye, look = 2560, 1280, 27, (-0.9, -1.7, 1.3), (-0.95, 3.2, 1.3)
    k = 0.35 if DRAFT else 1
    studio.setup(scene, int(w * k), int(h * k), samples=SAMPLES)
    studio.camera(at(*eye), at(*look), lens, fstop=0.18, focus=(at(0, 3.2, 1) - at(*eye)).length - 0.7)
    studio.render(out(f"hero-{'portrait' if portrait else 'landscape'}.png"))


def stage_light(level=1.0):
    studio.sky("#c3caff", 0.8 * level)
    studio.light("AREA", "Key", 950 * level, "#fff0dc", (-3.5, -5, 5), (0, 0, 0.5), size=2.5)
    studio.light("AREA", "Rim", 420 * level, "#ffae6b", (3.5, 4, 3.5), (0, 0, 0.5), size=2)


def title():
    """The app's name as a row of toy letters, on a transparent background."""
    scene = kit.reset()
    x, tones = 0.0, [0, 2, None, 1, 3, 4, 6, 7]
    r = kit.rnd(5)
    for i, ch in enumerate("VR Demos"):
        if ch == " ":
            x += 0.32
            continue
        ob = kit.lettering("T", ch, 1.0, room.toy(tones[i], 0.25), 0.3, 0.05)
        w = ob.dimensions.x
        kit.link(ob)
        ob.location, ob.rotation_euler = (x + w / 2, r.uniform(-0.04, 0.04), r.uniform(-0.05, 0.05)), (0, r.uniform(-0.09, 0.09), r.uniform(-0.2, 0.2))
        x += w + 0.035
    stage_light()
    studio.setup(scene, 1400, 420, samples=SAMPLES)
    cam = studio.camera((x / 2, -8, 1.1), (x / 2, 0, -0.02), 50)
    cam.data.type, cam.data.ortho_scale = "ORTHO", x + 0.3
    studio.render(out("title.png"), transparent=True)


def card():
    """The sign that floats in front of you until the phone is in the viewer."""
    scene = kit.reset()
    kit.place(kit.slab("Card", [kit.rounded([(-1.52, -0.72), (1.5, -0.7), (1.53, 0.71), (-1.5, 0.73)], 0.16)], 0.09, kit.cardboard(), 0.02), coll=scene.collection)
    kit.place(kit.slab("Paint", [kit.rect(2.8, 1.2, 0.12)], 0.03, kit.material("paint_card", "#2c47a6", 0.6), 0.01), (0, -0.05, 0), coll=scene.collection)
    kit.place(kit.lettering("Words", "Phone in the viewer?\nPress any button,\nor tap", 0.325, kit.plastic("letter_cream", sets.CREAM, 0.35), 0.06, 0.012, spacing=1.05, line=1.02, inset=0.02), (0, -0.09, 0.0), coll=scene.collection)
    stage_light()
    studio.setup(scene, 1280, 640, samples=SAMPLES)
    cam = studio.camera((0, -8, 0), (0, 0, 0), 50)
    cam.data.type, cam.data.ortho_scale = "ORTHO", 3.2
    studio.render(out("card.png"), transparent=True)


def icon():
    scene = kit.reset()
    cube = pose_hero()
    cube.rotation_euler.z = 0.3
    back = kit.link(kit.rbox("Back", (40, 0.1, 40), kit.material("icon_back", "#ff8a3c", 0.9), 0))
    back.location.y = 4
    floor = kit.link(kit.rbox("Floor", (40, 40, 0.1), kit.material("icon_back", "#ff8a3c", 0.9), 0))
    floor.location.z = -0.05
    stage_light(0.5)
    studio.setup(scene, 512, 512, samples=SAMPLES)
    studio.camera((0, -6.5, 1.15), (0.02, 0, 0.62), 142)
    studio.render(out("icon.png"))


TASKS = {
    "models": models, "robots-toys": fort_toys, "robots-level": fort_level, "kit": kit_models, "mat": mat_texture, "train": ride_world, "train-track": ride_track, "title": title, "card": card, "icon": icon,
    "hero-portrait": lambda: hero(True), "hero-landscape": lambda: hero(False),
    "hub-proxies": lambda: proxies("hub"), "cube-proxies": lambda: proxies("cube"),
    **{f"{p}-{w}": (lambda p=p, w=w: render_place(p, w)) for p, ws in (("hub", ("room", "set", "env")), ("cube", ("room", "set", "env")), ("labyrinth", ("room", "env")), ("train", ("env",)), ("robots", ("env",))) for w in ws},
}
TASKS[TASK]()
