"""Shared modelling toolkit: rounded primitives, outlines, and stylised materials.

Everything is built from data (bmesh/curves), so the scripts run headless and rebuild the
same scene every time.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_PATH = os.path.join(HERE, "fonts", "BagelFatOne-Regular.ttf")


# ---------------------------------------------------------------- scene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("World")
    return scene


def collection(name, parent=None):
    coll = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(coll)
    return coll


def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def empty(name, loc=(0, 0, 0), scale=1.0, rot=(0, 0, 0), parent=None, coll=None):
    ob = bpy.data.objects.new(name, None)
    ob.location, ob.rotation_euler = loc, rot
    ob.scale = (scale,) * 3
    ob.parent = parent
    return link(ob, coll)


def place(ob, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, coll=None, scale=None):
    ob.location, ob.rotation_euler = loc, rot
    if scale is not None:
        ob.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    ob.parent = parent
    return link(ob, coll)


# ---------------------------------------------------------------- colour

def rgb(hex_, a=1.0):
    """sRGB hex to the linear colour Blender's sockets expect."""
    h = hex_.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (a,)


# ---------------------------------------------------------------- materials

class Nodes:
    """Tiny helper around a node tree: n('ShaderNodeX', input=value) and links by socket."""

    def __init__(self, mat):
        self.tree = mat.node_tree
        self.bsdf = next(n for n in self.tree.nodes if n.type == "BSDF_PRINCIPLED")
        self.out = next(n for n in self.tree.nodes if n.type == "OUTPUT_MATERIAL")

    def add(self, kind, props=None, **inputs):
        node = self.tree.nodes.new(kind)
        for k, v in (props or {}).items():
            setattr(node, k, v)
        for k, v in inputs.items():
            self.set(node, k.replace("_", " "), v)
        return node

    def set(self, node, name, value):
        sock = next(s for s in node.inputs if s.name == name and s.enabled)
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, sock)
        else:
            sock.default_value = value

    def ramp(self, fac, *stops):
        node = self.tree.nodes.new("ShaderNodeValToRGB")
        els = node.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for el, (pos, col) in zip(els, stops):
            el.position, el.color = pos, col
        self.tree.links.new(fac, node.inputs[0])
        return node.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        node = self.tree.nodes.new("ShaderNodeMix")
        node.data_type, node.blend_type = "RGBA", blend
        for name, value in (("Factor", fac), ("A", a), ("B", b)):
            self.set(node, name, value)
        return next(s for s in node.outputs if s.enabled)

    def bump(self, height, strength=0.3, distance=0.02):
        node = self.add("ShaderNodeBump", Height=height, Strength=strength, Distance=distance)
        self.set(self.bsdf, "Normal", node.outputs[0])

    def coords(self, scale=(1, 1, 1), kind="Object"):
        tc = self.add("ShaderNodeTexCoord")
        mp = self.add("ShaderNodeMapping", Vector=tc.outputs[kind], Scale=scale)
        return mp.outputs[0]


def material(name, color="#ffffff", rough=0.5, metal=0.0, coat=0.0, sheen=0.0, sss=0.0,
             emit=None, strength=0.0, alpha=1.0, transmission=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = Nodes(m)
    s = n.bsdf.inputs
    s["Base Color"].default_value = rgb(color)
    s["Roughness"].default_value = rough
    s["Metallic"].default_value = metal
    s["Coat Weight"].default_value = coat
    s["Coat Roughness"].default_value = 0.08
    s["Sheen Weight"].default_value = sheen
    s["Subsurface Weight"].default_value = sss
    s["Subsurface Radius"].default_value = (1.0, 0.45, 0.3)
    s["Subsurface Scale"].default_value = 0.08
    s["Alpha"].default_value = alpha
    s["Transmission Weight"].default_value = transmission
    if emit:
        s["Emission Color"].default_value = rgb(emit)
        s["Emission Strength"].default_value = strength
    m.diffuse_color = rgb(color)
    return m


def plastic(name, color, rough=0.28):
    """Soft-touch toy plastic: slight scatter, a glossy coat and faint surface wobble."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = material(name, color, rough, coat=0.35, sss=0.12)
    n = Nodes(m)
    noise = n.add("ShaderNodeTexNoise", Vector=n.coords(), Scale=9.0, Detail=2.0)
    n.bump(noise.outputs[0], 0.06, 0.02)
    return m


def wood(name, light, dark, scale=1.0, rough=0.45, coat=0.15, vary=0.0):
    """Grain runs along local X. `vary` shifts brightness per object, for planks."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = material(name, light, rough, coat=coat)
    n = Nodes(m)
    info = n.add("ShaderNodeObjectInfo")
    vec = n.coords((0.6 * scale, 6 * scale, 6 * scale))
    off = n.add("ShaderNodeVectorMath", {"operation": "ADD"})
    n.tree.links.new(vec, off.inputs[0])
    mul = n.add("ShaderNodeVectorMath", {"operation": "SCALE"})
    mul.inputs[0].default_value = (13, 7, 5)
    n.tree.links.new(info.outputs["Random"], mul.inputs["Scale"])
    n.tree.links.new(mul.outputs[0], off.inputs[1])
    warp = n.add("ShaderNodeTexNoise", Vector=off.outputs[0], Scale=1.1, Detail=3.0, Distortion=1.2)
    grain = n.add("ShaderNodeTexNoise", Vector=off.outputs[0], Scale=5.0, Detail=5.0, Distortion=0.6)
    pores = n.add("ShaderNodeTexNoise", Vector=n.coords((9 * scale, 160 * scale, 160 * scale)), Scale=2.2, Detail=3.0)
    fac = n.mix(0.45, warp.outputs[0], grain.outputs[0])
    fac = n.mix(0.22, fac, pores.outputs[0])
    col = n.ramp(fac, (0.34, rgb(dark)), (0.62, rgb(light)))
    if vary:
        hsv = n.add("ShaderNodeHueSaturation", Color=col)
        rng = n.add("ShaderNodeMapRange", Value=info.outputs["Random"])
        n.set(rng, "To Min", 1 - vary)
        n.set(rng, "To Max", 1 + vary)
        n.set(hsv, "Value", rng.outputs[0])
        col = hsv.outputs[0]
    n.set(n.bsdf, "Base Color", col)
    n.bump(fac, 0.12, 0.01)
    return m


def fabric(name, color, scale=60.0, rough=0.9, strength=0.35, accent=None):
    """Woven cloth: two crossed waves as bump, sheen for the soft rim."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = material(name, color, rough, sheen=0.35)
    n = Nodes(m)
    vec = n.coords()
    a = n.add("ShaderNodeTexWave", {"bands_direction": "X"}, Vector=vec, Scale=scale, Distortion=0.6)
    b = n.add("ShaderNodeTexWave", {"bands_direction": "Z"}, Vector=vec, Scale=scale, Distortion=0.6)
    weave = n.mix(0.5, a.outputs[0], b.outputs[0])
    noise = n.add("ShaderNodeTexNoise", Vector=vec, Scale=scale * 0.08, Detail=4.0)
    tint = n.mix(1.0, rgb(color), n.ramp(noise.outputs[0], (0.3, (0.82, 0.82, 0.82, 1)), (0.7, (1.08, 1.08, 1.08, 1))), "MULTIPLY")
    n.set(n.bsdf, "Base Color", tint)
    n.bump(weave, strength, 0.01)
    return m


def cardboard(name="cardboard", color="#c8955c", scale=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = material(name, color, 0.82)
    n = Nodes(m)
    fibre = n.add("ShaderNodeTexNoise", Vector=n.coords((30 * scale, 4 * scale, 30 * scale)), Scale=4.0, Detail=6.0)
    blot = n.add("ShaderNodeTexNoise", Vector=n.coords((scale,) * 3), Scale=2.0, Detail=3.0)
    flutes = n.add("ShaderNodeTexWave", {"bands_direction": "X"}, Vector=n.coords((scale,) * 3), Scale=7.0)
    col = n.mix(1.0, rgb(color), n.ramp(fibre.outputs[0], (0.35, (0.8, 0.78, 0.75, 1)), (0.65, (1.08, 1.06, 1.02, 1))), "MULTIPLY")
    col = n.mix(0.5, col, n.ramp(blot.outputs[0], (0.3, (0.82, 0.8, 0.78, 1)), (0.7, (1.05, 1.05, 1.05, 1))), "MULTIPLY")
    n.set(n.bsdf, "Base Color", col)
    n.bump(flutes.outputs[0], 0.1, 0.01)
    return m


# ---------------------------------------------------------------- meshes

def mesh_object(name, bm, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return ob


def weighted(ob):
    """Keep big faces flat and let only the bevels bend, so soft edges read as moulded."""
    ob.modifiers.new("Weighted", "WEIGHTED_NORMAL").keep_sharp = True
    return ob


def rbox(name, size, mat=None, r=0.05, seg=4, taper=None, cuts=0):
    """Rounded box centred on the origin. taper scales the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        t = taper if taper and v.co.z > 0 else 1.0
        v.co = Vector((v.co.x * size[0] * t, v.co.y * size[1] * t, v.co.z * size[2]))
    if cuts:
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > size[2] * 0.5], cuts=cuts, use_grid_fill=True)
    if r:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.5]
        bmesh.ops.bevel(bm, geom=edges, offset=min(r, min(size) * 0.499), segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return weighted(mesh_object(name, bm, mat))


def lathe(name, profile, mat=None, seg=48, flute=None):
    """Revolve (radius, z) points around Z. flute=(count, depth) scallops the wall."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            rr = r * (1 + flute[1] * math.cos(flute[0] * a)) if flute else r
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            quad = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            verts = list(dict.fromkeys(quad))
            if len(verts) > 2:
                bm.faces.new(verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, mat)


def rcyl(name, r, h, mat=None, bevel=0.03, seg=48, steps=5, top=1.0):
    """Cylinder standing on z=0 with rounded rims."""
    b = min(bevel, h * 0.49, r * 0.9)
    pts = [(0, 0)]
    pts += [(r - b + b * math.sin(a), b - b * math.cos(a)) for a in [math.pi / 2 * i / steps for i in range(steps + 1)]]
    pts += [((r - b + b * math.cos(a)) * top, h - b + b * math.sin(a)) for a in [math.pi / 2 * i / steps for i in range(steps + 1)]]
    pts += [(0, h)]
    return lathe(name, pts, mat, seg)


def ball(name, r, mat=None, seg=48, rings=24, squash=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    for v in bm.verts:
        v.co = Vector(v.co[i] * squash[i] for i in range(3))
    return mesh_object(name, bm, mat)


def torus(name, major, minor, mat=None, seg=64, sides=16, flat=1.0):
    bm = bmesh.new()
    grid = [[bm.verts.new(((major + minor * math.cos(b)) * math.cos(a), (major + minor * math.cos(b)) * math.sin(a), minor * flat * math.sin(b)))
             for b in [2 * math.pi * j / sides for j in range(sides)]] for a in [2 * math.pi * i / seg for i in range(seg)]]
    for i in range(seg):
        for j in range(sides):
            bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % sides], grid[i][(j + 1) % sides]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(name, bm, mat)


def tube(name, points, radius, mat=None, cyclic=False, res=6, smooth=True, taper=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", radius, res, True
    cu.resolution_u = 10
    sp = cu.splines.new("BEZIER" if smooth else "POLY")
    pts = sp.bezier_points if smooth else sp.points
    pts.add(len(points) - 1)
    for i, (p, co) in enumerate(zip(pts, points)):
        p.co = co if smooth else (*co, 1)
        p.radius = taper(i / (len(points) - 1)) if taper else 1.0
        if smooth:
            p.handle_left_type = p.handle_right_type = "AUTO"
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu)
    if mat:
        cu.materials.append(mat)
    return ob


def slab(name, outlines, depth, mat=None, bevel=0.02, bevel_res=3, smooth=False):
    """Flat shape in XZ facing -Y, `depth` thick, with soft edges. Later outlines cut holes."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.fill_mode = "2D", "BOTH"
    b = min(bevel, depth * 0.49)
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = depth / 2 - b, b, bevel_res, -b
    for pts in outlines:
        sp = cu.splines.new("BEZIER" if smooth else "POLY")
        store = sp.bezier_points if smooth else sp.points
        store.add(len(pts) - 1)
        for p, (x, y) in zip(store, pts):
            p.co = (x, y, 0) if smooth else (x, y, 0, 1)
            if smooth:
                p.handle_left_type = p.handle_right_type = "AUTO"
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cu)
    if mat:
        cu.materials.append(mat)
    return upright(ob)


def upright(ob):
    """Bake a curve lying in XY into a mesh standing in XZ, front toward -Y."""
    link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
    name, mats = ob.name, [m for m in ob.data.materials]
    old = ob.data
    bpy.data.objects.remove(ob)
    (bpy.data.curves if isinstance(old, bpy.types.Curve) else bpy.data.meshes).remove(old)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    for m in mats:
        me.materials.append(m)
    new = bpy.data.objects.new(name, me)
    shade(new, 40)
    return new


def shade(ob, angle=35):
    """Smooth shading, split where faces meet at more than `angle` degrees."""
    me = ob.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(angle)
    bm.to_mesh(me)
    bm.free()
    return ob


def lettering(name, body, size, mat, depth=0.05, bevel=0.012, spacing=1.0, align="CENTER", line=1.0, inset=0.0, detail=6):
    """Extruded words standing in XZ, facing -Y. A little inset keeps small letters open."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.font = next((f for f in bpy.data.fonts if f.filepath == FONT_PATH), None) or bpy.data.fonts.load(FONT_PATH)
    cu.body, cu.size, cu.align_x, cu.align_y = body, size, align, "CENTER"
    cu.space_character, cu.space_line = spacing, line
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = max(depth / 2 - bevel, 0), bevel, 3
    cu.resolution_u, cu.offset = detail, -inset
    ob = bpy.data.objects.new(name, cu)
    cu.materials.append(mat)
    return upright(ob)


# ---------------------------------------------------------------- outlines (x, y)

def star(r, inner=0.5, points=5, turn=math.pi / 2):
    return [(rr * math.cos(a), rr * math.sin(a)) for rr, a in
            ((r if i % 2 == 0 else r * inner, turn + math.pi * i / points) for i in range(points * 2))]


def circle(r, cx=0.0, cy=0.0, n=48, sx=1.0, sy=1.0):
    return [(cx + sx * r * math.cos(2 * math.pi * i / n), cy + sy * r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def rounded(points, r, n=6):
    """Round every corner of a polygon with an arc-like quadratic."""
    out, count = [], len(points)
    for i, p in enumerate(points):
        a, p, b = Vector(points[i - 1]), Vector(p), Vector(points[(i + 1) % count])
        da, db = (a - p), (b - p)
        k = min(r, da.length * 0.49, db.length * 0.49)
        s, e = p + da.normalized() * k, p + db.normalized() * k
        out += [tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e) for t in [j / n for j in range(n + 1)]]
    return out


def rect(w, h, r=0.0, cx=0.0, cy=0.0):
    pts = [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]
    return rounded(pts, r) if r else pts


def moved(points, dx=0.0, dy=0.0, scale=1.0, turn=0.0):
    c, s = math.cos(turn), math.sin(turn)
    return [(dx + scale * (x * c - y * s), dy + scale * (x * s + y * c)) for x, y in points]


# ---------------------------------------------------------------- finishing

def bake_mesh(ob):
    """Replace an object's data with its evaluated mesh (modifiers applied)."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    if ob.type == "MESH":
        ob.data = me
        return ob
    new = bpy.data.objects.new(ob.name + "_mesh", me)
    new.matrix_world = ob.matrix_world
    for c in ob.users_collection:
        c.objects.link(new)
    bpy.data.objects.remove(ob)
    return new


def subdivide(ob, levels=2):
    mod = ob.modifiers.new("Subdivision", "SUBSURF")
    mod.levels = mod.render_levels = levels
    return ob


def descendants(root):
    out = []
    for c in root.children:
        out += [c] + descendants(c)
    return out


def rnd(seed):
    return random.Random(seed)
