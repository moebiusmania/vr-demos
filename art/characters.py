"""The cast: Cube, a wind-up shape sorter; the star that fell out of it; and the wooden train.

Both are built facing -Y (toward the viewer), standing on z=0, about 1 m tall. Parts that
move at runtime are separate named objects, so the web app can find them in the GLB.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import kit
from kit import ball, circle, empty, lathe, material, place, plastic, rcyl, rounded, slab, star, torus, tube

BODY = "#12b5ae"
CORAL = "#ff5b4a"
SUN = "#ffc42e"
CREAM = "#fff1d6"
INK = "#2a1c33"
PINK = "#ff8fb0"


def soft_cube(name, size, mat, r, levels=1):
    """A pillowy cube: rounded edges plus a slight bulge on each face."""
    ob = kit.rbox(name, (size,) * 3, None, r=0)
    ob.modifiers.clear()
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=size)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=6, profile=0.5, affect="EDGES")
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > size * 0.3], cuts=11, use_grid_fill=True)
    h = size / 2
    for v in bm.verts:
        bulge = Vector()
        for i in range(3):
            j, k = (i + 1) % 3, (i + 2) % 3
            w = max(0.0, 1 - (v.co[j] / h) ** 2) * max(0.0, 1 - (v.co[k] / h) ** 2)
            bulge[i] = (1 if v.co[i] > 0 else -1) * w * 0.035 * size * (abs(v.co[i]) / h) ** 4
        v.co += bulge
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    old, ob.data = ob.data, me
    bpy.data.meshes.remove(old)
    return ob


def cut(ob, cutter, mat_inside):
    """Boolean a recess; the walls of the hole take mat_inside."""
    kit.link(cutter)
    cutter.data.materials.clear()
    cutter.data.materials.append(mat_inside)
    mod = ob.modifiers.new("Cut", "BOOLEAN")
    mod.operation, mod.solver, mod.object = "DIFFERENCE", "EXACT", cutter
    mod.material_mode = "TRANSFER"
    kit.bake_mesh(ob)
    bpy.data.objects.remove(cutter)
    return ob


def rim(name, outline, width, mat, parent, coll, loc, rot):
    """A soft raised lip tracing an outline on a face."""
    pts = [(x, 0, y) for x, y in outline]
    ob = tube(name, pts, width, mat, cyclic=True, res=4, smooth=False)
    return place(ob, loc, rot, parent, coll)


def build_cube(coll=None, name="Cube"):
    """Returns the root empty. Children: Body, EyeL/R > PupilL/R, LidL/R (rest tilt; blink by
    rotating forward), ArmL/R, Key."""
    body_m = plastic("cube_body", BODY)
    dark = material("cube_inside", "#0a5a63", 0.6)
    coral, sun, pink = plastic("cube_coral", CORAL), plastic("cube_sun", SUN), plastic("cube_pink", PINK)
    white = material("eye_white", "#fffaf2", 0.12, coat=0.6, sss=0.1)
    iris = material("eye_iris", "#7a3f1d", 0.15, coat=1.0)
    ink = material("eye_ink", "#150c18", 0.06, coat=1.0)
    glint = material("eye_glint", "#ffffff", 0.3, emit="#ffffff", strength=1.0)
    mouth_m = material("mouth", "#5a1531", 0.5)
    tongue = material("tongue", "#ff6f7d", 0.35, coat=0.4)
    cheek = material("cheek", "#ff9d8c", 0.6)
    brass = material("brass", "#ffbe4d", 0.24, metal=1.0)

    root = empty(name, coll=coll)
    body = place(soft_cube("Body", 0.84, body_m, 0.15), (0, 0, 0.56), parent=root, coll=coll)

    # Shape-sorter pegs on the sides, and the star-shaped hole on the back that nothing fills.
    face = 0.42
    hole = slab("cut_star", [rounded(star(0.27, 0.56), 0.05)], 0.3, None, 0.001, 1)
    hole.location = (0, face + 0.03, 0.56)
    hole.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    cut(body, hole, dark)
    rim("StarRim", rounded(star(0.285, 0.56), 0.05), 0.016, sun, root, coll, (0, face + 0.018, 0.56), (0, 0, math.pi))
    for side, outline, mat in ((-1, circle(0.2), coral), (1, rounded(star(0.27, 0.5, 3), 0.07), pink)):
        loc, rot = (side * (face + 0.012), 0, 0.56), (0, 0, side * math.pi / 2)
        peg = slab("Peg", [outline], 0.09, mat, 0.03, 4)
        place(peg, loc, rot, root, coll)
        rim("PegRim", kit.moved(outline, scale=1.14), 0.014, sun, root, coll, loc, rot)
    place(rcyl("Cap", 0.17, 0.05, coral, 0.022), (0, 0, 0.985), parent=root, coll=coll)

    # Wind-up key on top, so it reads from every side while the cube turns.
    key = empty("Key", (0, 0, 1.03), parent=root, coll=coll)
    place(rcyl("Shaft", 0.026, 0.13, brass, 0.008, 24), parent=key, coll=coll)
    place(rcyl("Collar", 0.055, 0.04, brass, 0.014, 32), parent=key, coll=coll)
    for s in (-1, 1):
        wing = place(torus("Wing", 0.078, 0.026, brass, 40, 12), (s * 0.092, 0, 0.17), (math.pi / 2, 0, 0), key, coll)
        wing.scale = (1.15, 1, 1)

    # Face
    for s, tag in ((-1, "L"), (1, "R")):
        eye = place(ball("Eye" + tag, 0.146, white, 40, 24, (0.92, 0.6, 1.14)), (s * 0.148, -face + 0.0, 0.66), parent=root, coll=coll)
        pupil = empty("Pupil" + tag, (0, 0, 0), parent=eye, coll=coll)
        place(ball("Iris", 0.088, iris, 32, 16, (1, 0.3, 1.12)), (-s * 0.018, -0.0765, 0.004), parent=pupil, coll=coll)
        place(ball("Ink", 0.06, ink, 32, 16, (1, 0.3, 1.12)), (-s * 0.018, -0.0915, 0.004), parent=pupil, coll=coll)
        place(ball("Glint", 0.021, glint, 16, 8, (1, 0.4, 1)), (-s * 0.018 + 0.024, -0.107, 0.036), parent=pupil, coll=coll)
        # Eyelid: a cap that swings down over the eye to blink.
        cap = kit.ball("Lid" + tag, 0.153, body_m, 40, 24, (0.94, 0.64, 1.12))
        bm = bmesh.new()
        bm.from_mesh(cap.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.004], context="VERTS")
        bm.to_mesh(cap.data)
        bm.free()
        place(cap, (s * 0.148, -face + 0.0, 0.66), (-0.95, s * 0.12, 0), root, coll)
        brow = tube("Brow", [(-0.062, 0, 0), (0, -0.012, 0.024), (0.062, 0, 0.002)], 0.017, material("brow", "#0b6f73", 0.6), res=5, taper=lambda t: 0.65 + 0.6 * math.sin(math.pi * t))
        place(brow, (s * 0.155, -face - 0.055, 0.873), (0, s * 0.14, 0), root, coll)
        place(ball("Cheek", 0.052, cheek, 24, 12, (1.15, 0.22, 0.8)), (s * 0.292, -face - 0.018, 0.522), (0, 0, s * 0.16), root, coll)
    # Open smile: a D-shaped recess with a tongue in it.
    grin = rounded([(-0.125, 0.045), (0.125, 0.045), (0.1, -0.05), (0.04, -0.095), (-0.04, -0.095), (-0.1, -0.05)], 0.05)
    m_cut = slab("cut_mouth", [grin], 0.16, None, 0.001, 1)
    m_cut.location = (0, -face, 0.455)
    cut(body, m_cut, mouth_m)
    rim("Lip", grin, 0.011, body_m, root, coll, (0, -face - 0.022, 0.455), (0, 0, 0))
    place(ball("Tongue", 0.062, tongue, 24, 12, (1.15, 0.7, 0.6)), (0.008, -face + 0.02, 0.385), parent=root, coll=coll)

    # Limbs: mitten arms and pebble feet.
    for s, tag in ((-1, "L"), (1, "R")):
        arm = empty("Arm" + tag, (s * 0.425, -0.05, 0.4), parent=root, coll=coll)
        place(tube("Sleeve", [(0, 0, 0), (s * 0.075, -0.02, -0.03), (s * 0.12, -0.05, -0.1)], 0.034, body_m, res=5), parent=arm, coll=coll)
        place(ball("Mitten", 0.068, coral, 28, 16, (0.9, 0.8, 1.08)), (s * 0.13, -0.062, -0.155), (0.2, s * 0.25, 0), arm, coll)
        place(ball("Thumb", 0.03, coral, 16, 10), (s * 0.085, -0.115, -0.13), parent=arm, coll=coll)
        place(ball("Foot", 0.13, coral, 32, 16, (0.92, 1.18, 0.62)), (s * 0.19, -0.06, 0.08), parent=root, coll=coll)
        place(rcyl("Leg", 0.055, 0.12, body_m, 0.02, 24), (s * 0.19, 0, 0.08), parent=root, coll=coll)
    return root


def build_star(coll=None, name="Star"):
    """A chubby sleeping star, centred on the origin so it can spin about its middle."""
    gold = material("star_gold", "#ffab00", 0.32, coat=0.5, sss=0.12, emit="#ff9a0a", strength=0.2)
    ink = material("star_ink", "#5b2510", 0.4)
    blush = material("star_blush", "#ff7a3c", 0.6)
    root = empty(name, coll=coll)

    # Inflate a five-pointed outline into a pillow: thickness follows distance from the rim.
    outline = rounded(star(0.46, 0.58), 0.13, 7)
    bm = bmesh.new()
    rings, steps, sides = [], 12, (-1, 1)
    n = len(outline)
    front = []
    for side in sides:
        layer = []
        for k in range(steps):
            t = k / steps
            inset = 1 - t
            y = side * 0.17 * math.sqrt(max(0.0, 1 - inset ** 2.6))
            layer.append([bm.verts.new((x * inset, y, z * inset)) for x, z in outline])
        tip = bm.verts.new((0, side * 0.17, 0))
        for a, b in zip(layer, layer[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        for i in range(n):
            bm.faces.new((layer[-1][i], layer[-1][(i + 1) % n], tip))
        front.append(layer)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    place(kit.mesh_object("StarBody", bm, gold), parent=root, coll=coll)
    for side in (-1, 1):  # the same face on both sides: it is never seen from behind
        face = empty("Face", rot=(0, 0, 0 if side < 0 else math.pi), parent=root, coll=coll)
        for s in (-1, 1):
            lash = tube("Lash", [(-0.05, 0, 0.016), (0, -0.012, -0.018), (0.05, 0, 0.016)], 0.0115, ink, res=4)
            place(lash, (s * 0.105, -0.163, 0.035), parent=face, coll=coll)
            place(ball("Blush", 0.034, blush, 20, 10, (1.2, 0.2, 0.75)), (s * 0.172, -0.148, -0.045), (0, 0, s * 0.3), face, coll)
        place(tube("Smile", [(-0.036, 0, 0.01), (0, -0.006, -0.016), (0.036, 0, 0.01)], 0.0105, ink, res=4), (0, -0.172, -0.045), parent=face, coll=coll)
    return root


def build_home(coll=None, name="Home"):
    """A wooden token with a raised house, lying on the floor: the way back to the hub."""
    ply = kit.wood("home_wood", "#e9b777", "#b9783c", 2.2)
    red, cream, blue = plastic("home_red", CORAL), plastic("home_cream", CREAM), plastic("home_blue", "#2f7fd6")
    root = empty(name, coll=coll)
    place(rcyl("Token", 0.34, 0.07, ply, 0.03), parent=root, coll=coll)
    place(torus("TokenRim", 0.315, 0.022, blue, 64, 12, 0.7), (0, 0, 0.068), parent=root, coll=coll)
    flat = (-math.pi / 2, 0, 0)
    place(slab("House", [kit.rect(0.25, 0.19, 0.03, 0, -0.07)], 0.05, cream, 0.012), (0, 0, 0.085), flat, root, coll)
    place(slab("Roof", [rounded([(-0.19, 0.0), (0.19, 0.0), (0, 0.175)], 0.035)], 0.06, red, 0.016), (0, 0, 0.09), flat, root, coll)
    place(slab("Door", [kit.rect(0.072, 0.115, 0.03, 0, -0.105)], 0.066, blue, 0.008), (0, 0, 0.09), flat, root, coll)
    return root


def wheels(root, coll):
    """Four wheels that turn: named WheelA to WheelD, in the grooves of the track."""
    sun, coral = plastic("cube_sun", SUN), plastic("cube_coral", CORAL)
    for tag, sx, y in (("A", -1, 0.78), ("B", 1, 0.78), ("C", -1, -0.78), ("D", 1, -0.78)):
        w = empty("Wheel" + tag, (sx * 0.62, y, 0.22), parent=root, coll=coll)
        out = (0, sx * math.pi / 2, 0)
        place(rcyl("Tyre", 0.3, 0.17, sun, 0.05, 28, 3), (-sx * 0.085, 0, 0), out, w, coll)
        place(slab("Hub", [rounded(star(0.19, 0.5), 0.03, 2)], 0.05, coral, 0.012, 1), (sx * 0.095, 0, 0), (0, 0, sx * math.pi / 2), w, coll)


def build_engine(coll=None, name="Engine"):
    """The wind-up engine that pulls the ride. Points along +Y, ahead, with its wheels in the track's
    grooves at z=0. It stays under eye height, so the visitor sees the way ahead over it.
    Children: WheelA to WheelD, and Winder, the key, which turns about Y."""
    ply = kit.wood("train_wood", "#f0c58b", "#c98f50", 1.0)
    coral, sun, teal, violet = plastic("cube_coral", CORAL), plastic("cube_sun", SUN), plastic("cube_body", BODY), plastic("train_violet", "#8a63d2")
    cream, brass = plastic("home_cream", CREAM), material("brass", "#ffbe4d", 0.24, metal=1.0)
    along = (-math.pi / 2, 0, 0)  # turns +Z to +Y
    root = empty(name, coll=coll)
    put = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): place(ob, loc, rot, root, coll)
    put(kit.rbox("Frame", (0.98, 2.5, 0.22), ply, 0.06, 3), (0, 0, 0.4))
    put(rcyl("Boiler", 0.41, 1.5, coral, 0.09, 36, 4), (0, -0.24, 0.9), along)
    for y in (0.08, 0.86):
        put(torus("Hoop", 0.41, 0.032, sun, 36, 8, 1.4), (0, y, 0.9), along)
    put(rcyl("Nose", 0.33, 0.09, cream, 0.035, 32, 3), (0, 1.22, 0.9), along)
    put(slab("NoseStar", [rounded(star(0.21, 0.54), 0.03, 3)], 0.07, sun, 0.02, 2), (0, 1.32, 0.9), (0, 0, math.pi))
    put(lathe("Funnel", [(0, 0), (0.12, 0), (0.115, 0.2), (0.17, 0.3), (0.19, 0.33), (0.17, 0.36), (0.12, 0.34), (0, 0.3)], violet, 28), (0, 0.92, 1.24))
    put(ball("Dome", 0.17, sun, 28, 14, (1, 1, 0.85)), (0, 0.46, 1.29))
    put(kit.rbox("Cab", (1.1, 0.78, 0.78), teal, 0.09, 3), (0, -0.72, 0.87))
    put(kit.rbox("CabRoof", (1.3, 0.98, 0.12), sun, 0.055, 3), (0, -0.72, 1.3))
    for s in (-1, 1):
        put(rcyl("Window", 0.2, 0.03, cream, 0.01, 28, 2), (s * 0.545, -0.72, 0.92), (0, s * math.pi / 2, 0))
        put(torus("WindowRim", 0.2, 0.035, sun, 28, 8), (s * 0.555, -0.72, 0.92), (0, math.pi / 2, 0))
    put(tube("Hook", [(0, -1.2, 0.4), (0, -1.62, 0.4)], 0.05, brass, res=3, smooth=False))
    key = empty("Winder", (0, -1.1, 1.0), parent=root, coll=coll)
    place(rcyl("Shaft", 0.03, 0.2, brass, 0.008, 16, 2), (0, 0, 0), (math.pi / 2, 0, 0), key, coll)
    for s in (-1, 1):
        wing = place(torus("Wing", 0.1, 0.032, brass, 28, 8), (s * 0.115, -0.24, 0), (math.pi / 2, 0, 0), key, coll)
        wing.scale = (1.15, 1, 1)
    wheels(root, coll)
    return root


def build_wagon(coll=None, name="Wagon"):
    """An open wagon to ride in, along +Y. The app paints wagon_paint, so each can have its own colour."""
    ply = kit.wood("train_wood", "#f0c58b", "#c98f50", 1.0)
    paint, sun, coral = plastic("wagon_paint", "#2f7fd6"), plastic("cube_sun", SUN), plastic("cube_coral", CORAL)
    root = empty(name, coll=coll)
    put = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): place(ob, loc, rot, root, coll)
    w, l, floor, top = 1.42, 2.44, 0.58, 0.98
    put(kit.rbox("Frame", (0.98, l + 0.06, 0.18), ply, 0.05, 3), (0, 0, 0.38))
    put(kit.rbox("Floor", (w - 0.04, l - 0.04, 0.06), ply, 0.015, 1), (0, 0, floor - 0.03))
    for s in (-1, 1):
        put(kit.rbox("Side", (0.09, l, top - 0.44), paint, 0.035, 2), (s * (w / 2 - 0.045), 0, (top + 0.44) / 2))
        put(kit.rbox("End", (w - 0.04, 0.09, top - 0.44), paint, 0.035, 2), (0, s * (l / 2 - 0.045), (top + 0.44) / 2))
        for y in (-0.62, 0, 0.62):
            put(slab("Star", [rounded(star(0.15, 0.52), 0.022, 2)], 0.045, sun, 0.012, 1), (s * (w / 2 + 0.008), y, 0.71), (0, 0, s * math.pi / 2))
    edge = kit.rect(w - 0.09, l - 0.09, 0.14)
    put(tube("Rim", [(x, y, top) for x, y in edge], 0.062, sun, cyclic=True, res=3, smooth=False))
    put(kit.rbox("Bench", (w - 0.22, 0.52, 0.24), coral, 0.1, 3), (0, -0.84, floor + 0.12))
    bar = [(-0.58, 0.8, top), (-0.58, 0.74, top + 0.05), (-0.46, 0.72, top + 0.1), (0.46, 0.72, top + 0.1), (0.58, 0.74, top + 0.05), (0.58, 0.8, top)]
    put(tube("Bar", bar, 0.045, coral, res=4))
    put(tube("Hook", [(0, -1.2, 0.4), (0, -1.62, 0.4)], 0.05, material("brass", "#ffbe4d", 0.24, metal=1.0), res=3, smooth=False))
    wheels(root, coll)
    return root


def build_viewer(cube, coll=None):
    """A cardboard viewer strapped over the cube's eyes. For stills; it hides the eye rig."""
    card = kit.cardboard()
    dark, strap, tape = kit.cardboard("card_edge", "#8f6236"), material("strap", CORAL, 0.8), material("tape_set", "#f3e3b4", 0.35)
    k = empty("Viewer", (0, -0.42, 0.68), parent=cube, coll=coll)
    place(kit.rbox("ViewerBox", (0.74, 0.26, 0.36), card, 0.02, 3), (0, -0.13, 0), parent=k, coll=coll)
    place(kit.rbox("ViewerFlap", (0.77, 0.03, 0.385), card, 0.014, 2), (0, -0.272, 0.004), parent=k, coll=coll)
    place(kit.rbox("ViewerTop", (0.2, 0.2, 0.02), dark, 0.008, 2), (0.02, -0.16, 0.18), parent=k, coll=coll)
    for s in (-1, 1):
        place(slab("Sticker", [rounded(star(0.115, 0.52), 0.02)], 0.02, plastic("cube_sun", SUN), 0.007), (s * 0.175, -0.296, 0.01), (0, s * 0.12, 0), k, coll)
        place(kit.rbox("StrapSide", (0.03, 0.8, 0.12), strap, 0.012, 2), (s * 0.446, 0.38, 0), parent=k, coll=coll)
    place(kit.rbox("StrapBack", (0.84, 0.03, 0.12), strap, 0.012, 2), (0, 0.87, 0), parent=k, coll=coll)
    place(kit.rbox("ViewerTape", (0.15, 0.012, 0.085), tape, 0.004, 1), (0.3, -0.289, 0.155), (0, 0.16, 0), k, coll)
    for name in ("Brow",):
        for ob in [o for o in cube.children if o.name.startswith(name)]:
            ob.hide_render = True
    return k
