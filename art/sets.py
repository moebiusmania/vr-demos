"""Foreground sets for the hub and the cube demo, in VR metres around the visitor.

Each set returns groups of objects:
  near   - rendered in their own pass and drawn on real geometry, so they pop in stereo
  mid    - further props, rendered with the room and given stand-in geometry
  actors - live characters. They cast shadows and bounce light here but are never seen,
           because the app draws them itself
"""
import math

import bpy
from mathutils import Vector

import characters
import kit
import ride
import room
import route
import studio
from kit import (ball, cardboard, circle, empty, lathe, lettering, material, place, plastic, rbox,
                 rcyl, rect, rounded, slab, star, torus, tube, wood)

CREAM = "#fff3dc"


class Set:
    def __init__(self, root):
        self.root = root
        self.coll = kit.collection("Set")
        self.near, self.mid, self.actors = {}, [], []

    def group(self, name, loc=(0, 0, 0), yaw=0.0):
        """A near group; it can be animated as one piece in the app."""
        e = empty(name, loc, rot=(0, 0, yaw), parent=self.root, coll=self.coll)
        self.near[name] = e
        return e

    def prop(self, name, loc, yaw=0.0, scale=1.0):
        e = empty(name, loc, scale=scale, rot=(0, 0, yaw), parent=self.root, coll=self.coll)
        self.mid.append(e)
        return e

    def put(self, ob, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, scale=None):
        return place(ob, loc, rot, parent, self.coll, scale)

    def actor(self, ob):
        ob.parent = self.root
        self.actors.append(ob)
        return ob


def crayon(s, parent, color, length=2.7, r=0.12, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Standing crayon: paper sleeve, wax body and tip."""
    wax = plastic("wax_" + color[1:], color, 0.42)
    paper = material("sleeve_" + color[1:], color, 0.75)
    k = empty("Crayon", loc, rot=rot, parent=parent, coll=s.coll)
    body = length - r * 2.2
    s.put(lathe("Wax", [(0, 0), (r * 0.9, 0), (r * 0.94, 0.02), (r * 0.94, body), (r * 0.62, body + r * 0.12), (r * 0.3, length - 0.03), (r * 0.16, length), (0, length)], wax, 40), parent=k)
    s.put(lathe("Sleeve", [(r * 0.94, length * 0.07), (r, length * 0.07 + 0.01), (r, body - length * 0.07), (r * 0.94, body - length * 0.07 + 0.01)], paper, 40), parent=k)
    ink = material("sleeve_ink", "#33243d", 0.7)
    for z in (length * 0.12, body - length * 0.13):
        s.put(torus("Band", r * 1.002, r * 0.07, ink, 40, 8, 1.4), (0, 0, z), parent=k)
    return k


def sign(s, parent, words, color, loc, width, height, size, posts=("#ffc42e", "#2f7fd6")):
    """A painted cardboard sign taped to two crayons."""
    k = empty("Sign", loc, parent=parent, coll=s.coll)
    x, y, z = loc
    wob = kit.rnd(len(words))
    edge = [(px + wob.uniform(-0.02, 0.02), py + wob.uniform(-0.02, 0.02)) for px, py in rect(width, height, 0.09)]
    s.put(slab("Board", [edge], 0.05, cardboard(), 0.008, 2), (0, 0.03, 0), parent=k)
    s.put(slab("Paint", [kit.moved(rect(width - 0.12, height - 0.12, 0.07))], 0.02, material("paint_" + color[1:], color, 0.62), 0.006, 2), (0, -0.002, 0), parent=k)
    s.put(lettering("Words", words, size, plastic("letter_cream", CREAM, 0.35), 0.075, 0.016, inset=0.012), (0, -0.045, -0.01), parent=k)
    for i, c in enumerate(posts):
        side = 2 * i - 1
        crayon(s, k, c, z + height / 2 + 0.28, 0.085, (side * (width / 2 - 0.16), 0.15, -z), (0, side * 0.02, 0))
        s.put(rbox("Tape", (0.24, 0.02, 0.13), material("tape_set", "#f3e3b4", 0.35), 0.006, 2), (side * (width / 2 - 0.15), -0.02 + 0.0, height / 2 - 0.02), (0, side * 0.2, 0), k)
    return k


def mini_maze(s, parent, loc, cell=0.2, n=7):
    """The labyrinth as a tabletop toy: little books standing on a foam tile."""
    r = kit.rnd(11)
    size = cell * n
    k = empty("MiniMaze", loc, rot=(0, 0, 0.0), parent=parent, coll=s.coll)
    s.put(rbox("MiniBase", (size + 0.12, size + 0.12, 0.08), plastic("mini_base", "#8fd6a4", 0.6), 0.03, 4), (0, 0, 0.04), parent=k)
    seen, stack, open_ = {(0, 0)}, [(0, 0)], set()
    while stack:
        c = stack[-1]
        opts = [(c[0] + dx, c[1] + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= c[0] + dx < n and 0 <= c[1] + dy < n and (c[0] + dx, c[1] + dy) not in seen]
        if not opts:
            stack.pop()
            continue
        d = r.choice(opts)
        open_.add(frozenset((c, d)))
        seen.add(d)
        stack.append(d)
    h = cell * 0.95

    def wall(x, y, turn, i):
        s.put(rbox("MiniBook", (cell * 0.93, cell * 0.17, h), room.toy(i, 0.5), 0.008, 2), (x, y, 0.08 + h / 2), (0, 0, turn), k)
        s.put(rbox("MiniPages", (cell * 0.95, cell * 0.11, h * 0.9), material("pages", "#fff4dc", 0.8), 0.004, 1), (x, y, 0.085 + h / 2), (0, 0, turn), k)

    i = 0
    for a in range(n + 1):
        for b in range(n):
            t = -size / 2 + (b + 0.5) * cell
            p = -size / 2 + a * cell
            if a in (0, n) or frozenset(((a - 1, b), (a, b))) not in open_:
                wall(p, t, math.pi / 2, r.randrange(8))
            if a in (0, n) or frozenset(((b, a - 1), (b, a))) not in open_:
                wall(t, p, 0, r.randrange(8))
    return k


def big_book(s, parent, size, color, loc, yaw):
    w, d, h = size
    k = empty("Book", loc, rot=(0, 0, yaw), parent=parent, coll=s.coll)
    cover = kit.fabric("cover_" + color[1:], color, 26, 0.7, 0.3)
    for z in (0.02, h - 0.02):
        s.put(rbox("Cover", (w, d, 0.045), cover, 0.018, 3), (0, 0, z), parent=k)
    s.put(rbox("Spine", (0.05, d, h), cover, 0.02, 3), (-w / 2 + 0.015, 0, h / 2), parent=k)
    s.put(rbox("Pages", (w - 0.09, d - 0.08, h - 0.05), pages(), 0.004, 1), (-0.005, 0, h / 2), parent=k)
    return k


def pages():
    if "page_block" in bpy.data.materials:
        return bpy.data.materials["page_block"]
    m = material("page_block", "#fff2d8", 0.85)
    n = kit.Nodes(m)
    lines = n.add("ShaderNodeTexNoise", Vector=n.coords((0.4, 0.4, 70)), Scale=3.0, Detail=2.0)
    n.set(n.bsdf, "Base Color", n.ramp(lines.outputs[0], (0.35, kit.rgb("#d9bd8e")), (0.6, kit.rgb("#fff4dd"))))
    n.bump(lines.outputs[0], 0.4, 0.02)
    return m


def drum(s, parent, r, h):
    red, gold, skin = plastic("drum_red", "#f2503f", 0.35), plastic("drum_gold", "#ffc42e", 0.32), material("drum_skin", "#fff0d2", 0.6, sss=0.1)
    s.put(rcyl("DrumBody", r * 0.95, h, red, 0.02, 72), parent=parent)
    for z in (0.045, h - 0.045):
        s.put(torus("Hoop", r * 0.955, 0.062, gold, 96, 14, 1.15), (0, 0, z), parent=parent)
    s.put(rcyl("Skin", r * 0.94, 0.03, skin, 0.012, 72), (0, 0, h - 0.012), parent=parent)
    n = 14
    zig = []
    for i in range(n * 2):
        a = math.pi * i / n
        zig.append((r * 0.975 * math.cos(a), r * 0.975 * math.sin(a), 0.1 if i % 2 else h - 0.1))
    s.put(tube("Cord", zig, 0.017, plastic("drum_cord", CREAM, 0.6), cyclic=True, res=4, smooth=False), parent=parent)
    for i in range(n):
        a = math.pi * (2 * i + 1) / n
        s.put(ball("Bead", 0.036, gold, 16, 8), (r * 0.98 * math.cos(a), r * 0.98 * math.sin(a), 0.1), parent=parent)


def around(angle, far=3.6):
    """The place at this angle from straight ahead, in degrees, and the turn that makes a toy there face you."""
    a = math.radians(angle)
    return (far * math.sin(a), far * math.cos(a)), -a


def hub():
    s = Set(room.stage("Hub", -0.55, -0.15, room.RUG_TOP))
    bpy.context.view_layer.update()

    (x, y), turn = around(-62)
    cubes = s.group("SetCube", (x, y, 0), turn)
    drum(s, cubes, 0.8, 0.62)
    sign(s, cubes, "Spinning cube", "#f2503f", (0, 0.82, 2.22), 2.15, 0.52, 0.31)
    cube = characters.build_cube(s.coll, "ActorCube")
    s.actor(cube)
    cube.location, cube.scale, cube.rotation_euler = (x, y, 0.62), (0.82,) * 3, (0, 0, turn)

    (x, y), turn = around(-20, 4.4)
    train = s.group("SetTrain", (x, y, 0), turn)
    mini_ride(s, train)
    sign(s, train, "Toy train", "#8a63d2", (0, 1.2, 2.5), 1.95, 0.58, 0.38, ("#ff8a2b", "#12b5ae"))

    (x, y), turn = around(20)
    maze = s.group("SetLabyrinth", (x, y, 0), turn)
    big_book(s, maze, (1.95, 1.65, 0.3), "#2f7fd6", (0, 0, 0), 0.1)
    big_book(s, maze, (1.8, 1.55, 0.26), "#ffb52e", (0.03, 0.02, 0.3), -0.09)
    mini_maze(s, maze, (0, 0, 0.56))
    sign(s, maze, "Labyrinth", "#3a63c8", (0, 0.95, 2.22), 1.75, 0.52, 0.34, ("#4cc38a", "#ff5b4a"))
    st = characters.build_star(s.coll, "ActorStar")
    s.actor(st)
    st.location, st.scale, st.rotation_euler = (x + 0.05, y - 0.45, 1.28), (0.42,) * 3, (0, 0, turn)

    (x, y), turn = around(62)
    robots = s.group("SetRobots", (x, y, 0), turn)
    mini_fort(s, robots)
    sign(s, robots, "Robot tag", "#0f9d8f", (0, 0.98, 2.22), 1.8, 0.52, 0.34, ("#8a63d2", "#ff8a2b"))

    hint = s.group("SetHint", (0, 2.35, 0))  # a card leaning on a crayon, in the gap between two toys
    lean = (-0.42, 0, 0.03)
    s.put(slab("HintBoard", [rect(1.62, 0.56, 0.09)], 0.05, cardboard(), 0.01, 2), (0, 0.03, 0.27), lean, hint)
    s.put(lettering("HintWords", "Look at a toy,\npress A or tap", 0.2, plastic("hint_ink", "#3b2350", 0.5), 0.03, 0.006, spacing=1.04, line=0.98, inset=0.011), (0, -0.01, 0.285), lean, hint)
    crayon(s, hint, "#ff8a2b", 1.5, 0.08, (-0.72, 0.3, 0.08), (0, math.pi / 2, 0.05))

    # Theatre light: a soft key from the front, so faces and lettering read against the sunset.
    # It is linked to the playsets alone, so it leaves the room's own light untouched.
    key = studio.light("AREA", "HubKey", 230, "#fff0dc", s.root.matrix_world @ Vector((-2.2, -2.2, 5.6)), s.root.matrix_world @ Vector((0, 3.4, 0.9)), s.coll, size=2.6)
    lit = bpy.data.collections.new("KeyLit")
    key.light_linking.receiver_collection = lit
    for group in (*s.near.values(), *s.actors):
        for ob in kit.descendants(group):
            if ob.type == "MESH":
                lit.objects.link(ob)

    rings = s.prop("Rings", (0.1, 7.2, 0), 0.2)
    s.put(rcyl("RingBase", 1.0, 0.24, bpy.data.materials["bedwood"], 0.09, 64), parent=rings)
    s.put(rcyl("RingPole", 0.15, 2.9, bpy.data.materials["bedwood"], 0.1, 32), parent=rings)
    z = 0.24
    for i, c in enumerate((0, 7, 1, 3, 2)):
        minor = 0.26 - 0.018 * i
        s.put(torus("RingToy", 0.66 - 0.1 * i, minor, room.toy(c, 0.25), 72, 24), (0.02 * (-1) ** i, 0, z + minor), parent=rings)
        z += minor * 1.9
    s.put(ball("RingTop", 0.27, room.toy(5), 40, 20), (0, 0, 2.85), parent=rings)

    b = s.prop("BeachBall", (4.7, 5.6, 1.15), 0.5)
    beach_ball(s, b, 1.15)

    blocks = s.prop("Blocks", (5.3, 0.6, 0), -1.3)
    for (x, y, z, yaw, letter, c) in ((-0.62, 0, 0.6, 0.12, "V", 2), (0.68, 0.1, 0.6, -0.1, "R", 0), (0.0, 0.02, 1.8, 0.24, "?", 1)):
        letter_block(s, blocks, (x, y, z), yaw, letter, c)

    glass = [("#4fc3ff", (1.1, 1.8)), ("#ff8a5c", (0.72, 1.45)), ("#8be08f", (-1.75, 1.75)), ("#c58bff", (-1.0, 2.6))]
    for i, (c, (x, y)) in enumerate(glass):
        rad = 0.15 + 0.03 * (i % 3)
        marble = material("marble_" + c[1:], c, 0.02, transmission=0.85, coat=1.0)
        s.put(ball("Marble", rad, marble, 40, 20), (0, 0, 0), parent=s.prop("MarbleAt", (x, y, rad)))
    for c, x, y, yaw in (("#8a63d2", -3.6, -0.6, 0.9), ("#ff8a2b", 3.2, -0.5, -0.5), ("#4cc38a", 1.4, -3.2, 0.3)):
        e = s.prop("CrayonAt", (x, y, 0.15), yaw)
        crayon(s, e, c, 2.2, 0.15, (0, 0, 0), (0, math.pi / 2, 0))
    top = s.prop("Top", (-2.6, -3.6, 0), 0.0)
    s.put(lathe("SpinTop", [(0, 0), (0.05, 0.05), (0.75, 0.62), (0.82, 0.76), (0.7, 0.88), (0.12, 0.98), (0.09, 1.02), (0.09, 1.42), (0, 1.44)], room.toy(4, 0.25), 64), rot=(0.72, 0.1, 0), loc=(0, 0, 0.02), parent=top)
    s.put(torus("TopStripe", 0.77, 0.05, room.toy(1, 0.25), 64, 12), (0, -0.5, 0.56), (0.72, 0.1, 0), top)
    return s


def beach_ball(s, parent, r):
    ob = ball("Ball", r, None, 72, 36)
    cols = [room.toy(i, 0.25) for i in (0, 1, 6)] + [plastic("ball_cream", CREAM, 0.25)]
    for m in cols:
        ob.data.materials.append(m)
    for p in ob.data.polygons:
        a = math.atan2(p.center.y, p.center.x) + math.pi
        p.material_index = 1 if abs(p.center.z) > r * 0.965 else [0, 3, 2, 3, 0, 3, 2, 3][int(a / (math.pi / 4)) % 8]
    s.put(ob, rot=(0.5, 0.35, 0), parent=parent)


def letter_block(s, parent, loc, yaw, letter, c, size=1.2):
    k = empty("Block", loc, rot=(0, 0, yaw), parent=parent, coll=s.coll)
    s.put(rbox("BlockBody", (size,) * 3, wood("blockwood", "#f3cf98", "#dba964", 0.35), 0.09, 5), parent=k)
    tint = room.toy(c, 0.4)
    for turn in range(4):
        e = empty("Side", rot=(0, 0, turn * math.pi / 2), parent=k, coll=s.coll)
        s.put(slab("Edge", [rect(size * 0.8, size * 0.8, 0.12), rect(size * 0.68, size * 0.68, 0.08)], 0.05, tint, 0.014), (0, -size / 2, 0), parent=e)
        s.put(lettering("Letter", letter, size * 0.78, tint, 0.06, 0.014), (0, -size / 2, 0), parent=e)


def mini_fort(s, parent):
    """Robot tag as a tabletop toy: the court of a cardboard fort on a shoebox. In the app a live robot marches in it."""
    put = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): s.put(ob, loc, rot, parent)
    boards = [cardboard(), cardboard("cardboard_pale", "#d9aa70")]
    put(rbox("ShoeBox", (1.9, 1.6, 0.3), plastic("shoebox", "#ffb52e", 0.6), 0.05, 3), (0, 0, 0.15))
    put(rbox("ShoeLid", (1.98, 1.68, 0.13), plastic("shoelid", "#ff7c5c", 0.6), 0.05, 3), (0, 0, FORT_TOP - 0.065))
    put(slab("Court", [rect(1.74, 1.44, 0.1)], 0.02, material("paper_court", "#a9dfa0", 0.9), 0.004, 1), (0, 0, FORT_TOP - 0.008), (-math.pi / 2, 0, 0))
    wall, thick = 0.66, 0.07

    def panel(wide, loc, turn, board, door=False):
        """A wall with teeth along its top, and room for a door."""
        n = max(3, round(wide / 0.17)) // 2 * 2 + 1
        top = [(wide / 2 - wide * (i + e) / n, wall - (0.11 if i % 2 else 0)) for i in range(n) for e in (0, 1)]
        foot = [(-wide / 2, 0), (wide / 2, 0)]
        if door:
            arch = [(0.2 * math.cos(a), 0.27 + 0.2 * math.sin(a)) for a in [math.pi * (12 - i) / 12 for i in range(13)]]
            foot = [(-wide / 2, 0), (-0.2, 0), *arch, (0.2, 0), (wide / 2, 0)]
        put(slab("FortWall", [foot + top], thick, boards[board], 0.008, 2), loc, (0, 0, turn))

    back = 0.62
    panel(1.5, (0, back, FORT_TOP), 0, 0, True)
    for side in (-1, 1):
        panel(1.0, (side * 0.8, back - 0.52, FORT_TOP), math.pi / 2, 1)
        tint = room.toy(3 if side < 0 else 2, 0.5)
        put(rcyl("FortTower", 0.17, 0.98, boards[1], 0.012, 40), (side * 0.8, back, FORT_TOP))  # the tube of a kitchen roll
        put(lathe("FortRoof", [(0, 0), (0.24, 0), (0.25, 0.02), (0.02, 0.36), (0, 0.37)], tint, 40), (side * 0.8, back, FORT_TOP + 0.97))
        put(torus("FortBand", 0.175, 0.022, plastic("letter_cream", CREAM, 0.35), 40, 8, 1.6), (side * 0.8, back, FORT_TOP + 0.74))
        put(rbox("FortPost", (0.17, 0.17, 0.5), room.toy(0 if side < 0 else 4, 0.4), 0.025, 3), (side * 0.8, back - 1.08, FORT_TOP + 0.25))
        put(ball("FortKnob", 0.075, plastic("drum_gold", "#ffc42e", 0.32), 20, 10), (side * 0.8, back - 1.08, FORT_TOP + 0.55))
        for x in (0.42, 0.62):
            put(slab("FortStar", [rounded(star(0.075, 0.55), 0.015, 2)], 0.02, plastic("drum_gold" if x > 0.5 else "letter_cream", "#ffc42e" if x > 0.5 else CREAM, 0.35), 0.005, 1), (side * x, back - thick / 2 - 0.008, FORT_TOP + (0.3 if x > 0.5 else 0.44)), (0, side * 0.2, 0))


FORT_TOP = 0.36  # where the robot marches

MINI = 0.24  # the size of the hub's train next to the real one


def mini_ride(s, parent):
    """The train ride as a tabletop toy. Its engine is live, so the app needs the path: see proxies()."""
    s.put(rbox("MiniTable", (3.0, 2.3, 0.3), wood("blockwood", "#f3cf98", "#dba964", 0.35), 0.1, 5), (0, 0, 0.15), parent=parent)
    s.put(rbox("MiniLawn", (2.84, 2.14, 0.06), plastic("mini_base", "#8fd6a4", 0.6), 0.028, 4), (0, 0, 0.31), parent=parent)
    top = empty("MiniTop", (0, 0, MINI_TOP), scale=MINI, parent=parent, coll=s.coll)
    frames, length = route.samples(route.MINI, 1)
    s.put(ride.track(frames, length, every=1), parent=top)
    r = kit.rnd(8)
    for i in range(0, len(frames), 7):
        x, y, z = frames[i]["at"]
        if z < 1.1:
            continue
        tall, tone = z - 0.35, r.randrange(8)
        s.put(rbox("MiniFoot", (1.7, 1.7, 0.4), room.toy(tone, 0.4), 0.1, 3), (x, y, 0.2), (0, 0, r.uniform(0, 1.5)), top)
        s.put(rcyl("MiniPillar", 0.42, tall, room.toy(tone + 3, 0.4), 0.08, 24), (x, y, 0), parent=top)
    for x, y, h, c in ((0.6, 0.4, 2.6, 3), (-1.3, -0.5, 1.9, 6), (1.9, -0.7, 1.6, 3)):  # two cones make a toy tree
        s.put(rcyl("MiniTrunk", 0.18, 0.6, bpy.data.materials["bedwood"], 0.04, 16), (x, y, 0), parent=top)
        s.put(lathe("MiniTree", [(0, 0.45), (0.75, 0.45), (0.82, 0.55), (0.42, h * 0.6), (0.58, h * 0.6 + 0.08), (0.1, h), (0, h + 0.03)], room.toy(c, 0.5), 32), (x, y, 0), parent=top)


MINI_TOP = 0.35


def cube_stage():
    s = Set(room.stage("CubeStage", 0.32, 2.1, room.DESK_Z, math.radians(127)))

    box = s.group("SetMusicBox", (0, 2.7, 0))
    base = wood("musicwood", "#e8a45e", "#b86f34", 0.5, 0.32, 0.4)
    s.put(rcyl("BoxFoot", 1.16, 0.12, plastic("box_teal", "#ffc42e", 0.32), 0.05, 96), parent=box)
    s.put(rcyl("BoxBody", 1.05, 0.44, base, 0.07, 96), parent=box)
    s.put(torus("BoxRim", 1.0, 0.045, material("brass_set", "#ffbe4d", 0.22, metal=1.0), 96, 14), (0, 0, 0.44), parent=box)
    s.put(rcyl("BoxTop", 0.92, 0.05, plastic("box_top", "#ff8fb0", 0.4), 0.02, 96), (0, 0, 0.43), parent=box)
    for i in range(18):
        a = 2 * math.pi * i / 18
        shape = slab("BoxStar", [rounded(star(0.1, 0.52), 0.015)], 0.04, plastic("drum_gold", "#ffc42e", 0.32), 0.01) if i % 2 else slab("BoxDot", [circle(0.05)], 0.04, plastic("letter_cream", CREAM, 0.35), 0.01)
        s.put(shape, (1.05 * math.sin(a), -1.05 * math.cos(a), 0.24), (0, 0, a), box)
    cube = characters.build_cube(s.coll, "ActorCube")
    s.actor(cube)
    cube.location, cube.scale = (0, 2.7, 0.48), (1.3,) * 3

    cup = s.prop("PencilCup", (-4.3, 4.6, 0), 0.3)
    s.put(lathe("Cup", [(0, 0), (1.05, 0), (1.12, 0.06), (1.2, 2.3), (1.17, 2.36), (1.1, 2.3), (1.03, 0.2), (0, 0.2)], plastic("cup", "#3a63c8", 0.3), 72), parent=cup)
    for z in (0.7, 1.55):
        s.put(torus("CupStripe", 1.135 + 0.05 * z / 1.6, 0.055, plastic("letter_cream", CREAM, 0.35), 72, 10), (0, 0, z), parent=cup)
    for i, c in enumerate(("#ffc42e", "#ff5b4a", "#4cc38a", "#8a63d2", "#ff8a2b")):
        a = 2.4 * i
        crayon(s, cup, c, 4.2 + 0.35 * (i % 3), 0.2, (0.45 * math.cos(a), 0.45 * math.sin(a), 0.25), (0.16 * -math.sin(a), 0.16 * math.cos(a), 0))
    books = s.prop("DeskBooks", (4.6, 4.1, 0), -0.45)
    z = 0
    for i, (w, d, h, c) in enumerate(((3.4, 2.7, 0.55, "#8a63d2"), (3.1, 2.5, 0.42, "#ff7c5c"), (2.7, 2.2, 0.5, "#12a5a0"))):
        big_book(s, books, (w, d, h), c, (0.08 * i, 0, z), 0.13 * (-1) ** i)
        z += h
    s.put(ball("Apple", 0.62, plastic("apple", "#e8332f", 0.2), 48, 24, (1, 1, 0.9)), (0.2, 0, z + 0.52), parent=books)
    s.put(tube("Stalk", [(0.2, 0, z + 0.98), (0.24, 0, z + 1.15), (0.34, 0, z + 1.3)], 0.035, bpy.data.materials["pole"]), parent=books)
    s.put(ball("Leaf", 0.2, room.toy(3), 24, 12, (1.3, 0.6, 0.16)), (0.55, 0, z + 1.2), (0, -0.35, 0.3), books)

    paper = s.prop("Drawing", (0.7, 0.9, 0.0), 0.28)
    s.put(rbox("Sheet", (3.3, 2.4, 0.015), material("sheet", "#e4dccb", 0.85), 0.006, 1), (0, 0, 0.008), parent=paper)
    flat = (-math.pi / 2, 0, 0)
    for ob, x, y in ((slab("InkStar", [rounded(star(0.34, 0.5), 0.05), rounded(star(0.26, 0.5), 0.04)], 0.012, material("ink_gold", "#ffb514", 0.8), 0.002), 0.95, 0.45),
                     (slab("InkCube", [rect(0.7, 0.7, 0.1), rect(0.58, 0.58, 0.07)], 0.012, material("ink_teal", "#12a5a0", 0.8), 0.002), -0.75, -0.1),
                     (slab("InkEyeL", [circle(0.06)], 0.012, material("inkline2", "#33243d", 0.8), 0.002), -0.88, 0.02),
                     (slab("InkEyeR", [circle(0.06)], 0.012, material("inkline2", "#33243d", 0.8), 0.002), -0.62, 0.02),
                     (slab("InkArrow", [kit.rect(0.62, 0.05, 0.02)], 0.012, material("ink_red", "#ff5b4a", 0.8), 0.002), 0.18, 0.22)):
        s.put(ob, (x, y, 0.02), flat, paper)
    crayon(s, s.prop("LooseCrayon", (2.75, 1.7, 0.17), 2.2), "#12a5a0", 2.4, 0.17, (0, 0, 0), (0, math.pi / 2, 0))

    er = s.prop("Eraser", (-2.55, 1.15, 0.24), 0.5)
    s.put(rbox("EraserBody", (1.1, 0.62, 0.46), plastic("eraser", "#ff9fb6", 0.75), 0.1), parent=er)
    s.put(rbox("EraserWrap", (0.66, 0.65, 0.49), material("wrap", "#3a63c8", 0.6), 0.09), (0.12, 0, 0), parent=er)
    tape = s.prop("TapeRoll", (3.3, -1.7, 0), 0.4)
    s.put(torus("Roll", 0.72, 0.24, material("tape_set", "#f3e3b4", 0.35), 72, 20, 1.5), (0, 0, 0.36), parent=tape)
    plant = s.prop("Plant", (-3.6, -2.2, 0), 0)
    s.put(lathe("Pot", [(0, 0), (0.8, 0), (0.85, 0.05), (1.08, 1.3), (1.18, 1.32), (1.18, 1.6), (1.05, 1.62), (1.0, 1.4), (0, 1.38)], plastic("pot", "#ff7c5c", 0.55), 64), parent=plant)
    green = plastic("leaf", "#45b36b", 0.4)
    for i in range(11):
        a, lean = 2.4 * i, 0.35 + 0.05 * i
        h = 2.6 - 0.11 * i
        pts = [(0.25 * math.cos(a), 0.25 * math.sin(a), 1.35), ((0.3 + lean * 0.5) * math.cos(a), (0.3 + lean * 0.5) * math.sin(a), 1.35 + h * 0.6), ((0.4 + lean * 1.7) * math.cos(a), (0.4 + lean * 1.7) * math.sin(a), 1.35 + h)]
        s.put(tube("Leafy", pts, 0.2, green, res=6, taper=lambda t: 0.35 + 0.95 * math.sin(math.pi * min(1, t * 0.93 + 0.05)) ** 0.8), parent=plant)
    return s
