"""The toy train's ride through the whole bedroom at sunset.

The visitor moves, so nothing can be projected from one point. Instead the room is rebuilt from
simple shapes (the same scripts, with fewer corners), whatever can't be seen from the train is
dropped, and the light and colour of the real room are baked onto the rest: a texture for the room,
vertex colours for the track, what holds it up and the station. In the app they need no lights.
"""
import contextlib
import json
import math
import os
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import kit
import labyrinth
import room
import route
import sets
import studio
from kit import rbox

SCALE = room.SCALE
EYE = 1.6  # above the rails, along the track's own up
SOFTER = 2.2  # times the soft light of the room as it is rendered elsewhere
BRIGHTEST = 4.0  # light that a vertex colour of 1 stands for; the app multiplies it back
WIDTH = 2.1  # of the track
THIN, GAP = 5, 4  # texels: the narrowest patch of the room's texture, and the space between two
SMALL, MIDDLING = 48, 400  # texels: patches narrower than this are too small for the denoiser, or need help
PIECE = 6.5  # m of track to one picture of it
OPEN = dict(doors=(1, 5), cushions=(-0.1, -0.42, 0))  # the train goes in and out of the teepee


# ---------------------------------------------------------------- track

def section():
    """Outline of a wooden track seen along it: (across, up, place on the picture 0..1)."""
    half = [(0.46, 0.0), (0.49, -0.09), (0.77, -0.09), (0.8, 0.0), (0.98, 0.0), (1.05, -0.07), (1.05, -0.3)]
    pts = [(-x, z) for x, z in reversed(half)] + half
    total = WIDTH + 0.6
    run, out = 0.0, []
    for i, p in enumerate(pts):
        run += math.dist(p, pts[i - 1]) if i else 0
        out.append((*p, run))
    return [(x, z, 0.5 + (r - run / 2) / total) for x, z, r in out]


def track(frames, length, scale=1.0, every=2, closed=True):
    """The wooden track as one mesh along frames, with `scale` for a toy of the toy."""
    shape = section()
    n = len(frames)
    pieces = max(1, round(length / (PIECE * scale)))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rings = []
    for i in range(0, n, every):
        p = Vector(frames[i]["at"])
        _, right, up = (Vector(a) for a in route.axes(frames, i))
        rings.append(([bm.verts.new(p + right * x * scale + up * z * scale) for x, z, _ in shape], pieces * i / n))
    count = len(rings)
    for k in range(count if closed else count - 1):
        (a, va), (b, vb) = rings[k], rings[(k + 1) % count]
        vb = vb if vb > va else pieces
        for j in range(len(shape)):
            m = (j + 1) % len(shape)  # the last one is the underside
            f = bm.faces.new((a[j], a[m], b[m], b[j]))
            across = (shape[j][2], shape[m][2]) if m else (0.02, 0.1)
            for loop, value in zip(f.loops, ((va, across[0]), (va, across[1]), (vb, across[1]), (vb, across[0]))):
                loop[uv].uv = value
    return kit.mesh_object("Track", bm, wood_track(), smooth=False)


def wood_track():
    return kit.wood("trackwood", "#f0c88f", "#d49c5a", 0.35, 0.42, 0.3)


def track_picture(scene_size):
    """One piece of track and its puzzle joint, unrolled and seen from straight above."""
    total = WIDTH + 0.6
    r, neck, mid = 0.3, 0.16, 0.38
    a = math.asin(neck / r)
    knob = [math.pi + a + (2 * math.pi - 2 * a) * i / 24 for i in range(25)]
    edge = [(0, -total / 2), (0, -neck), *((mid + r * math.cos(b), r * math.sin(b)) for b in knob), (0, neck), (0, total / 2)]
    piece = [(x + PIECE, y) for x, y in edge] + list(reversed(edge))
    for k in (-1, 0, 1):
        ob = kit.slab("Piece", [piece], 0.3, wood_track(), 0.03, 3)
        ob.data.transform(kit.Matrix.Rotation(-math.pi / 2, 4, "X"))
        kit.link(ob).location = (k * PIECE, 0, -0.15)
    studio.setup(bpy.context.scene, *scene_size, samples=64)
    studio.sky("#ffffff", 1.0)
    cam = studio.camera((PIECE / 2, 0, 10), (PIECE / 2, 0, 0), 35)
    cam.rotation_euler = (0, 0, 0)
    cam.data.type, cam.data.ortho_scale = "ORTHO", PIECE
    bpy.context.scene.view_settings.view_transform = "Standard"


# ---------------------------------------------------------------- what holds it up

def tower(s, x, y, ground, top, yaw, r):
    """Something from the toy box, as tall as needed: books, crayons or building blocks."""
    h = top - ground
    parent = kit.empty("Tower", (x, y, ground), rot=(0, 0, yaw), parent=s.root, coll=s.coll)
    tilt = lambda k=0.12: r.uniform(-k, k)
    tone = r.randrange(8)
    if h < 3.4:  # a pile of picture books
        z = 0.0
        while z < h - 0.02:
            t = min(h - z, r.uniform(0.34, 0.52))
            t = h - z if h - z - t < 0.25 else t
            w, d = r.uniform(2.3, 2.7), r.uniform(1.6, 1.95)
            k = kit.empty("Book", (tilt(0.08), tilt(0.08), z), rot=(0, 0, tilt()), parent=parent, coll=s.coll)
            cover = room.toy(tone, 0.55)
            for zz in (0.03, t - 0.03):
                s.put(rbox("Cover", (w, d, 0.06), cover, 0.02, 1), (0, 0, zz), parent=k)
            s.put(rbox("Spine", (0.07, d, t), cover, 0.025, 1), (-w / 2 + 0.03, 0, t / 2), parent=k)
            s.put(rbox("Pages", (w - 0.12, d - 0.12, t - 0.1), kit.material("pages", "#fff4dc", 0.8), 0, 1), (0, 0, t / 2), parent=k)
            z += t
            tone += r.choice((1, 2, 3))
    else:  # wooden pillars with a painted slab between each two
        levels = max(1, round(h / 3.6))
        each = h / levels
        for i in range(levels):
            foot = kit.empty("Level", (tilt(0.05), tilt(0.05), i * each), rot=(0, 0, tilt(0.2)), parent=parent, coll=s.coll)
            wide = 1.9 if i in (0, levels - 1) else 1.55
            s.put(rbox("Slab", (wide, wide, 0.5), room.toy(tone + i * 3, 0.4), 0.09, 1), (0, 0, 0.25), parent=foot)
            tall = each - 0.5
            if (tone + i) % 3 == 0:
                s.put(kit.rcyl("Pillar", 0.46, tall, wood_track(), 0.06, 14, 1), (0, 0, 0.5), parent=foot)
            else:
                s.put(rbox("Pillar", (0.86, 0.86, tall), wood_track(), 0.09, 1), (0, 0, 0.5 + tall / 2), parent=foot)
    return parent


def towers(s, frames, solid):
    """Stand a tower every few metres, wherever it is clear of the furniture and of the train."""
    r = kit.rnd(12)
    n = len(frames)
    gone, due = 0.0, 2.0
    for i, f in enumerate(frames):
        step = math.dist(f["at"][:2], frames[(i + 1) % n]["at"][:2])
        gone += step
        if gone < due:
            continue
        x, y, z = f["at"]
        ahead, _, _ = route.axes(frames, i)
        lean = abs(math.sin(f["bank"])) * 1.25 + abs(ahead[2]) / math.hypot(*ahead[:2]) * 0.95
        top = z - 0.3 - lean  # its corners touch the underside; none comes up through the track
        hit = solid.ray_cast(Vector((x, y, top - 0.05)), Vector((0, 0, -1)))
        if hit[0] is None or top - hit[0].z < 0.3 or lean > 0.55:
            continue
        ground = min(hit[0].z, *(p[0].z for p in (solid.ray_cast(Vector((x + dx, y + dy, top - 0.05)), Vector((0, 0, -1))) for dx in (-0.7, 0.7) for dy in (-0.7, 0.7)) if p[0]))
        if hit[0].z - ground > 0.7:
            continue  # half over an edge
        blocked = any(math.dist((x, y), q["at"][:2]) < 5 for q in frames[:20]) and top > 4  # keep the view from the station open
        blocked = blocked or any(math.dist(f["at"][:2], q["at"][:2]) < 2.75 and ground - 3 < q["at"][2] < top - 0.6 for q in frames)
        reach = 0.95
        box = BVHTree.FromPolygons([Vector((x + a * reach, y + b * reach, c)) for c in (hit[0].z + 0.35, max(hit[0].z + 0.4, top - 0.1)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
                                   [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
        if blocked or box.overlap(solid):
            continue
        tower(s, x, y, ground, top, math.atan2(ahead[1], ahead[0]) + math.pi / 2, r)
        gone, due = 0.0, 6.6 if top - ground > 3.4 else 4.2


# ---------------------------------------------------------------- places along the way

def station(s, frames):
    """Two signs by the first metres of track: one to pass under, one that says how to start."""
    x, y, z = frames[0]["at"]
    ground = room.RUG_TOP * SCALE
    gate = kit.empty("Gate", (x, y + 6.4, ground), parent=s.root, coll=s.coll)
    sets.sign(s, gate, "Toy train", "#8a63d2", (0, 0, 3.75), 3.9, 0.95, 0.62, ("#ff5b4a", "#4cc38a"))
    hint = kit.empty("Hint", (x + 2.05, y + 4.3, ground), rot=(0, 0, -0.38), parent=s.root, coll=s.coll)
    s.put(sets.slab("HintBoard", [kit.rect(2.1, 1.16, 0.12)], 0.06, kit.cardboard(), 0.012, 1), (0, 0.03, 1.72), (0, 0.03, 0), hint)
    s.put(sets.lettering("Words", "Press A or\ntap to ride", 0.36, kit.plastic("hint_ink", "#3b2350", 0.5), 0.03, 0.006, spacing=1.03, line=1.0, inset=0.012), (0, -0.018, 1.73), (0, 0.03, 0), hint)
    sets.crayon(s, hint, "#ff8a2b", 2.55, 0.09, (0, 0.15, 0))
    return gate, hint


def station_lamp(s, frames, obs):
    """Theatre light for the signs alone, like the one in the hub, so they read against the sunset."""
    x, y, z = frames[0]["at"]
    lamp = studio.light("AREA", "StationKey", 260, "#fff0dc", (x - 1.5, y - 2.5, z + 6), (x + 0.8, y + 5.5, z + 2), s.coll, size=2.6)
    lit = bpy.data.collections.new("StationLit")
    lamp.light_linking.receiver_collection = lit
    for ob in obs:
        lit.objects.link(ob)


def toys(s):
    """Things left on the floor, clear of the track."""
    ball = s.prop("BeachBall", (-7.2, 6.4, 1.15 + room.RUG_TOP * SCALE), 0.5)
    sets.beach_ball(s, ball, 1.15)
    blocks = s.prop("Blocks", (9.6, -9.9, 0), 0.5)
    for (x, y, z, yaw, letter, c) in ((-0.62, 0, 0.6, 0.12, "V", 2), (0.68, 0.1, 0.6, -0.1, "R", 0), (0.0, 0.02, 1.8, 0.24, "?", 1)):
        sets.letter_block(s, blocks, (x, y, z), yaw, letter, c)
    drum = s.prop("Drum", (-11.5, -11.5, 0), 0.3)
    sets.drum(s, drum, 1.5, 1.5)
    for c, x, y, yaw in (("#8a63d2", -6.0, -4.6, 0.9), ("#ff8a2b", 5.6, -14.5, -0.5), ("#4cc38a", 16.5, 10.2, 1.3), ("#12b5ae", -2.8, 19.5, 0.2)):
        sets.crayon(s, s.prop("CrayonAt", (x, y, 0.2), yaw), c, 2.6, 0.2, (0, 0, 0), (0, math.pi / 2, 0))


# ---------------------------------------------------------------- fewer corners

@contextlib.contextmanager
def simple_shapes(*more):
    """While this is on, room.py, sets.py and `more` build with far fewer corners, everything in place."""
    names = ("rbox", "rcyl", "lathe", "ball", "torus", "tube", "slab", "lettering")
    saved = {(m, n): getattr(m, n) for m in (room, sets, *more) for n in names if hasattr(m, n)}
    clamp = lambda v, a, b: int(max(a, min(b, v)))

    def make(unit):
        def low_rbox(name, size, mat=None, r=0.05, seg=4, taper=None, cuts=0):
            return kit.rbox(name, size, mat, r if r * unit > 0.2 else 0, 1, taper, 0)

        def low_lathe(name, profile, mat=None, seg=48, flute=None):
            return kit.lathe(name, profile, mat, clamp(9 + 7 * max(p[0] for p in profile) * unit, 8, 30))

        def low_rcyl(name, r, h, mat=None, bevel=0.03, seg=48, steps=5, top=1.0):
            return kit.rcyl(name, r, h, mat, bevel, clamp(8 + 8 * r * unit, 8, 30), 1, top)

        def low_ball(name, r, mat=None, seg=48, rings=24, squash=(1, 1, 1)):
            k = clamp(8 + 9 * r * unit, 8, 28)
            return kit.ball(name, r, mat, k, max(4, k // 2), squash)

        def low_torus(name, major, minor, mat=None, seg=64, sides=16, flat=1.0):
            return kit.torus(name, major, minor, mat, clamp(10 + 8 * major * unit, 10, 36), 6 if minor * unit > 0.15 else 4, flat)

        def low_tube(name, points, radius, mat=None, cyclic=False, res=6, smooth=True, taper=None):
            ob = kit.tube(name, points, radius, mat, cyclic, 1 if radius * unit > 0.12 else 0, smooth, taper)
            ob.data.resolution_u = 2
            return ob

        def low_slab(name, outlines, depth, mat=None, bevel=0.02, bevel_res=3, smooth=False):
            return kit.slab(name, outlines, depth, mat, 0, 0, smooth)

        def low_lettering(name, body, size, mat, depth=0.05, bevel=0.012, spacing=1.0, align="CENTER", line=1.0, inset=0.0):
            return kit.lettering(name, body, size, mat, depth, 0, spacing, align, line, inset - bevel, detail=2)
        return low_rbox, low_rcyl, low_lathe, low_ball, low_torus, low_tube, low_slab, low_lettering

    for m, unit in ((room, SCALE), (sets, 1), *((m, 1) for m in more)):
        for n, f in zip(names, make(unit)):
            if (m, n) in saved:
                setattr(m, n, f)
    try:
        yield
    finally:
        for (m, n), f in saved.items():
            setattr(m, n, f)


# Built flat instead, in shell(): the camera never gets close enough to miss the depth.
FLAT = {"Plank", "Subfloor", "Ceiling", "WallL", "WallR", "WallF", "WallBL", "WallBR", "WallBB", "WallBT", "Slat", "StencilStar", "StencilDot", "GlowStar", "Braid"}
BUDGET = {"Duvet": 5200, "Curtain": 1500, "Canvas": 900, "Pillow": 640, "Rail": 60}


def shell():
    """Floor, walls and ceiling as flat tiles about a metre wide, and the rug as a disc."""
    bm = bmesh.new()
    w, back, front, h, lip = room.W, room.BACK, room.FRONT, room.H, 0.018
    win = room.WIN
    x0, x1 = win["x"] - win["w"] / 2, win["x"] + win["w"] / 2

    def sheet(inward, at, us, vs):
        grid = [[bm.verts.new(Vector(at(u, v)) * SCALE) for v in vs] for u in us]
        for i in range(len(us) - 1):
            for j in range(len(vs) - 1):
                f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
                f.normal_update()
                if f.normal.dot(Vector(inward)) < 0:
                    f.normal_flip()

    split = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]
    sheet((0, 0, 1), lambda u, v: (u, v, 0), split(-w, w, 10), split(front, back, 10))
    sheet((0, 0, -1), lambda u, v: (u, v, h), split(-w, w, 6), split(front, back, 6))
    for z, d in (((0, 0.42, 0.84), lip), (split(0.84, h, 3), 0)):
        sheet((1, 0, 0), lambda u, v: (-w + d, u, v), split(front, back, 8), z)
        sheet((-1, 0, 0), lambda u, v: (w - d, u, v), split(front, back, 8), z)
        sheet((0, 1, 0), lambda u, v: (u, front + d, v), split(-w, w, 8), z)
    sheet((0, -1, 0), lambda u, v: (u, back - lip, v), split(-w, w, 8), (0, 0.42, 0.84))
    for a, b, za, zb, n in ((-w, x0, 0.84, h, 4), (x1, w, 0.84, h, 3), (x0, x1, 0.84, win["z0"], 2), (x0, x1, win["z1"], h, 2)):
        sheet((0, -1, 0), lambda u, v: (u, back, v), split(a, b, n), split(za, zb, 3 if zb - za > 1 else 1))
    c, r = Vector((-0.38, 0.16, room.RUG_TOP)) * SCALE, 0.925 * SCALE
    turn = [2 * math.pi * i / 56 for i in range(56)]
    rings = [[bm.verts.new(c + Vector((k * r * math.cos(a), k * r * math.sin(a), dz))) for a in turn] for k, dz in ((0.45, 0), (0.985, 0), (1.0, -0.1), (1.0, -0.26))]
    bm.faces.new(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(56):
            j = (i + 1) % 56
            bm.faces.new((b[i], b[j], a[j], a[i]))
    ob = kit.mesh_object("Shell", bm, None, smooth=False)
    return kit.link(ob)


def furnish():
    """The bedroom as the train finds it, but for the track."""
    _, coll = room.build(**OPEN)
    room.light_room("dusk", coll)
    s = sets.Set(room.stage("Ride", 0, 0, 0))
    toys(s)
    station(s, route.samples()[0])


def simple_room(furnish):
    """What furnish() builds, in simple shapes, as one list of (name, mesh in VR metres). Leaves the scene empty."""
    kit.reset()
    with simple_shapes():
        furnish()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    made = []
    for ob in list(bpy.data.objects):
        name = ob.name.split(".")[0]
        if ob.type not in {"MESH", "CURVE"} or name in FLAT or name == "Words":
            continue
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        me.transform(ob.matrix_world)
        if name == "Backdrop":  # only its face
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > -0.9], context="FACES")
            bm.to_mesh(me)
            bm.free()
        made.append((name, me))
    made.append(("Shell", shell().data))
    obs = []
    for name, me in made:
        ob = bpy.data.objects.new("Low" + name, me)
        budget = next((b for k, b in BUDGET.items() if name.startswith(k)), None)
        me.calc_loop_triangles()
        if budget and len(me.loop_triangles) > budget:
            kit.link(ob)
            ob.modifiers.new("Fewer", "DECIMATE").ratio = budget / len(me.loop_triangles)
            kit.bake_mesh(ob)
        ob.data.materials.clear()
        obs.append((name, ob.data))
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    return obs


# ---------------------------------------------------------------- what the train can see

def eyes(frames):
    """Where the visitor's eyes pass."""
    out = []
    for i in range(0, len(frames), 3):
        _, _, up = route.axes(frames, i)
        out.append([p + u * EYE for p, u in zip(frames[i]["at"], up)])
    return np.array(out)


def prune(parts, eyes, edges=lambda i: True):
    """Join the parts, drop every face that none of these eyes sees, and note how near each one gets.
    edges: for which parts, by number, to keep what touches a visible face as well: it may peep out
    between two samples."""
    bm = bmesh.new()
    part = bm.faces.layers.int.new("part")
    near = bm.faces.layers.float.new("near")
    for i, (_, me) in enumerate(parts):
        before = len(bm.faces)
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[before:]:
            f[part] = i
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    gone, faces = [], bm.faces[:]
    mids = np.array([f.calc_center_median() for f in faces])
    norms = np.array([f.normal for f in faces])
    for lo in range(0, len(faces), 4000):
        away = eyes[None] - mids[lo:lo + 4000, None]
        dist = np.linalg.norm(away, axis=2)
        facing = (away * norms[lo:lo + 4000, None]).sum(2) / dist > 0.02
        order = np.argsort(np.where(facing, dist, 1e9), axis=1)
        counts = facing.sum(1)
        for k in range(len(order)):
            f = faces[lo + k]
            mid = Vector(mids[lo + k])
            spots = [mid] + [mid.lerp(v.co, 0.85) for v in f.verts][:6]
            found = None
            for e in order[k][:counts[k]]:
                eye = Vector(eyes[e])
                for p in spots:
                    ray = p - eye
                    hit = tree.ray_cast(eye, ray.normalized(), ray.length - 0.05)
                    if hit[0] is None or hit[2] == lo + k:
                        found = dist[k][e]
                        break
                if found is not None:
                    break
            if found is None:
                gone.append(f)
            else:
                f[near] = found
    total, hidden = len(faces), set(gone)
    edge = [f for f in gone if edges(f[part]) and any(n not in hidden for v in f.verts for n in v.link_faces)]
    for f in edge:  # peeps out between two samples, or to one eye only
        f[near] = min(n[near] for v in f.verts for n in v.link_faces if n not in hidden)
    bmesh.ops.delete(bm, geom=list(hidden.difference(edge)), context="FACES")
    print("room faces", total, "seen", len(bm.faces))
    me = bpy.data.meshes.new("Room")
    bm.to_mesh(me)
    bm.free()
    return kit.link(bpy.data.objects.new("Room", me))


def islands(bm, uv):
    """Faces grouped by the patch of texture they share."""
    seen = set()
    for first in bm.faces:
        if first in seen:
            continue
        island, stack = [], [first]
        seen.add(first)
        while stack:
            f = stack.pop()
            island.append(f)
            for l in f.loops:
                m = l.link_loop_radial_next
                if m is l or m.face in seen:
                    continue
                if (l[uv].uv - m.link_loop_next[uv].uv).length < 1e-5 and (l.link_loop_next[uv].uv - m[uv].uv).length < 1e-5:
                    seen.add(m.face)
                    stack.append(m.face)
        yield island


def unwrap(ob, size):
    """Give every surface a place in one square texture, larger the nearer the train passes."""
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    while ob.data.uv_layers:
        ob.data.uv_layers.remove(ob.data.uv_layers[0])
    ob.data.uv_layers.new(name="UVMap")

    def edit(run):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="SELECT")
        run()
        bpy.ops.object.mode_set(mode="OBJECT")

    def pack():
        bpy.ops.uv.pack_islands(rotate=True, rotate_method="AXIS_ALIGNED", scale=True, margin_method="FRACTION", margin=GAP / size, shape_method="AABB")

    edit(lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uv, near, sharp = bm.loops.layers.uv.active, bm.faces.layers.float["near"], bm.faces.layers.float.get("sharp")
    for island in islands(bm, uv):
        area3 = sum(f.calc_area() for f in island)
        area2 = sum(abs(sum(a[uv].uv.cross(b[uv].uv) for a, b in zip(f.loops, [*f.loops[1:], f.loops[0]]))) / 2 for f in island)
        closest = min(f[near] for f in island) if island[0].calc_center_median().y < 45 else 200  # past the window
        k = (2.5 / max(closest, 2.5)) ** 0.75 * math.sqrt(area3 / max(area2, 1e-12)) * (island[0][sharp] if sharp else 1)
        for f in island:
            for l in f.loops:
                l[uv].uv *= k
    bm.to_mesh(ob.data)
    edit(pack)
    # Now that the scale is known: widen strips too thin to hold a colour of their own.
    bm.clear()
    bm.from_mesh(ob.data)
    uv = bm.loops.layers.uv.active
    for island in islands(bm, uv):
        spots = [l[uv] for f in island for l in f.loops]
        for axis in (0, 1):
            lo, hi = min(s.uv[axis] for s in spots), max(s.uv[axis] for s in spots)
            if hi - lo < THIN / size:
                k = THIN / size / max(hi - lo, 1e-9)
                for s in spots:
                    s.uv[axis] = lo + (s.uv[axis] - lo) * k
    bm.to_mesh(ob.data)
    bm.free()
    edit(pack)


def inside(ob, size):
    """Which texels lie well inside a patch. The rest saw past the edge of the real thing when baked."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.active
    owner = np.full((size, size), -1, np.int32)
    count = 0
    for i, island in enumerate(islands(bm, uv)):
        count = i + 1
        for f in island:
            (ax, ay), (bx, by), (cx, cy) = [(l[uv].uv.x * size - 0.5, l[uv].uv.y * size - 0.5) for l in f.loops]
            turn = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
            if abs(turn) < 1e-9:
                continue
            x0, x1 = max(math.ceil(min(ax, bx, cx)), 0), min(math.floor(max(ax, bx, cx)), size - 1)
            y0, y1 = max(math.ceil(min(ay, by, cy)), 0), min(math.floor(max(ay, by, cy)), size - 1)
            if x0 > x1 or y0 > y1:
                continue
            x, y = np.arange(x0, x1 + 1)[None], np.arange(y0, y1 + 1)[:, None]
            s = math.copysign(1, turn)
            within = (s * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) >= 0) & (s * ((cx - bx) * (y - by) - (cy - by) * (x - bx)) >= 0) & (s * ((ax - cx) * (y - cy) - (ay - cy) * (x - cx)) >= 0)
            owner[y0:y1 + 1, x0:x1 + 1][within] = i
    bm.free()
    good = owner >= 0
    for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
        good &= np.roll(owner, step, axis) == owner
    left = np.bincount(owner[good], minlength=count) == 0  # too small to have an inside
    good |= (owner >= 0) & left[owner]
    print("patches", count, "without an inside", int(left.sum()), "texture used", round(float((owner >= 0).mean()), 2))
    return good, np.where(good, owner, -1)


def soften(light, owner):
    """Even out the light on every small patch by itself. The denoiser needs a wide surface to tell
    noise from light; on a small toy it leaves speckles, but there the light hardly changes anyway.
    Patches of middling size only get a head start. Returns which texels are done."""
    order = np.argsort(owner, axis=None, kind="stable")
    ids = owner.ravel()[order]
    starts = np.flatnonzero(np.r_[True, ids[1:] != ids[:-1]])
    flat, done = light.reshape(-1, light.shape[-1]), np.zeros(owner.size, bool)
    reach = np.arange(-9, 10)
    for lo, hi in zip(starts, np.r_[starts[1:], len(ids)]):
        if ids[lo] < 0:
            continue
        spots = order[lo:hi]
        y, x = np.unravel_index(spots, owner.shape)
        width = min(np.ptp(x), np.ptp(y))
        if width > MIDDLING:
            continue
        bell = np.exp(-(reach / (3.0 if width <= SMALL else 1.5)) ** 2 / 2)
        x, y = x - x.min() + 9, y - y.min() + 9  # room for the blur, so nothing wraps round
        patch = np.zeros((y.max() + 10, x.max() + 10, 4), np.float32)
        patch[y, x, :3], patch[y, x, 3] = flat[spots, :3], 1
        for axis in (0, 1):
            patch = sum(w * np.roll(patch, k, axis) for k, w in zip(reach, bell))
        flat[spots, :3] = patch[y, x, :3] / patch[y, x, 3:]
        done[spots] = width <= SMALL
    return done.reshape(owner.shape)


def spread(image, good, reach=16):
    """Replace every texel that is not good by its nearest good ones."""
    out, known = np.where(good[..., None], image[..., :3], 0).astype(np.float32), good.copy()
    for _ in range(reach):
        total, count = np.zeros_like(out), np.zeros(known.shape, np.float32)
        for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            total += np.roll(out, step, axis)
            count += np.roll(known, step, axis)
        new = ~known & (count > 0)
        out[new] = total[new] / count[new, None]
        known |= new
    out[~known] = out[good].mean(axis=0)
    return out


# ---------------------------------------------------------------- light

def matte():
    """Only light that looks the same from everywhere can be baked: no shine, metal or glow-through."""
    for m in bpy.data.materials:
        if m.node_tree:
            s = kit.Nodes(m).bsdf.inputs
            for name in ("Metallic", "Coat Weight", "Sheen Weight", "Subsurface Weight", "Transmission Weight"):
                s[name].default_value = 0


def bake(kind, passes, samples, **options):
    c = bpy.context.scene.cycles
    c.samples, c.use_denoising, c.use_adaptive_sampling = samples, False, False
    options = dict(use_clear=True) | options
    if passes:
        options["pass_filter"] = passes
    bpy.ops.object.bake(type=kind, **options)


def denoise(image):
    """Run a baked picture through the denoiser that the renders use."""
    was, scene = bpy.context.scene, bpy.data.scenes.new("Clean")
    tree = bpy.data.node_groups.new("Clean", "CompositorNodeTree")
    scene.compositing_node_group = tree
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source, clean, end = (tree.nodes.new(n) for n in ("CompositorNodeImage", "CompositorNodeDenoise", "NodeGroupOutput"))
    source.image = image
    tree.links.new(source.outputs[0], clean.inputs[0])
    tree.links.new(clean.outputs[0], end.inputs[0])
    cam = bpy.data.objects.new("CleanCam", bpy.data.cameras.new("CleanCam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    r = scene.render
    scene.world, r.engine, scene.cycles.samples = None, "CYCLES", 1
    r.resolution_x, r.resolution_y, r.resolution_percentage = *image.size, 100
    r.image_settings.file_format, r.image_settings.color_depth, r.filepath = "OPEN_EXR", "32", bpy.app.tempdir + "clean.exr"
    bpy.ops.render.render(write_still=True, scene=scene.name)
    done = bpy.data.images.load(r.filepath)
    out = pixels(done)
    bpy.data.scenes.remove(scene)
    bpy.context.window.scene = was
    return out


def pixels(image):
    a = np.empty(len(image.pixels), np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)


def paint_room(low, path, size, samples):
    """Bake the real room onto the simple one: colour, light and glow apart, so only light is smoothed."""
    scene = bpy.context.scene
    m = bpy.data.materials.new("Target")
    m.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(m)
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    m.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    for ob in scene.objects:
        if ob.type in {"MESH", "CURVE"} and ob is not low and ob.name not in {"Track", "Props", "Words"}:
            ob.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    (good, owner), got, started = inside(low, size), {}, time.time()
    for name, kind, passes, n in (("colour", "DIFFUSE", {"COLOR"}, min(12, 2 * samples)), ("light", "DIFFUSE", {"DIRECT", "INDIRECT"}, samples), ("glow", "EMIT", None, min(4, samples))):
        image = bpy.data.images.new(name, size, size, float_buffer=True, alpha=False)
        image.colorspace_settings.name = "Linear Rec.709"
        node.image = image
        bake(kind, passes, n, use_selected_to_active=True, cage_extrusion=0.22, margin=0)
        got[name] = np.ones((size, size, 4), np.float32)
        got[name][..., :3] = pixels(image)[..., :3]
        if name == "light":
            done = soften(got[name], owner)
        got[name][..., :3] = spread(got[name], good)
        if name == "light":
            image.pixels.foreach_set(got[name].ravel())
            clean = denoise(image)
            clean[done] = got[name][done]
            got[name][..., :3] = spread(clean, good)
        print("baked", name, round(time.time() - started), "s", flush=True)
    total = got["colour"] * got["light"] + got["glow"]
    total[..., 3] = 1
    final = bpy.data.images.new("final", size, size, float_buffer=True, alpha=False)
    final.colorspace_settings.name = "Linear Rec.709"
    final.pixels.foreach_set(total.ravel())
    s = scene.render.image_settings
    s.file_format, s.color_mode = "PNG", "RGB"
    final.save_render(path, scene=scene)


def lifted(ob, shrink):
    """The same faces, each pulled in a little and held just off the surface: corners that touch
    something would otherwise come out black, and drag the whole face with them."""
    me = ob.data
    verts, faces = [], []
    for p in me.polygons:
        faces.append(range(len(verts), len(verts) + p.loop_total))
        verts += [me.vertices[v].co.lerp(p.center, shrink) + p.normal * 0.015 for v in p.vertices]
    copy = bpy.data.meshes.new("Lifted")
    copy.from_pydata(verts, [], faces)
    copy.materials.append(kit.material("white", "#ffffff", 1.0))
    copy.color_attributes.active_color = copy.color_attributes.new("Light", "FLOAT_COLOR", "CORNER")
    out = kit.link(bpy.data.objects.new("Lifted", copy))
    for c in ob.users_collection:  # a lamp for some objects only must light their copies too
        if out.name not in c.objects:
            c.objects.link(out)
    # Seen by camera rays, of which a bake has none: what no ray can see at all is not baked either.
    for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(out, "visible_" + ray, False)
    return out


def paint_corners(obs, samples):
    """Light per corner of each (object, shrink): all of it, and the sun's own share."""
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="DESELECT")
    copies = [lifted(ob, shrink) for ob, shrink in obs]
    for c in copies:
        c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]

    def read(c):
        out = np.empty(len(c.data.loops) * 4, np.float32)
        c.data.color_attributes["Light"].data.foreach_get("color", out)
        return out.reshape(-1, 4)[:, :3]

    bake("DIFFUSE", {"DIRECT", "INDIRECT"}, samples, target="VERTEX_COLORS")
    every = [read(c) for c in copies]
    # Everything off but the sun, first bounce only.
    dark = [o for o in scene.objects if o.type == "LIGHT" and o.data.type != "SUN"]
    world, scene.world = scene.world, None
    glows = [kit.Nodes(m).bsdf.inputs["Emission Strength"] for m in bpy.data.materials if m.node_tree]
    strengths = [g.default_value for g in glows]
    for o in dark:
        o.hide_render = True
    for g in glows:
        g.default_value = 0
    bake("DIFFUSE", {"DIRECT"}, max(4, samples // 4), target="VERTEX_COLORS")
    direct = [read(c) for c in copies]
    scene.world = world
    for o in dark:
        o.hide_render = False
    for g, v in zip(glows, strengths):
        g.default_value = v
    for c in copies:
        bpy.data.objects.remove(c)
    return every, direct


def colour_of(m):
    """The colour a material has in the app: its base colour, or the paler end of its grain."""
    if m.name.startswith("trackwood"):
        return kit.rgb("#e8bd80")[:3]
    if m.name.startswith("cardboard"):
        return kit.rgb("#c8955c")[:3]
    return tuple(m.diffuse_color)[:3]


def finish(ob, light, picture=False):
    """Turn light and material colours into the one colour layer that the app draws."""
    me = ob.data
    tones = np.array([colour_of(m) for m in me.materials] or [(1, 1, 1)], np.float32)
    index = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("material_index", index)
    per = np.repeat(tones[index], [p.loop_total for p in me.polygons], axis=0)
    value = light if picture else light * per
    value = np.clip(value / BRIGHTEST, 0, 1)
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    attr.data.foreach_set("color", np.concatenate([value, np.ones((len(value), 1), np.float32)], 1).ravel())
    me.materials.clear()
    me.materials.append(kit.material("painted", "#ffffff", 1.0))
    return ob


# ---------------------------------------------------------------- putting it together

def cells(ob, name, size=26.0):
    """Cut a mesh into blocks by place, so the app can skip those out of view."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    groups = {}
    for f in bm.faces:
        c = f.calc_center_median()
        key = tuple(int(math.floor(v / size)) for v in c) if max(map(abs, c)) < 60 else "outside"
        groups.setdefault(key, []).append(f.index)
    bm.free()
    out = []
    for i, faces in enumerate(groups.values()):
        keep = set(faces)
        part = bmesh.new()
        part.from_mesh(ob.data)
        bmesh.ops.delete(part, geom=[f for f in part.faces if f.index not in keep], context="FACES")
        me = bpy.data.meshes.new(f"{name}{i}")
        part.to_mesh(me)
        part.free()
        for m in ob.data.materials:
            me.materials.append(m)
        out.append(kit.link(bpy.data.objects.new(f"{name}{i}", me)))
    bpy.data.objects.remove(ob)
    return out


def fused(name, obs):
    """One mesh from many objects that still looks the same: the materials' grain and weave follow
    each object's own coordinates, so those are kept as data. Baking is far faster with one mesh."""
    r = kit.rnd(3)
    dg = bpy.context.evaluated_depsgraph_get()
    made = []
    for ob in obs:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        if not len(me.polygons):
            continue
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get("co", co)
        me.attributes.new("own_place", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", co)
        me.attributes.new("own_number", "FLOAT", "POINT").data.foreach_set("value", np.full(n, r.random(), np.float32))
        me.attributes.new("own_colour", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.tile(np.array(ob.color, np.float32), n))
        new = bpy.data.objects.new(name, me)
        new.matrix_world = ob.matrix_world.copy()
        made.append(new)
    for ob in obs:
        bpy.data.objects.remove(ob)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in made:
        kit.link(ob).select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.join()
    for m in bpy.data.materials:
        if not m.node_tree or m.name.startswith("backdrop"):
            continue
        for node in list(m.node_tree.nodes):
            for output, data, socket in (("Object", "own_place", "Vector"), ("Random", "own_number", "Fac"), ("Color", "own_colour", "Color")):
                if node.type != ("TEX_COORD" if output == "Object" else "OBJECT_INFO"):
                    continue
                for link in list(node.outputs[output].links):
                    read = m.node_tree.nodes.new("ShaderNodeAttribute")
                    read.attribute_name = data
                    m.node_tree.links.new(read.outputs[socket], link.to_socket)
    return made[0]


def joined(name, obs):
    """One mesh from many, materials kept."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    mats, bm = [], bmesh.new()
    for ob in obs:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        me.transform(ob.matrix_world)
        remap = []
        for m in me.materials:
            if m not in mats:
                mats.append(m)
            remap.append(mats.index(m))
        me.polygons.foreach_set("material_index", [remap[p.material_index] if remap else 0 for p in me.polygons])
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    for ob in obs:
        bpy.data.objects.remove(ob)
    return kit.link(bpy.data.objects.new(name, me))


def real_room():
    """The furnished room at sunset, with the track in it. Returns the track, what holds it up and the letters."""
    kit.reset()
    _, coll = room.build(**OPEN)
    room.light_room("dusk", coll)
    for ob in bpy.data.objects:  # stands in for the shine that a bake leaves out
        if ob.type == "LIGHT" and ob.name.startswith(("Fill", "Ceiling")):
            ob.data.energy *= SOFTER
    frames, length = route.samples()
    s = sets.Set(room.stage("Ride", 0, 0, 0))
    toys(s)
    # The letters are drawn as they are instead of painted on the room, so they get few corners.
    signs, words = [], []
    for few in (False, True):
        with simple_shapes() if few else contextlib.nullcontext():
            made = [o for g in station(s, frames) for o in kit.descendants(g) if o.type in {"MESH", "CURVE"}]
        for o in made:
            if o.name.startswith("Words") == few:
                (words if few else signs).append(o)
            else:
                bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    verts, faces = [], []
    for ob in bpy.data.objects:
        if ob.type in {"MESH", "CURVE"} and not ob.name.startswith(("Backdrop", "Hill", "Cloud")):
            me = ob.evaluated_get(dg).to_mesh()
            base = len(verts)
            verts += [ob.matrix_world @ v.co for v in me.vertices]
            faces += [[base + v for v in p.vertices] for p in me.polygons]
            ob.evaluated_get(dg).to_mesh_clear()
    solid = BVHTree.FromPolygons(verts, faces)
    rails = kit.link(track(frames, length))
    before = set(bpy.data.objects)
    towers(s, frames, solid)
    rest = joined("Props", [o for o in bpy.data.objects if o not in before and o.type in {"MESH", "CURVE"}])
    words, signs = joined("Words", words), fused("Signs", signs)
    fused("Everything", [o for o in bpy.data.objects if o.type in {"MESH", "CURVE"} and o not in (rails, rest, words, signs) and not o.name.startswith("Backdrop")])
    station_lamp(s, frames, [signs, words])
    return frames, length, rails, rest, words


def along(rails, light, frames, every=2):
    """What falls on the top of the track at each sample: used to light the live train."""
    width = len(section())
    rings = len(rails.data.polygons) // width
    per = light.reshape(rings, width, 4, 3)[:, 6].mean(axis=1)  # face 6 is the middle of the top
    k = np.arange(len(frames)) / every
    a = np.floor(k).astype(int) % rings
    t = (k - np.floor(k))[:, None]
    mixed = per[a] * (1 - t) + per[(a + 1) % rings] * t
    soft = np.zeros_like(mixed)
    weights = [1, 2, 3, 4, 3, 2, 1]
    for i, w in enumerate(weights):
        soft += np.roll(mixed, i - 3, axis=0) * w / sum(weights)
    return soft


def path_data(name, frames, length, glow=None, sun=None):
    """An empty that carries the path, in the app's axes; see RideData in src/ride/timetable.ts."""
    rows = []
    for i, f in enumerate(frames):
        x, y, z = f["at"]
        light = (*glow[i], sun[i].max()) if glow is not None else (1, 1, 1, 0)
        rows.append([round(float(v), 3) for v in (x, z, -y, f["pace"], f["bank"], *light)])
    e = kit.empty(name)
    e["ride"] = json.dumps(dict(length=round(length, 4), brightest=BRIGHTEST, frames=rows), separators=(",", ":"))
    return e


def build(folder, picture, size, samples):
    """Everything the app needs for the ride. Returns the objects for train.glb."""
    frames, length = route.samples()
    # Nothing outlives the reset in real_room(), so the simple room waits in a file of its own.
    low = prune(simple_room(furnish), eyes(frames))
    unwrap(low, size)
    store = os.path.join(folder, "simple-room.blend")
    bpy.data.libraries.write(store, {low})
    frames, length, rails, rest, words = real_room()
    with bpy.data.libraries.load(store) as (source, target):
        target.objects = ["Room"]
    low = kit.link(target.objects[0])
    matte()
    studio.setup(bpy.context.scene, 64, 64, samples)
    low.hide_render = True
    (rail_light, rest_light, word_light), (rail_sun, *_) = paint_corners([(rails, 0.02), (rest, 0.12), (words, 0.02)], 160)  # few corners, and no denoiser to help them
    low.hide_render = False
    paint_room(low, picture, size, samples)
    glow, sun = along(rails, rail_light, frames), along(rails, rail_sun, frames)
    path = path_data("Path", frames, length, glow, sun)
    finish(rails, rail_light, picture=True)
    finish(rest, rest_light)
    finish(words, word_light)
    low.data.materials.clear()
    low.data.materials.append(kit.material("painted", "#ffffff", 1.0))
    for a in [a.name for a in low.data.attributes if a.name in {"part", "near"}]:
        low.data.attributes.remove(low.data.attributes[a])
    out = [*cells(low, "Room"), *cells(rails, "Track", 22.0), *cells(rest, "Props", 22.0), words]
    for ob in out:
        ob.data.calc_loop_triangles()
    print("triangles", {k: sum(len(o.data.loop_triangles) for o in out if o.name.startswith(k)) for k in ("Room", "Track", "Props", "Words")}, "meshes", len(out))
    return out, path
