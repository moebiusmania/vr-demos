"""The bedroom. Modelled in real metres and scaled 16x, because the visitor is toy-sized:
an eye height of 1.6 m in VR is 10 cm above this floor.

Room: x -2.4..2.4, y -2.4..2.6 (window wall), z 0..2.7.
"""
import math

import bmesh
import bpy
from mathutils import Vector, noise

import kit
import studio
from kit import (ball, cardboard, circle, empty, fabric, lathe, lettering, material, place, plastic,
                 rbox, rcyl, rect, rounded, slab, star, torus, tube, wood)

SCALE = 16
W, BACK, FRONT, H = 2.4, 2.6, -2.4, 2.7
WIN = dict(x=0.35, w=1.35, z0=0.98, z1=2.12)
TOYS = ["#ff5b4a", "#ffc42e", "#2f7fd6", "#4cc38a", "#ff8fb0", "#8a63d2", "#12b5ae", "#ff8a2b"]
PAGE = "#fff1d6"


def toy(i, rough=0.3):
    c = TOYS[i % len(TOYS)]
    return plastic("toy_" + c[1:], c, rough)


def build(seed=4, doors=(4,), cushions=(0, 0, 0.05)):
    """doors: the sides of the teepee left open, by number. cushions: shift of the pile inside it, and how much each lies above the last."""
    r = kit.rnd(seed)
    coll = kit.collection("Room")
    root = empty("RoomRoot", scale=SCALE, coll=coll)

    def put(ob, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, scale=None):
        return place(ob, loc, rot, parent or root, coll, scale)

    def copy(ob, loc, rot=(0, 0, 0), parent=None, scale=None):
        return put(bpy.data.objects.new(ob.name, ob.data), loc, rot, parent, scale)

    shell(put, copy, r)
    window(put)
    bed(put, r)
    nightstand(put, coll)
    desk(put, r, coll)
    shelf(put, r, coll)
    rocket(put, coll)
    teepee(put, r, coll, doors, cushions)
    teddy(put, coll)
    mobile(put, coll)
    fairy_lights(put, copy)
    rug(put, (-0.38, 0.16))
    door(put)
    chest(put, r, coll)
    pictures(put)
    return root, coll


def shell(put, copy, r):
    boards = wood("floor", "#d9995a", "#a9652f", 1.0, 0.32, 0.35, vary=0.22)
    lengths = [0.85, 1.05, 1.3]
    planks = [rbox("Plank", (n, 0.117, 0.03), boards, 0.0035, 3) for n in lengths]
    for i in range(41):
        y, x = FRONT + 0.06 + i * 0.1225, -W - r.random() * 0.8
        while x < W:
            k = r.randrange(3)
            copy(planks[k], (x + lengths[k] / 2, y, -0.015), (0, 0, math.pi * r.randrange(2)))
            x += lengths[k] + 0.003
    put(rbox("Subfloor", (5, 5.2, 0.05), material("gap", "#2b160c", 0.9), 0), (0, 0.1, -0.06))

    paint = material("wall", "#3f93a6", 0.75)
    n = kit.Nodes(paint)
    mottling = n.add("ShaderNodeTexNoise", Vector=n.coords(), Scale=2.5, Detail=4.0)
    n.set(n.bsdf, "Base Color", n.ramp(mottling.outputs[0], (0.3, kit.rgb("#378799")), (0.7, kit.rgb("#4a9fb1"))))
    cream = material("trim", "#f6e6cb", 0.45, coat=0.2)
    white = material("ceiling", "#f3ead9", 0.9)
    t = 0.08
    put(rbox("Ceiling", (5, 5.2, t), white, 0), (0, 0.1, H + t / 2))
    put(rbox("WallL", (t, 5.2, H), paint, 0), (-W - t / 2, 0.1, H / 2))
    put(rbox("WallR", (t, 5.2, H), paint, 0), (W + t / 2, 0.1, H / 2))
    put(rbox("WallF", (5, t, H), paint, 0), (0, FRONT - t / 2, H / 2))
    x0, x1 = WIN["x"] - WIN["w"] / 2, WIN["x"] + WIN["w"] / 2
    for name, ax, bx, az, bz in (("L", -2.5, x0, 0, H), ("R", x1, 2.5, 0, H), ("B", x0, x1, 0, WIN["z0"]), ("T", x0, x1, WIN["z1"], H)):
        put(rbox("WallB" + name, (bx - ax, t, bz - az), paint, 0), ((ax + bx) / 2, BACK + t / 2, (az + bz) / 2))

    # Wainscot, rails and skirting on all four walls.
    slat = rbox("Slat", (0.092, 0.02, 0.72), cream, 0.007, 3)
    for wall, length, at in (("B", 4.8, lambda s: ((s, BACK - 0.008, 0.46), 0)), ("F", 4.8, lambda s: ((s, FRONT + 0.008, 0.46), 0)),
                             ("L", 5.0, lambda s: ((-W + 0.008, s + 0.1, 0.46), math.pi / 2)), ("R", 5.0, lambda s: ((W - 0.008, s + 0.1, 0.46), math.pi / 2))):
        for i in range(int(length / 0.096)):
            loc, rz = at(-length / 2 + 0.048 + i * 0.096)
            copy(slat, loc, (0, 0, rz))
        for z, h, d in ((0.07, 0.14, 0.05), (0.84, 0.05, 0.055)):
            loc, rz = at(0)
            put(rbox("Rail" + wall, (length, d, h), cream, 0.014), (loc[0], loc[1], z), (0, 0, rz))

    # Stencilled stars on the painted part of the walls, glow stars on the ceiling.
    stencil = material("stencil", "#8fd0cf", 0.7)
    big = slab("StencilStar", [rounded(star(0.05, 0.52), 0.012)], 0.003, stencil, 0.001, 1)
    dot = slab("StencilDot", [circle(0.012, n=20)], 0.003, stencil, 0.001, 1)
    for row in range(7):
        for i in range(13):
            s, z = -2.3 + i * 0.385 + (row % 2) * 0.19, 1.02 + row * 0.25
            shape = big if (row + i) % 2 == 0 else dot
            tilt = r.uniform(-0.4, 0.4)
            if abs(s) < W - 0.05:
                if not (x0 - 0.35 < s < x1 + 0.35):
                    copy(shape, (s, BACK - 0.002, z), (0, tilt, 0))
                copy(shape, (s, FRONT + 0.002, z), (0, tilt, math.pi))
            copy(shape, (-W + 0.002, s + 0.1, z), (0, tilt, math.pi / 2))
            copy(shape, (W - 0.002, s + 0.1, z), (0, tilt, -math.pi / 2))
    glow = material("glowstar", "#e9f7c0", 0.6, emit="#b8ff8a", strength=0.0)
    for i in range(46):
        s = slab("GlowStar", [rounded(star(r.uniform(0.028, 0.07), 0.5), 0.008)], 0.006, glow, 0.002, 1) if i < 6 else None
        base = s or bpy.data.objects[f"GlowStar{'' if i % 6 == 0 else f'.{i % 6:03d}'}"]
        loc, rot = (r.uniform(-2.2, 2.2), r.uniform(-2.2, 2.4), H - 0.004), (-math.pi / 2, 0, r.uniform(0, 6))
        put(s, loc, rot) if s else copy(base, loc, rot)


def window(put):
    cream = bpy.data.materials["trim"]
    x, w, z0, z1 = WIN["x"], WIN["w"], WIN["z0"], WIN["z1"]
    h, zc = z1 - z0, (z0 + z1) / 2
    for s in (-1, 1):
        put(rbox("Jamb", (0.09, 0.14, h + 0.16), cream, 0.018), (x + s * (w / 2 + 0.01), BACK - 0.01, zc))
        put(rbox("Muntin", (0.028, 0.035, h), cream, 0.008), (x + s * w / 6, BACK + 0.02, zc))
    put(rbox("Head", (w + 0.2, 0.15, 0.1), cream, 0.02), (x, BACK - 0.01, z1 + 0.03))
    put(rbox("Sill", (w + 0.28, 0.26, 0.055), cream, 0.022), (x, BACK - 0.06, z0 - 0.015))
    put(rbox("Bar", (w, 0.035, 0.028), cream, 0.008), (x, BACK + 0.02, zc + 0.12))

    brass = material("rod", "#e2a34a", 0.3, metal=1.0)
    rod = put(tube("Rod", [(x - 1.12, BACK - 0.12, z1 + 0.17), (x + 1.12, BACK - 0.12, z1 + 0.17)], 0.016, brass, smooth=False))
    for s in (-1, 1):
        put(ball("Finial", 0.036, brass, 24, 12), (x + s * 1.14, BACK - 0.12, z1 + 0.17))
        curtain(put, x + s * 0.86, s)


def curtain(put, cx, side):
    cloth = fabric("curtain", "#f2a531", 90, 0.85, 0.2)
    kit.Nodes(cloth).set(kit.Nodes(cloth).bsdf, "Transmission Weight", 0.0)
    bm = bmesh.new()
    cols, rows, top, bottom = 120, 26, WIN["z1"] + 0.2, 0.74
    grid = []
    for j in range(rows + 1):
        t = j / rows
        z = top + (bottom - top) * t
        gather = 1 - 0.42 * math.exp(-((t - 0.62) / 0.16) ** 2)  # pulled in by the tie-back
        lean = side * 0.1 * math.exp(-((t - 0.62) / 0.2) ** 2)
        row = []
        for i in range(cols + 1):
            u = i / cols - 0.5
            fold = math.sin(u * 2 * math.pi * 7 + 0.6 * math.sin(3 * t)) * (0.032 + 0.018 * t) * (1.25 - 0.3 * gather)
            row.append(bm.verts.new((cx + lean + u * 0.46 * gather, BACK - 0.12 + fold, z)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for i in range(cols):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    ob = put(kit.mesh_object("Curtain", bm, cloth))
    ob.modifiers.new("Thick", "SOLIDIFY").thickness = 0.006
    put(torus("Tie", 0.145, 0.018, fabric("tie", "#ff5b4a", 120), 48, 12), (cx + side * 0.1, BACK - 0.12, top + (bottom - top) * 0.62), scale=(1, 0.52, 1.6))


def bed(put, r):
    frame = wood("bedwood", "#f0c58b", "#c98f50", 1.3, 0.4, 0.25)
    x0, x1, y0, y1 = -2.36, -1.36, 0.42, 2.5
    cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    arch = rounded([(-w / 2 - 0.03, 0), (w / 2 + 0.03, 0), (w / 2 + 0.03, 0.72), (0.2, 1.02), (-0.2, 1.02), (-w / 2 - 0.03, 0.72)], 0.16, 10)
    put(slab("Headboard", [arch], 0.07, frame, 0.025, 4), (cx, y1 + 0.02, 0))
    low = rounded([(-w / 2 - 0.03, 0), (w / 2 + 0.03, 0), (w / 2 + 0.03, 0.42), (0.2, 0.58), (-0.2, 0.58), (-w / 2 - 0.03, 0.42)], 0.12, 10)
    put(slab("Footboard", [low], 0.07, frame, 0.025, 4), (cx, y0 - 0.02, 0))
    for x in (x0, x1):
        put(rbox("Siderail", (0.045, d, 0.16), frame, 0.018), (x, cy, 0.24))
        for y in (y0 - 0.02, y1 + 0.02):
            put(ball("Bedknob", 0.055, toy(0), 32, 16), (x + (0.02 if x == x1 else -0.01), y, 0.47 if y < 1 else 0.77))
    put(rbox("Mattress", (w - 0.04, d - 0.08, 0.24), fabric("mattress", "#f7efe2", 80), 0.07, 6), (cx, cy, 0.38))

    # Patchwork duvet: one lumpy sheet, coloured per patch, falling over the side.
    colours = ["#ff6f5e", "#ffd35c", "#5bb8d6", "#fbeed6", "#7dcfa0", "#f59ab5", "#4a78c9"]
    mats = [fabric("patch_" + c[1:], c, 70, 0.88, 0.25) for c in colours]
    bm = bmesh.new()
    nx, ny, pitch = 72, 96, 8
    length, width = 1.52, w + 0.52
    rows = []
    for j in range(ny + 1):
        y = y0 + 0.04 + length * j / ny
        row = []
        for i in range(nx + 1):
            s = -0.05 + width * i / nx  # distance across the bed; past the edge it hangs
            edge = w + 0.03
            quilt = 0.022 * (abs(math.sin(math.pi * i / pitch)) * abs(math.sin(math.pi * j / pitch))) ** 0.45
            lump = 0.045 * noise.noise(Vector((s * 2.2, y * 2.0, 3.0))) + 0.02 * noise.noise(Vector((s * 6, y * 5, 7.0)))
            if s < edge:
                p = (x0 + s, y, 0.52 + quilt + lump - 0.05 * max(0, (s - edge + 0.12) / 0.12) ** 2)
            else:
                drop = s - edge
                wave = 0.022 * math.sin(y * 21) * min(1, drop / 0.2)
                p = (x0 + edge + 0.04 * min(1, drop / 0.05) + quilt + wave + 0.4 * lump, y, 0.47 - drop)
            row.append(bm.verts.new(p))
        rows.append(row)
    order = [[r.randrange(len(mats)) for _ in range(nx // pitch + 1)] for _ in range(ny // pitch + 1)]
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
            f.material_index = order[j // pitch][i // pitch]
    duvet = kit.mesh_object("Duvet", bm)
    for m in mats:
        duvet.data.materials.append(m)
    put(duvet)
    mod = duvet.modifiers.new("Thick", "SOLIDIFY")
    mod.thickness, mod.offset = 0.045, 0
    kit.subdivide(duvet, 1)
    for i, (px, tilt, c) in enumerate(((cx - 0.2, -0.75, "#fff6e6"), (cx + 0.24, -0.62, "#ffd98a"))):
        pillow(put, (px, y1 - 0.27 - i * 0.03, 0.66), (tilt, 0.05 * (1 - 2 * i), 0.1 - 0.25 * i), fabric("pillow_" + c[1:], c, 90, 0.9, 0.2))


def pillow(put, loc, rot, mat, size=(0.52, 0.36, 0.15), parent=None):
    bm = bmesh.new()
    n = 20
    grids = []
    for side in (-1, 1):
        g = []
        for j in range(n + 1):
            v = 2 * j / n - 1
            row = []
            for i in range(n + 1):
                u = 2 * i / n - 1
                puff = ((1 - u ** 4) * (1 - v ** 4)) ** 0.42
                pinch = 1 - 0.07 * (1 - abs(u)) * abs(v) ** 3
                pinch2 = 1 - 0.07 * (1 - abs(v)) * abs(u) ** 3
                row.append(bm.verts.new((u * size[0] / 2 * pinch2, v * size[1] / 2 * pinch, side * size[2] / 2 * puff)))
            g.append(row)
        for a, b in zip(g, g[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        grids.append(g)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0:  # it guesses which side is out, and is sometimes wrong
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return put(kit.mesh_object("Pillow", bm, mat), loc, rot, parent)


def nightstand(put, coll):
    m = plastic("stand", "#ff7c5c", 0.4)
    x, y = -1.08, 2.33
    put(rbox("Stand", (0.44, 0.4, 0.36), m, 0.035, 5), (x, y, 0.32))
    put(rbox("StandTop", (0.49, 0.45, 0.035), bpy.data.materials["bedwood"], 0.014), (x, y, 0.515))
    put(rbox("Drawer", (0.36, 0.03, 0.13), material("drawer", "#ffd9b8", 0.5), 0.014), (x, y - 0.2, 0.36))
    put(ball("DrawerKnob", 0.022, toy(1), 24, 12), (x, y - 0.235, 0.36))
    for sx in (-1, 1):
        for sy in (-1, 1):
            put(rcyl("Leg", 0.022, 0.16, bpy.data.materials["bedwood"], 0.006, 20), (x + sx * 0.17, y + sy * 0.15, 0))
    # Lamp: a stack of pebbles under a pleated shade.
    lamp = empty("Lamp", (x - 0.04, y + 0.03, 0.532), parent=None, coll=coll)
    put(lamp, lamp.location) if lamp.name not in coll.objects else setattr(lamp, "parent", bpy.data.objects["RoomRoot"])
    glaze = material("glaze", "#2b9ea0", 0.18, coat=0.8)
    put(lathe("LampBase", [(0, 0), (0.075, 0), (0.08, 0.012), (0.066, 0.03), (0.05, 0.036), (0.078, 0.065), (0.084, 0.09), (0.07, 0.118), (0.045, 0.13), (0.06, 0.15), (0.064, 0.166), (0.05, 0.186), (0.022, 0.196), (0.014, 0.21), (0.012, 0.27), (0, 0.27)], glaze, 56), parent=lamp)
    shade = material("lampshade", "#ffe9bf", 0.8, emit="#ffb45e", strength=0.0)
    ob = put(lathe("Shade", [(0.165, 0.2), (0.168, 0.205), (0.105, 0.42), (0.1, 0.42)], shade, 120, (40, 0.018)), parent=lamp)
    ob.modifiers.new("Thick", "SOLIDIFY").thickness = 0.004
    clock(put, (x + 0.13, y - 0.1, 0.533), coll)


def clock(put, loc, coll):
    c = empty("Clock", loc, rot=(0, 0, 0.25), parent=bpy.data.objects["RoomRoot"], coll=coll)
    red, white, ink = toy(0), material("dial", "#fffaf0", 0.4), material("inkline", "#33243d", 0.5)
    face = (math.pi / 2, 0, 0)
    put(rcyl("ClockBody", 0.058, 0.05, red, 0.014), (0, 0.025, 0.07), face, c)
    put(rcyl("Dial", 0.047, 0.004, white, 0.001), (0, -0.0245, 0.07), face, c)
    for a, n in ((0.6, 0.026), (-1.0, 0.036)):
        put(rbox("Hand", (0.005, 0.002, n), ink, 0.0008), (math.sin(a) * n / 2, -0.03, 0.07 + math.cos(a) * n / 2), (0, a, 0), c)
    for s in (-1, 1):
        put(ball("Bell", 0.027, material("brass_room", "#ffc35a", 0.25, metal=1.0), 24, 12, (1, 1, 0.7)), (s * 0.034, 0, 0.133), (0, s * 0.5, 0), c)
        put(rcyl("ClockFoot", 0.008, 0.03, red, 0.003, 16), (s * 0.034, 0, 0), (0, -s * 0.35, 0), c)


DESK_Z = 0.72


def desk(put, r, coll):
    top = wood("desktop", "#d98f4e", "#9c5526", 1.6, 0.34, 0.3)
    body = plastic("deskpaint", "#fbe7c8", 0.45)
    x0, x1, y0, y1 = -0.45, 1.25, 1.88, 2.5
    put(rbox("DeskTop", (x1 - x0, y1 - y0, 0.045), top, 0.018, 5), ((x0 + x1) / 2, (y0 + y1) / 2, DESK_Z - 0.0225))
    for x in (x0 + 0.08, x1 - 0.08):
        for y in (y0 + 0.07, y1 - 0.07):
            put(rcyl("DeskLeg", 0.034, DESK_Z - 0.04, top, 0.01, 24, top=1.15), (x, y, 0))
    put(rbox("DeskDrawers", (0.42, 0.5, 0.5), body, 0.025), (x1 - 0.34, (y0 + y1) / 2 + 0.03, 0.42))
    for i in range(3):
        put(rbox("DeskDrawer", (0.36, 0.03, 0.135), toy([6, 1, 0][i], 0.4), 0.014), (x1 - 0.34, y0 + 0.08, 0.26 + i * 0.155))
        put(ball("DeskKnob", 0.018, body, 20, 10), (x1 - 0.34, y0 + 0.055, 0.26 + i * 0.155))
    # Chair, pushed back a little.
    chair = empty("Chair", (0.98, 1.92, 0), rot=(0, 0, -0.15), parent=bpy.data.objects["RoomRoot"], coll=coll)
    seat = plastic("chair", "#4cc38a", 0.4)
    put(rbox("Seat", (0.38, 0.36, 0.045), seat, 0.02, 5), (0, 0, 0.42), parent=chair)
    for sx in (-1, 1):
        for sy in (-1, 1):
            put(tube("ChairLeg", [(sx * 0.13, sy * 0.12, 0.41), (sx * 0.18, sy * 0.17, 0.01)], 0.018, top, smooth=False), parent=chair)
        put(tube("ChairPost", [(sx * 0.14, -0.15, 0.42), (sx * 0.15, -0.2, 0.74)], 0.016, top, smooth=False), parent=chair)
    put(rbox("ChairBack", (0.38, 0.035, 0.14), seat, 0.016, 5), (0, -0.2, 0.76), (0.12, 0, 0), chair)


def shelf(put, r, coll):
    m = plastic("shelfpaint", "#f7d9a8", 0.45)
    x, y0, y1, h, d = W - 0.17, 0.55, 1.95, 1.75, 0.3
    for y in (y0, (y0 + y1) / 2, y1):
        put(rbox("ShelfSide", (d, 0.035, h), m, 0.012), (x, y, h / 2))
    levels = [0.08, 0.5, 0.92, 1.32, h]
    for z in levels:
        put(rbox("ShelfBoard", (d, y1 - y0 + 0.03, 0.035), m, 0.012), (x, (y0 + y1) / 2, z))
    put(rbox("ShelfBack", (0.02, y1 - y0, h), material("shelfback", "#ef8f5b", 0.7), 0), (W - 0.02, (y0 + y1) / 2, h / 2))
    for li, z in enumerate(levels[:-1]):
        for half in range(2):
            y = y0 + 0.04 + half * (y1 - y0) / 2
            end = y + (y1 - y0) / 2 - 0.09
            if (li + half) % 2 == 0:  # a run of books, the last one leaning
                while y < end - 0.06:
                    t, hh = r.uniform(0.022, 0.05), r.uniform(0.2, 0.31)
                    put(rbox("ShelfBook", (r.uniform(0.18, 0.23), t, hh), toy(r.randrange(8), 0.55), 0.007, 3), (x - 0.02, y + t / 2, z + 0.018 + hh / 2))
                    y += t + 0.003
                put(rbox("ShelfBook", (0.2, 0.03, 0.25), toy(r.randrange(8), 0.55), 0.007, 3), (x - 0.02, y + 0.05, z + 0.14), (-0.28, 0, 0))
            else:
                c = (y + end) / 2
                k = (li * 2 + half) % 4
                if k == 1:  # globe
                    put(rcyl("GlobeFoot", 0.06, 0.02, toy(1), 0.008), (x - 0.02, c, z + 0.018))
                    put(ball("Globe", 0.095, toy(2), 40, 20), (x - 0.02, c, z + 0.145))
                    put(torus("GlobeRing", 0.108, 0.006, toy(1), 48, 8), (x - 0.02, c, z + 0.145), (math.pi / 2, 0.4, math.pi / 2))
                    put(ball("Land", 0.06, toy(3), 24, 12, (0.5, 1.1, 1)), (x - 0.082, c + 0.02, z + 0.165))
                elif k == 3:  # robot
                    put(rbox("BotBody", (0.09, 0.13, 0.13), toy(6), 0.02), (x - 0.03, c, z + 0.11))
                    put(rbox("BotHead", (0.08, 0.1, 0.075), toy(1), 0.018), (x - 0.03, c, z + 0.225))
                    for s in (-1, 1):
                        put(ball("BotEye", 0.015, material("boteye", "#fff7dd", 0.2, emit="#fff0c0", strength=0.6), 16, 8), (x - 0.07, c + s * 0.024, z + 0.23))
                        put(rcyl("BotLeg", 0.02, 0.04, toy(0), 0.006, 20), (x - 0.03, c + s * 0.035, z + 0.018))
                else:
                    for i in range(3):
                        put(rbox("ShelfBlock", (0.085,) * 3, toy(li * 3 + i, 0.4), 0.012), (x - 0.03, c + (i - 1) * 0.1 if i < 2 else c - 0.05, z + 0.061 + (0.086 if i == 2 else 0)), (0, 0, 0.2 * i))
    put(ball("ShelfTopBall", 0.12, toy(0), 40, 20), (x, y0 + 0.25, h + 0.137))
    put(rbox("ShelfBox", (0.26, 0.4, 0.2), cardboard(), 0.008, 2), (x, y1 - 0.3, h + 0.118), (0, 0, 0.12))


def rocket(put, coll):
    """A rocket built from boxes: the reason any of this is made of cardboard."""
    card, red, tape = cardboard(), material("paint_red", "#f2503f", 0.7), material("tape", "#e8d7a8", 0.35, alpha=1)
    k = empty("Rocket", (1.72, -1.35, 0), rot=(0, 0, -0.85), parent=bpy.data.objects["RoomRoot"], coll=coll)
    body = [(0, 0.12), (0.27, 0.12), (0.31, 0.3), (0.32, 0.6), (0.3, 0.9), (0.26, 1.1), (0, 1.1)]
    ob = put(lathe("RocketBody", body, card, 10), parent=k)
    kit.shade(ob, 20)
    nose = put(lathe("RocketNose", [(0.262, 1.1), (0.27, 1.115), (0.2, 1.32), (0.1, 1.5), (0.015, 1.6), (0, 1.6)], red, 10), parent=k)
    kit.shade(nose, 20)
    put(ball("RocketTip", 0.035, toy(1), 24, 12), (0, 0, 1.61), parent=k)
    fin = rounded([(0, 0.52), (0.26, 0.2), (0.3, -0.04), (0.2, 0.0), (0, 0.1)], 0.04)
    for i in range(4):
        a = math.pi / 2 * i + math.pi / 4
        put(slab("Fin", [fin], 0.028, red, 0.005, 2), (0.27 * math.cos(a), 0.27 * math.sin(a), 0.04), (0, 0, a), k)
    put(torus("Porthole", 0.125, 0.026, toy(1), 48, 12), (0, -0.3, 0.72), (math.pi / 2, 0, 0), k)
    put(rcyl("Glass", 0.12, 0.012, material("glass", "#8fd8ee", 0.08, coat=1.0), 0.004), (0, -0.295, 0.72), (math.pi / 2, 0, 0), k)
    for z, a in ((0.34, 0.03), (1.0, -0.04)):
        put(rbox("Tape", (0.36, 0.006, 0.055), tape, 0.002, 2), (0.02, -0.302, z), (0, a, 0), k)
    put(slab("RocketStar", [rounded(star(0.06, 0.5), 0.01)], 0.012, toy(1), 0.004), (0, -0.312, 0.48), parent=k)


def teepee(put, r, coll, doors, cushions):
    canvas = fabric("canvas", "#f7ead0", 60, 0.9, 0.3)
    pole = wood("pole", "#d9a566", "#a9703a", 1.5)
    k = empty("Teepee", (-1.55, -1.45, 0), rot=(0, 0, -0.75), parent=bpy.data.objects["RoomRoot"], coll=coll)
    n, base, top = 6, 0.72, 1.5
    ring = [(base * math.cos(math.pi / 6 + math.pi / 3 * i), base * math.sin(math.pi / 6 + math.pi / 3 * i)) for i in range(n)]
    for x, y in ring:
        put(tube("Pole", [(x, y, 0), (-x * 0.22, -y * 0.22, top + 0.34)], 0.02, pole, smooth=False), parent=k)
    bm = bmesh.new()
    for i in range(n):
        a, b = Vector((*ring[i], 0.01)), Vector((*ring[(i + 1) % n], 0.01))
        apex = Vector((0, 0, top))
        front = i in doors  # 4 faces -Y
        spans = [(0, 0.26), (0.74, 1)] if front else [(0, 1)]
        for s0, s1 in spans:
            rows, cols = 14, 8
            g = []
            for j in range(rows + 1):
                t = j / rows * 0.95
                lo, hi = (s0, s1)
                if front:  # flaps drawn back like curtains, meeting near the top
                    open_ = max(0.0, 1 - t / 0.62) ** 0.7
                    lo, hi = (0, 0.5 - 0.3 * open_) if s0 == 0 else (0.5 + 0.3 * open_, 1)
                p0, p1 = a.lerp(apex, t), b.lerp(apex, t)
                row = []
                for c in range(cols + 1):
                    u = lo + (hi - lo) * c / cols
                    p = p0.lerp(p1, u)
                    inward = Vector((p.x, p.y, 0)) * (-0.06 * math.sin(math.pi * u) * math.sin(math.pi * min(1, t)))
                    row.append(bm.verts.new(p + inward))
                g.append(row)
            for p, q in zip(g, g[1:]):
                for c in range(cols):
                    bm.faces.new((p[c], p[c + 1], q[c + 1], q[c]))
    tent = put(kit.mesh_object("Canvas", bm, canvas), parent=k)
    tent.modifiers.new("Thick", "SOLIDIFY").thickness = 0.008
    for i, c in enumerate(("#ff6f5e", "#5bb8d6", "#ffd35c")):
        pillow(put, (cushions[0] - 0.25 + i * 0.26, cushions[1] + 0.12 - 0.1 * (i % 2), 0.13 + cushions[2] * i), (0.5, 0.2 * (i - 1), 0.4 * i), fabric("cushion_" + c[1:], c, 80), (0.36, 0.34, 0.14), k)
    bulb = material("bulb", "#fff0cf", 0.3, emit="#ffbe6b", strength=1.0)
    for i in range(9):
        t = i / 8
        put(ball("TentBulb", 0.016, bulb, 16, 8), (-0.36 + 0.72 * t, -0.64 + 0.12 * math.sin(math.pi * t), 0.5 + 0.55 * math.sin(math.pi * t) ** 0.8), parent=k)


def teddy(put, coll):
    fur, pale = fabric("fur", "#b8773f", 130, 1.0, 0.9), fabric("furpale", "#f2cf9b", 130, 1.0, 0.7)
    nose, eye = material("nose", "#3a2018", 0.25, coat=0.6), material("teddyeye", "#1b0f12", 0.08, coat=1.0)
    k = empty("Teddy", (1.16, 1.02, 0), rot=(0, 0, -0.72), parent=bpy.data.objects["RoomRoot"], scale=1.35, coll=coll)
    put(ball("Belly", 0.215, fur, 56, 28, (1, 0.88, 1.08)), (0, 0, 0.225), parent=k)
    put(ball("Tummy", 0.165, pale, 48, 24, (0.95, 0.5, 1.05)), (0, -0.115, 0.215), parent=k)
    put(ball("Head", 0.185, fur, 56, 28, (1.08, 0.95, 0.95)), (0, -0.02, 0.555), (0.1, 0.08, 0), k)
    put(ball("Muzzle", 0.088, pale, 40, 20, (1.1, 0.85, 0.82)), (0, -0.165, 0.515), parent=k)
    put(ball("Nose", 0.03, nose, 24, 12, (1.25, 0.8, 0.85)), (0, -0.238, 0.545), parent=k)
    put(tube("Mouth", [(-0.035, -0.236, 0.497), (0, -0.24, 0.485), (0.035, -0.236, 0.497)], 0.005, nose), parent=k)
    for s in (-1, 1):
        put(ball("Ear", 0.072, fur, 32, 16, (1, 0.55, 1)), (s * 0.145, 0, 0.7), (0, s * 0.3, 0), k)
        put(ball("EarIn", 0.046, pale, 24, 12, (1, 0.4, 1)), (s * 0.145, -0.03, 0.697), parent=k)
        put(ball("TeddyEye", 0.021, eye, 24, 12), (s * 0.075, -0.176, 0.6), parent=k)
        put(ball("ArmT", 0.078, fur, 36, 18, (0.95, 0.95, 1.75)), (s * 0.215, -0.07, 0.29), (0.6, -s * 0.65, 0), k)
        put(ball("LegT", 0.092, fur, 36, 18, (1, 1.75, 1)), (s * 0.15, -0.23, 0.092), (0, 0, s * 0.28), k)
        put(ball("Paw", 0.066, pale, 28, 14, (1, 0.35, 1)), (s * 0.196, -0.383, 0.1), (0, 0, s * 0.28), k)
    bow = fabric("bow", "#ff5b4a", 110)
    for s in (-1, 1):
        put(ball("Bow", 0.05, bow, 28, 14, (1.25, 0.5, 0.85)), (s * 0.058, -0.17, 0.405), (0, s * 0.35, 0), k)
    put(ball("BowKnot", 0.024, bow, 20, 10), (0, -0.19, 0.405), parent=k)


def mobile(put, coll):
    k = empty("Mobile", (0.25, 0.35, H), parent=bpy.data.objects["RoomRoot"], coll=coll)
    line = material("thread", "#f8f0e0", 0.8)
    stick = bpy.data.materials["pole"]
    put(tube("Line", [(0, 0, 0), (0, 0, -0.35)], 0.0025, line, smooth=False), parent=k)
    for a in (0.3, 0.3 + math.pi / 2):
        c, s = math.cos(a) * 0.52, math.sin(a) * 0.52
        put(tube("Arm", [(-c, -s, -0.35), (c, s, -0.35)], 0.009, stick, smooth=False), parent=k)
    worlds = [(0.095, 0, True), (0.062, 6, False), (0.075, 1, False), (0.05, 4, False)]
    for i, (rad, c, ringed) in enumerate(worlds):
        a = 0.3 + math.pi / 2 * i
        x, y, z = 0.5 * math.cos(a), 0.5 * math.sin(a), -0.62 - 0.12 * (i % 3)
        put(tube("Line", [(x, y, -0.35), (x, y, z + rad)], 0.002, line, smooth=False), parent=k)
        put(ball("World", rad, toy(c, 0.5), 40, 20), (x, y, z), parent=k)
        if ringed:
            put(torus("Ring", rad * 1.55, 0.012, toy(1), 64, 10, 0.4), (x, y, z), (0.4, 0.25, 0), k)
    put(tube("Line", [(0, 0, -0.35), (0, 0, -0.55)], 0.002, line, smooth=False), parent=k)
    put(ball("SunBall", 0.12, material("sunball", "#ffcf52", 0.5, emit="#ffb032", strength=0.25), 48, 24), (0, 0, -0.67), parent=k)


def fairy_lights(put, copy):
    wire = material("wire", "#2d5a4a", 0.6)
    cols = ["#ffb347", "#ff6f91", "#7ad7f0", "#ffe08a", "#9ee6a0"]
    bulbs = []
    for c in cols:
        bulbs.append(ball("Bulb_" + c[1:], 0.021, material("fairy_" + c[1:], c, 0.3, emit=c, strength=1.0), 20, 10, (1, 1, 1.35)))
    runs = [((-2.36, 2.56), (-0.75, 2.56), 4), ((1.45, 2.56), (2.36, 2.56), 2), ((-2.36, -2.3), (-2.36, 2.56), 9), ((2.36, -2.3), (2.36, 2.56), 9)]
    k = 0
    for (x0, y0), (x1, y1), swags in runs:
        for i in range(swags):
            pts = []
            for j in range(9):
                t = (i + j / 8) / swags
                sag = 0.14 * (1 - (2 * j / 8 - 1) ** 2)
                pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 2.52 - sag))
            put(tube("Wire", pts, 0.0035, wire, res=2))
            for p in pts[1:-1:2] + ([pts[4]] if False else []):
                ob = bulbs[k % len(bulbs)]
                loc = (p[0], p[1], p[2] - 0.03)
                put(ob, loc) if not ob.users_collection else copy(ob, loc)
                k += 1


def rug(put, centre):
    """Braided coil rug. Its top is the ground the hub stands on."""
    cols = ["#e8504f", "#fbe6c4", "#f4b23a", "#2d8f9c", "#fbe6c4", "#e8504f", "#35508f"]
    bm_seg = 220
    rad, i = 0.0, 0
    tube_r = 0.0135
    while rad < 0.92:
        c = cols[(i // 5) % len(cols)]
        mat = braid("braid_" + c[1:], c)
        ob = torus("Braid", max(rad, tube_r * 0.6), tube_r, mat, max(24, min(bm_seg, int(rad * 260) + 24)), 10, 0.62)
        put(ob, (centre[0], centre[1], tube_r * 0.62 + 0.001), (0, 0, i * 0.7))
        ob.color = (max(3, round(150 * rad)), 0, 0, 1)  # whole number of twists, so the braid has no seam
        rad += tube_r * 1.86
        i += 1


RUG_TOP = 0.0135 * 0.62 * 2


def braid(name, color):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = fabric(name, color, 200, 0.95, 0.35)
    n = kit.Nodes(m)
    # Twisted strands: diagonal stripes in (angle, height) around the coil.
    tc = n.add("ShaderNodeTexCoord")
    sep = n.add("ShaderNodeSeparateXYZ", Vector=tc.outputs["Object"])
    ang = n.add("ShaderNodeMath", {"operation": "ARCTAN2"})
    n.tree.links.new(sep.outputs[1], ang.inputs[0])
    n.tree.links.new(sep.outputs[0], ang.inputs[1])
    length = n.add("ShaderNodeVectorMath", {"operation": "LENGTH"})
    n.tree.links.new(tc.outputs["Object"], length.inputs[0])
    twists = n.add("ShaderNodeSeparateColor")
    n.tree.links.new(n.add("ShaderNodeObjectInfo").outputs["Color"], twists.inputs[0])
    phase = n.add("ShaderNodeMath", {"operation": "MULTIPLY_ADD"})
    n.tree.links.new(ang.outputs[0], phase.inputs[0])
    n.tree.links.new(twists.outputs[0], phase.inputs[1])
    radial = n.add("ShaderNodeMath", {"operation": "MULTIPLY"})
    n.tree.links.new(length.outputs["Value"], radial.inputs[0])
    radial.inputs[1].default_value = 130.0
    n.tree.links.new(radial.outputs[0], phase.inputs[2])
    wave = n.add("ShaderNodeMath", {"operation": "SINE"})
    n.tree.links.new(phase.outputs[0], wave.inputs[0])
    n.bump(wave.outputs[0], 0.55, 0.05)
    base = next(l.from_socket for l in m.node_tree.links if l.to_socket == n.bsdf.inputs["Base Color"])
    shade = n.ramp(wave.outputs[0], (0.0, (0.62, 0.6, 0.62, 1)), (0.55, (1, 1, 1, 1)))
    n.set(n.bsdf, "Base Color", n.mix(1.0, base, shade, "MULTIPLY"))
    return m


def door(put):
    cream, panel = bpy.data.materials["trim"], plastic("doorpaint", "#ffcf7a", 0.5)
    x, w, h = 0.75, 0.86, 2.02
    for s in (-1, 1):
        put(rbox("DoorJamb", (0.1, 0.12, h + 0.08), cream, 0.018), (x + s * (w / 2 + 0.05), FRONT + 0.03, (h + 0.08) / 2))
    put(rbox("DoorHead", (w + 0.24, 0.13, 0.12), cream, 0.02), (x, FRONT + 0.03, h + 0.09))
    put(rbox("DoorLeaf", (w, 0.05, h), panel, 0.012), (x, FRONT + 0.03, h / 2 + 0.01))
    for z, hh in ((0.5, 0.62), (1.42, 0.86)):
        for s in (-1, 1):
            put(rbox("DoorPanel", (0.3, 0.03, hh), panel, 0.014), (x + s * 0.19, FRONT + 0.056, z))
    put(ball("DoorKnob", 0.036, material("brass_room", "#ffc35a", 0.25, metal=1.0), 32, 16), (x - 0.35, FRONT + 0.1, 0.98))


def chest(put, r, coll):
    k = empty("Chest", (2.08, -0.25, 0), rot=(0, 0, math.pi / 2), parent=bpy.data.objects["RoomRoot"], coll=coll)
    m, trim = plastic("chestpaint", "#3b7fd0", 0.45), plastic("chesttrim", "#ffc42e", 0.4)
    put(rbox("ChestBox", (0.86, 0.46, 0.4), m, 0.03), (0, 0, 0.22), parent=k)
    put(rbox("ChestLid", (0.9, 0.5, 0.07), trim, 0.028), (0, 0.22, 0.62), (-1.15, 0, 0), k)
    put(slab("ChestStar", [rounded(star(0.1, 0.52), 0.02)], 0.03, trim, 0.01), (0, 0.245, 0.23), (0, 0, math.pi), k)
    for i in range(9):
        a = r.uniform(0.07, 0.12)
        put(ball("ChestToy", a, toy(i), 32, 16), (r.uniform(-0.32, 0.32), r.uniform(-0.12, 0.12), 0.4 + r.uniform(0, 0.08)), parent=k)


def pictures(put):
    frame, paper = bpy.data.materials["bedwood"], material("paper", "#fff8e8", 0.8)
    yel, blu, red, grn = toy(1), toy(2), toy(0), toy(3)
    for y, z, w, h, k in ((0.35, 1.5, 0.52, 0.66, 0), (1.2, 1.62, 0.66, 0.5, 1)):
        at = lambda dy, dz, d=0.02: (-W + d, y + dy, z + dz)
        rz = (0, 0, math.pi / 2)
        put(slab("Frame", [rect(w, h, 0.02), rect(w - 0.08, h - 0.08, 0.01)], 0.035, frame, 0.01), at(0, 0), rz)
        put(rbox("Print", (w - 0.06, 0.01, h - 0.06), paper, 0), at(0, 0, 0.01), rz)
        if k == 0:
            put(slab("Sun", [circle(0.11)], 0.008, yel, 0.003), at(0.05, 0.1, 0.018), rz)
            put(slab("Hill", [rounded([(-0.2, -0.27), (0.2, -0.27), (0.2, -0.08), (0.02, 0.02), (-0.2, -0.12)], 0.08)], 0.008, grn, 0.003), at(0, 0, 0.021), rz)
        else:
            put(slab("Whale", [rounded([(-0.2, -0.06), (0.12, -0.09), (0.21, 0.02), (0.27, 0.1), (0.17, 0.08), (0.05, 0.05), (-0.12, 0.09), (-0.22, 0.03)], 0.05)], 0.008, blu, 0.003), at(0, -0.02, 0.018), rz)
            put(slab("Drop", [circle(0.022)], 0.008, red, 0.003), at(-0.1, 0.13, 0.018), rz)


# ---------------------------------------------------------------- time of day

def light_room(time, coll):
    """Set every light for 'early', 'morning', 'dusk' or 'night'."""
    lights = kit.collection("Lights")
    s2 = SCALE ** 2  # watts for a 16x larger room
    v = lambda x, y, z: (x * SCALE, y * SCALE, z * SCALE)
    win = v(WIN["x"], BACK + 0.12, (WIN["z0"] + WIN["z1"]) / 2)
    inside = v(WIN["x"] - 0.2, 0, 0.6)
    lamp_at = v(-1.12, 2.36, 0.86)

    def emission(mat, strength):
        m = bpy.data.materials.get(mat)
        if m:
            kit.Nodes(m).bsdf.inputs["Emission Strength"].default_value = strength

    cfg = {
        # As the morning, but the sun is so low that it reaches the bedroom door.
        "early": dict(sun=((0.05, 1, 0.36), 11.5, "#ffdcb0"), sky=("#a9d4ff", 74, 1.1), lamp=0, fairy=0.4, tent=1.0, fill=("#ffeada", 34), bounce=("#bcdcff", 30), world=("#b8d6ff", 0.13)),
        "morning": dict(sun=((-0.62, 1, 0.82), 10.5, "#fff0d0"), sky=("#a9d8ff", 70, 1.1), lamp=0, fairy=0.4, tent=1.0, fill=("#ffe2c0", 30), bounce=("#bfe2ff", 22), world=("#bcdcff", 0.10)),
        "dusk": dict(sun=((0.42, 1, 0.40), 13.0, "#ffa65c"), sky=("#ffb48c", 30, 1.0), lamp=9, fairy=5, tent=9, fill=("#a7a4ff", 66), bounce=("#8a9cff", 34), world=("#7f7be0", 0.14)),
        "night": dict(sun=((-0.3, 1, 0.72), 5.5, "#9dbcff"), sky=("#6a92ff", 30, 1.0), lamp=0, fairy=13, tent=34, fill=("#5f78f0", 30), bounce=("#5a66ff", 20), world=("#2c4690", 0.16)),
    }[time]

    direction, energy, colour = cfg["sun"]
    studio.sun(direction, energy, colour, 0.03 if time != "night" else 0.045, lights)
    colour, power, _ = cfg["sky"]
    studio.light("AREA", "WindowSky", power * s2, colour, win, inside, lights, shape="RECTANGLE", size=WIN["w"] * SCALE, size_y=(WIN["z1"] - WIN["z0"]) * SCALE)
    colour, power = cfg["fill"]
    studio.light("AREA", "Fill", power * s2 * 0.5, colour, v(-0.3, -2.1, 2.3), v(-0.3, 0.6, 0.3), lights, size=2.4 * SCALE)
    colour, power = cfg["bounce"]
    studio.light("AREA", "Ceiling", power * s2 * 0.5, colour, v(0, 0, 2.55), v(0, 0.01, 0), lights, size=3.2 * SCALE)
    if cfg["lamp"]:
        studio.light("POINT", "LampBulb", cfg["lamp"] * s2, "#ffb562", lamp_at, None, lights, shadow_soft_size=0.05 * SCALE)
    studio.light("POINT", "TentGlow", cfg["tent"] * s2 * 0.5, "#ffae5c", v(-1.55, -1.45, 0.75), None, lights, shadow_soft_size=0.12 * SCALE)
    studio.sky(*cfg["world"])

    emission("lampshade", 3.2 if cfg["lamp"] else 0.0)
    emission("bulb", 14 if time in ("dusk", "night") else 4)
    emission("glowstar", {"early": 0, "morning": 0, "dusk": 0.05, "night": 1.1}[time])
    for m in bpy.data.materials:
        if m.name.startswith("fairy_"):
            kit.Nodes(m).bsdf.inputs["Emission Strength"].default_value = cfg["fairy"]
    outside(time, lights, v)


def outside(time, coll, v):
    """The view through the window: a painted sky, hills, and the sun or moon."""
    looks = {
        "early": ((0.08, "#ffe2b4"), (0.2, "#bfe0ff"), (0.6, "#6fb6f5"), 1.35, "#86c46a", "#5da65c"),
        "morning": ((0.08, "#d8f3ff"), (0.22, "#93d3ff"), (0.6, "#4fa4f2"), 1.35, "#74c46a", "#4fa65a"),
        "dusk": ((0.09, "#ffdc8f"), (0.15, "#ff9c74"), (0.3, "#8f68c8"), 1.5, "#8b4a7a", "#5e3570"),
        "night": ((0.08, "#4a6fc0"), (0.2, "#22408c"), (0.5, "#13215a"), 1.0, "#16284f", "#0e1b3c"),
    }[time]
    m = material("backdrop_" + time, "#000000", 1.0, emit="#ffffff", strength=looks[3])
    n = kit.Nodes(m)
    tc = n.add("ShaderNodeTexCoord")
    sep = n.add("ShaderNodeSeparateXYZ", Vector=tc.outputs["Generated"])
    n.set(n.bsdf, "Emission Color", n.ramp(sep.outputs[2], *[(p, kit.rgb(c)) for p, c in looks[:3]]))
    n.bsdf.inputs["Specular IOR Level"].default_value = 0

    def out(ob, loc, scale=SCALE):
        place(ob, v(*loc), coll=coll, scale=scale)
        ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = False
        return ob

    out(rbox("Backdrop", (44, 0.05, 26), m, 0), (0.3, 8.0, 11.0))
    for i, (c, y, base) in enumerate(((looks[4], 7.4, 0.35), (looks[5], 6.6, 0.0))):
        hill = material(f"hill_{time}_{i}", "#000000", 1.0, emit=c, strength=looks[3] * 0.8)
        pts = [(-18, -3), (-18, 0.2)] + [(x / 4 - 7, 0.55 * math.sin(x * 0.17 + i * 2.1) + 0.2 * math.sin(x * 0.43 + i)) for x in range(57)] + [(18, 0.2), (18, -3)]
        out(slab("Hill", [pts], 0.05, hill, 0.001, 1), (0.3, y, base + 0.55))
    if time == "night":
        moon = material("moon", "#000000", 1.0, emit="#fff3cf", strength=7.0)
        out(ball("Moon", 0.36, moon, 48, 24), (-0.5, 7.0, 4.15))
        stars = material("skystar", "#000000", 1.0, emit="#ffffff", strength=5.0)
        r = kit.rnd(9)
        for i in range(70):
            out(ball("SkyStar", r.uniform(0.008, 0.022), stars, 8, 6), (r.uniform(-7, 8), 7.8, r.uniform(1.7, 9)))
    else:
        cloud = material("cloud_" + time, "#000000", 1.0, emit={"morning": "#ffffff", "early": "#fff0dc"}.get(time, "#ffc2a0"), strength=looks[3] * 1.05)
        r = kit.rnd(3)
        for cx, cz in ((-1.6, 3.2), (0.9, 3.7), (2.4, 2.75)):
            for i in range(5):
                out(ball("Cloud", r.uniform(0.16, 0.32), cloud, 24, 12), (cx + (i - 2) * 0.22, 7.6, cz + r.uniform(-0.05, 0.1)))


def stage(name, x, y, z, yaw=0.0):
    """Origin of a VR place, in the room. Its local units are VR metres; +Y is ahead."""
    return empty(name, (x * SCALE, y * SCALE, z * SCALE), rot=(0, 0, yaw))
