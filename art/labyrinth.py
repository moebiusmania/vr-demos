"""Kit of parts for the labyrinth, which is random and so is lit live in the app.

Walls are picture books standing on edge (2 m x 2.5 m x 0.2 m), posts are crayons and the
floor is a foam puzzle mat. Colour lives in vertex colours, with ambient occlusion baked in.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import kit
from kit import circle, lathe, material, moved, rbox, rect, rounded, slab, star

WALL, HEIGHT, THICK = 2.0, 2.5, 0.2
CREAM, INK, GOLD = "#fff0d0", "#33243d", "#ffc42e"


def crescent(r, bite=0.72, shift=0.5, n=20):
    outer = [(r * math.cos(a), r * math.sin(a)) for a in [math.radians(50) + math.radians(260) * i / n for i in range(n + 1)]]
    a0, b0 = Vector(outer[-1]), Vector(outer[0])
    c = Vector((r * shift, 0))
    s, e = (a0 - c).angle_signed(Vector((1, 0))), (b0 - c).angle_signed(Vector((1, 0)))
    a_s, a_e = math.atan2(a0.y - c.y, a0.x - c.x), math.atan2(b0.y - c.y, b0.x - c.x)
    if a_e > a_s:
        a_e -= 2 * math.pi
    ra = (a0 - c).length
    inner = [(c.x + ra * math.cos(a_s + (a_e - a_s) * i / n), c.y + ra * math.sin(a_s + (a_e - a_s) * i / n)) for i in range(1, n)]
    return outer + inner


def flip(pts):
    return [(-x, y) for x, y in reversed(pts)]


# Each design: cover colour, then (outline, colour, thickness) layers. Cover space is
# x -0.95..0.95, y 0..2.5.
def designs():
    ring = lambda x, y, r, c, d=0.03, n=18: (circle(r, x, y, n), c, d)
    st = lambda x, y, r, c=GOLD, d=0.03, t=0.0: (moved(rounded(star(r, 0.52), r * 0.16, 2), x, y, 1, t), c, d)
    out = {}
    out["moon"] = ("#2f4fb0", [(moved(crescent(0.5), 0.05, 1.42, 1, 0.35), CREAM, 0.045), st(0.42, 1.75, 0.15), st(-0.5, 2.0, 0.1, GOLD, 0.03, 0.4), st(0.5, 0.98, 0.09), st(-0.55, 0.75, 0.12, GOLD, 0.03, 0.2),
                               (rounded([(-0.8, 0.22), (0.8, 0.22), (0.8, 0.42), (0.35, 0.6), (-0.1, 0.42), (-0.5, 0.55), (-0.8, 0.44)], 0.12, 3), "#5f86e8", 0.03)])
    hull = rounded([(-0.2, 0.75), (0.2, 0.75), (0.27, 1.2), (0.2, 1.65), (0, 2.02), (-0.2, 1.65), (-0.27, 1.2)], 0.16, 3)
    fin = rounded([(0.2, 1.05), (0.48, 0.72), (0.46, 0.5), (0.16, 0.74)], 0.06, 2)
    out["rocket"] = ("#e9503f", [(rounded([(-0.12, 0.78), (0.12, 0.78), (0.0, 0.32)], 0.05, 2), GOLD, 0.025), (fin, "#8a2147", 0.03), (flip(fin), "#8a2147", 0.03), (hull, CREAM, 0.045), ring(0, 1.42, 0.13, "#2f7fd6", 0.06), ring(0.56, 1.95, 0.12, GOLD), st(-0.58, 1.85, 0.1, CREAM), st(-0.5, 0.95, 0.08, CREAM), st(0.62, 1.3, 0.08, CREAM)])
    whale = rounded([(-0.68, 1.0), (-0.62, 1.32), (-0.3, 1.5), (0.1, 1.42), (0.38, 1.12), (0.5, 1.4), (0.42, 1.68), (0.6, 1.58), (0.78, 1.7), (0.7, 1.4), (0.62, 1.0), (0.3, 0.78), (-0.4, 0.76)], 0.12, 3)
    wave = [(-0.82, 0.22), (0.82, 0.22), (0.82, 0.5)] + [(0.82 - 0.1025 * i, 0.5 + 0.06 * math.sin(i * math.pi / 2)) for i in range(1, 16)] + [(-0.82, 0.5)]
    out["whale"] = ("#7fd0e8", [(whale, "#2f6fc4", 0.045), (rounded([(-0.62, 1.0), (-0.4, 0.8), (0.1, 0.79), (0.2, 0.93), (-0.3, 0.95)], 0.05, 2), CREAM, 0.055), ring(-0.42, 1.2, 0.045, INK, 0.06, 12), (wave, "#12a5a0", 0.03), ring(-0.28, 1.72, 0.06, CREAM, 0.03, 14), ring(-0.4, 1.9, 0.08, CREAM, 0.03, 14), ring(-0.12, 1.93, 0.08, CREAM, 0.03, 14)])
    cap = [(-0.6, 1.15)] + [(0.6 * math.cos(a), 1.2 + 0.62 * math.sin(a)) for a in [math.pi - math.pi * i / 12 for i in range(13)]] + [(0.6, 1.15)]
    out["mushroom"] = ("#4cae74", [(rounded([(-0.17, 0.42), (0.17, 0.42), (0.13, 1.2), (-0.13, 1.2)], 0.07, 2), CREAM, 0.035), (rounded(list(reversed(cap)), 0.05, 1), "#e9503f", 0.05), ring(-0.25, 1.48, 0.1, CREAM, 0.062, 16), ring(0.12, 1.6, 0.08, CREAM, 0.062, 16), ring(0.32, 1.33, 0.09, CREAM, 0.062, 16), ring(-0.02, 1.32, 0.06, CREAM, 0.062, 14),
                                     (rounded([(-0.8, 0.22), (0.8, 0.22), (0.8, 0.5), (0.5, 0.42), (0.3, 0.6), (0.0, 0.42), (-0.35, 0.62), (-0.55, 0.42), (-0.8, 0.52)], 0.05, 2), "#2d7f55", 0.04), ring(0.55, 2.0, 0.09, GOLD)])
    out["mountain"] = ("#ff9a3d", [ring(0.3, 1.72, 0.27, "#ffe08a", 0.025), (rounded([(-0.3, 0.3), (0.82, 0.3), (0.82, 0.62), (0.36, 1.3)], 0.06, 2), "#b04a86", 0.03), (rounded([(-0.82, 0.3), (0.46, 0.3), (-0.2, 1.62), (-0.82, 0.72)], 0.06, 2), "#6a3a9a", 0.045), (rounded([(-0.41, 1.2), (-0.26, 1.27), (-0.18, 1.15), (0.02, 1.2), (-0.2, 1.62)], 0.04, 2), CREAM, 0.055), (rect(1.64, 0.14, 0.04, 0, 0.29), "#3c2468", 0.055)])
    arm = rounded([(0.1, 0.98), (0.44, 0.98), (0.44, 1.46), (0.3, 1.46), (0.3, 1.14), (0.1, 1.14)], 0.065, 2)
    out["cactus"] = ("#ffc94a", [(rounded([(-0.17, 0.6), (0.17, 0.6), (0.17, 1.85), (-0.17, 1.85)], 0.17, 4), "#3a9a62", 0.05), (arm, "#3a9a62", 0.042), (moved(flip(arm), 0, 0.22), "#3a9a62", 0.042), (rounded([(-0.3, 0.28), (0.3, 0.28), (0.38, 0.72), (-0.38, 0.72)], 0.05, 2), "#e9503f", 0.06), ring(0.0, 1.9, 0.085, "#ff8fb0", 0.062, 14), ring(0.58, 2.0, 0.13, "#ff8a2b")])
    keep = [(-0.52, 0.3), (0.52, 0.3), (0.52, 1.25), (0.36, 1.25), (0.36, 1.12), (0.2, 1.12), (0.2, 1.25), (0.08, 1.25), (0.08, 1.12), (-0.08, 1.12), (-0.08, 1.25), (-0.2, 1.25), (-0.2, 1.12), (-0.36, 1.12), (-0.36, 1.25), (-0.52, 1.25)]
    roof = rounded([(-0.2, 0), (0.2, 0), (0, 0.44)], 0.03, 2)
    out["castle"] = ("#7a55c7", [(rect(0.3, 1.3, 0.03, 0, 1.05), "#ffd9b8", 0.03), (keep, CREAM, 0.045), (rect(0.26, 1.35, 0.03, -0.52, 0.97), CREAM, 0.055), (rect(0.26, 1.35, 0.03, 0.52, 0.97), CREAM, 0.055), (moved(roof, -0.52, 1.6), "#e9503f", 0.06), (moved(roof, 0.52, 1.6), "#e9503f", 0.06), (moved(roof, 0, 1.68, 1.1), "#2f7fd6", 0.045), (rounded([(-0.13, 0.3), (0.13, 0.3), (0.13, 0.6), (0, 0.74), (-0.13, 0.6)], 0.05, 2), "#5a2f1d", 0.06), st(-0.02, 2.24, 0.06), st(0.68, 2.28, 0.06), st(-0.7, 2.25, 0.06)])
    head = rounded([(-0.56, 0.85), (-0.5, 0.6), (0.5, 0.6), (0.56, 0.85), (0.54, 1.72), (0.3, 1.46), (-0.3, 1.46), (-0.54, 1.72)], 0.13, 3)
    out["cat"] = ("#f58fae", [(head, "#4a3a6b", 0.045), (moved(rounded([(-0.09, 0), (0.09, 0), (0.0, 0.16)], 0.02, 1), -0.42, 1.42, 1, 0.25), "#ff9d8c", 0.055), (moved(rounded([(-0.09, 0), (0.09, 0), (0.0, 0.16)], 0.02, 1), 0.42, 1.42, 1, -0.25), "#ff9d8c", 0.055), ring(-0.24, 1.08, 0.115, GOLD, 0.056, 18), ring(0.24, 1.08, 0.115, GOLD, 0.056, 18), (circle(0.075, -0.24, 1.08, 12, 0.45, 1.3), INK, 0.066), (circle(0.075, 0.24, 1.08, 12, 0.45, 1.3), INK, 0.066), (rounded([(-0.06, 0.92), (0.06, 0.92), (0, 0.84)], 0.02, 1), "#ff9d8c", 0.06), (rect(1.3, 0.12, 0.05, 0, 0.36), CREAM, 0.03), st(0, 2.02, 0.12)])
    return out


def tint(ob, color):
    """Flat vertex colour for the whole part (linear, corner domain)."""
    attr = ob.data.color_attributes.get("Color") or ob.data.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    c = kit.rgb(color)
    attr.data.foreach_set("color", [x for _ in range(len(attr.data)) for x in c])
    return ob


def panel(w, h, z, y, side, color, nx=9, nz=11):
    """Cover face, gridded so occlusion has vertices to live on."""
    bm = bmesh.new()
    grid = [[bm.verts.new((-w / 2 + w * i / nx, y, z + h * j / nz)) for i in range(nx + 1)] for j in range(nz + 1)]
    for a, b in zip(grid, grid[1:]):
        for i in range(nx):
            q = (a[i], a[i + 1], b[i + 1], b[i])
            bm.faces.new(q if side < 0 else tuple(reversed(q)))
    return tint(kit.mesh_object("Panel", bm, None, smooth=False), color)


def join(name, parts):
    bm = bmesh.new()
    for ob in parts:
        if ob.modifiers:
            if not ob.users_collection:
                kit.link(ob)
            kit.bake_mesh(ob)
        if not ob.users_collection:
            kit.link(ob)
        bpy.context.view_layer.update()
        me = ob.data
        me.transform(ob.matrix_world)
        bm.from_mesh(me)
        bpy.data.objects.remove(ob)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return kit.link(bpy.data.objects.new(name, me))


def at(ob, loc=(0, 0, 0), rot=(0, 0, 0)):
    ob.location, ob.rotation_euler = loc, rot
    return ob


def shade_of(hex_, k):
    h = hex_.lstrip("#")
    return "#" + "".join(f"{max(0, min(255, int(int(h[i:i + 2], 16) * k))):02x}" for i in (0, 2, 4))


def outward(ob, buried):
    """Drop the half of a relief that is buried in the cover: nobody can see it."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y > buried * 0.3], context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    return kit.shade(ob, 50)


def book(name, cover, layers):
    w, h, t = WALL - 0.08, HEIGHT, THICK
    board = 0.034
    parts = []
    dark = shade_of(cover, 0.72)
    for side in (-1, 1):
        parts.append(at(tint(rbox("Board", (w, board, h), None, 0.012, 1), cover), (0, side * (t / 2 - board / 2), h / 2)))
        parts.append(panel(w - 0.03, h - 0.03, 0.015, side * (t / 2 + 0.0015), side, cover))
        # Raised frame round the picture.
        fw, fh = w - 0.12, h - 0.14
        parts.append(at(tint(slab("Frame", [rounded(rect(fw, fh), 0.09, 2), rounded(rect(fw - 0.07, fh - 0.07), 0.06, 2)], 0.03, None, 0.008, 0), GOLD), (0, side * (t / 2 + 0.006), h / 2), (0, 0, 0 if side < 0 else math.pi)))
        for outline, color, depth in layers:
            ob = tint(outward(slab("Art", [outline], depth * 1.4, None, 0.012, 0), 0.7 * depth), color)
            parts.append(at(ob, (0, side * (t / 2 + depth * 0.7 - 0.004), 0), (0, 0, 0 if side < 0 else math.pi)))
    parts.append(at(tint(rbox("Spine", (0.05, t, h), None, 0.022, 2), dark), (-w / 2 + 0.012, 0, h / 2)))
    for z in (0.4, 0.55, 1.95, 2.1):
        parts.append(at(tint(rbox("Band", (0.054, t + 0.008, 0.045), None, 0), GOLD), (-w / 2 + 0.011, 0, z)))
    parts.append(at(tint(rbox("Pages", (w - 0.09, t - 2 * board + 0.004, h - 0.07), None, 0), "#f6e3bd"), (0.0, 0, h / 2)))
    return join(name, parts)


def crayon_post():
    """White where the wax is, so each post can take its own colour in the app."""
    r, length = 0.15, 2.86
    body = length - 0.42
    white, ink = "#ffffff", "#3a2a48"
    parts = [tint(lathe("Wax", [(0, 0), (r * 0.94, 0), (r * 0.94, 0.12), (r * 0.94, body), (r * 0.6, body + 0.03), (r * 0.28, length - 0.03), (r * 0.15, length), (0, length)], None, 14), white)]
    rows = [(r * 0.94, 0.16), (r, 0.175)] + [(r, 0.175 + (body - 0.35) * i / 7) for i in range(1, 8)] + [(r * 0.94, body - 0.16)]
    parts.append(tint(lathe("Sleeve", rows, None, 14), "#e9e4f2"))
    for z in (0.32, body - 0.32):
        parts.append(at(tint(kit.torus("Band", r * 1.0, 0.012, None, 14, 5, 1.6), ink), (0, 0, z)))
    for p in parts:
        kit.shade(p, 40)
    return join("Crayon", parts)


def occlude(ob, others=(), rays=40, reach=1.4, floor=True, strength=0.85):
    """Multiply hemisphere occlusion into the vertex colours."""
    dirs = []
    for i in range(rays):  # cosine-weighted spiral
        u, v = (i + 0.5) / rays, i * 2.399963
        rad = math.sqrt(u)
        dirs.append(Vector((rad * math.cos(v), rad * math.sin(v), math.sqrt(1 - u))))
    bm = bmesh.new()
    for o in (ob, *others):
        me = o.data.copy()
        me.transform(o.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    if floor:
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    me = ob.data
    attr = me.color_attributes["Color"].data
    normals = me.corner_normals
    m, rot = ob.matrix_world, ob.matrix_world.to_3x3()
    cache = {}
    for li, loop in enumerate(me.loops):
        n = (rot @ Vector(normals[li].vector)).normalized()
        key = (loop.vertex_index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key not in cache:
            p = m @ me.vertices[loop.vertex_index].co + n * 0.004
            q = n.to_track_quat("Z", "Y")
            hit = 0.0
            for d in dirs:
                _, _, _, dist = tree.ray_cast(p, q @ d, reach)
                if dist is not None:
                    hit += 1 - (dist / reach) ** 2 * 0.6
            cache[key] = 1 - strength * hit / rays
        k = cache[key]
        c = attr[li].color
        attr[li].color = (c[0] * k, c[1] * k, c[2] * k, 1)
    return ob


def build():
    books = [book("Book_" + n, c, l) for n, (c, l) in designs().items()]
    post = crayon_post()
    for ob in (*books, post):
        occlude(ob)
    return books, post


# ---------------------------------------------------------------- foam mat

def jigsaw_edge(flipped):
    """Edge from (0,0) to (1,0) with one knob; same curve is shared by both neighbours."""
    s = -1 if flipped else 1
    pts = [(0, 0), (0.36, 0)]
    pts += [(0.5 + 0.105 * math.sin(a), s * (0.095 + 0.105 * math.cos(a))) for a in [math.radians(-140 + 280 * i / 16) for i in range(17)]]
    return [(x, y) for x, y in pts] + [(0.64, 0)]


def tile_outline(ix, iz):
    f = (ix + iz) % 2 == 0
    bottom = jigsaw_edge(f)
    right = [(1 - y, x) for x, y in jigsaw_edge(f)]
    top = [(x, 1 + y) for x, y in reversed(jigsaw_edge(not f) + [(1, 0)])][:-1]
    left = [(-y, x) for x, y in reversed(jigsaw_edge(not f) + [(1, 0)])][:-1]
    return bottom + right + top + left


def mat_tiles(cell=2.0):
    cols = ["#8c9bea", "#7383dd"]
    obs = []
    for ix in range(-2, 4):
        for iz in range(-2, 4):
            pts = [(x * cell, y * cell) for x, y in tile_outline(ix, iz)]
            m = kit.plastic(f"foam{(ix + iz) % 2}", cols[(ix + iz) % 2], 0.85)
            ob = slab("Tile", [pts], 0.12, m, 0.022, 3)
            ob.data.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
            ob.location = (ix * cell, iz * cell, -0.06)
            obs.append(kit.link(ob))
    return obs
