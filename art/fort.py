"""Robot tag: a cardboard fort on the bedroom floor, and the toys you find in it.

The fort is built from src/robots/level.json, the same file the app walks through. Its light and
colour are baked into one texture, like the train ride's. The blaster, its darts and the gold
button are live.
"""
import math

import bpy
from mathutils import Matrix

import kit
import labyrinth
from kit import ball, empty, lathe, material, place, plastic, rbox, rcyl, rounded, slab, star, torus, tube

TEAL, CREAM, CORAL, ORANGE, SUN, VIOLET, BLUE, INK = "#12b5ae", "#fff1d6", "#ff5b4a", "#ff8a2b", "#ffc42e", "#8a63d2", "#2f7fd6", "#33243d"
AHEAD = (-math.pi / 2, 0, 0)  # turns +Z to +Y
SIDE = (0, 0, math.pi / 2)  # turns an outline to run along Y, facing +X


# ---------------------------------------------------------------- toys

def build_blaster(coll=None, name="Blaster"):
    """A chunky foam dart blaster pointing along +Y, 0.8 m long, its grip at the origin. The magazine sits
    behind the grip, a big hood covers the short barrel, and the dial at the back never runs out."""
    root = empty(name, coll=coll)
    put = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): place(ob, loc, rot, root, coll)
    teal, cream, coral, orange = plastic("toy_teal", TEAL), plastic("home_cream", CREAM), plastic("toy_coral", CORAL), plastic("toy_orange", ORANGE)
    sun, violet, ink = plastic("cube_sun", SUN), plastic("train_violet", VIOLET), material("robot_ink", INK, 0.45)
    # Body: one fat side view, as a child would draw it.
    side = rounded([(-0.36, -0.02), (-0.13, -0.05), (0.26, -0.035), (0.35, 0.02), (0.35, 0.12), (-0.02, 0.17), (-0.33, 0.12), (-0.38, 0.05)], 0.05, 4)
    put(slab("Body", [side], 0.125, teal, 0.03, 3), (0, 0, 0.03), SIDE)
    put(rbox("Butt", (0.115, 0.07, 0.2), violet, 0.032, 3), (0, -0.375, 0.065))
    # The hood, with three slots on each side and a sight that is only a bead.
    hood = rounded([(-0.17, 0.0), (0.33, 0.0), (0.325, 0.12), (0.17, 0.165), (-0.1, 0.155)], 0.058, 5)
    put(slab("Hood", [hood], 0.185, cream, 0.028, 4), (0, 0.06, 0.105), SIDE)
    for i in range(3):
        for s in (-1, 1):
            put(rbox("Slot", (0.02, 0.028, 0.075), ink, 0.009, 2), (s * 0.0865, 0.06 + 0.085 * i, 0.185), (0.35, 0, 0))
    put(rbox("Rib", (0.045, 0.3, 0.03), orange, 0.013, 2), (0, 0.12, 0.268), (0.02, 0, 0))
    put(ball("Bead", 0.017, sun, 14, 8), (0, 0.3, 0.262))
    # Barrel.
    put(rcyl("Barrel", 0.052, 0.14, violet, 0.014, 24, 2), (0, 0.33, 0.1), AHEAD)
    put(rcyl("Muzzle", 0.07, 0.075, orange, 0.02, 28, 3), (0, 0.42, 0.1), AHEAD)
    put(rcyl("Bore", 0.036, 0.004, ink, 0.001, 20, 1), (0, 0.4945, 0.1), AHEAD)
    # Grip ahead of the magazine.
    put(rbox("Grip", (0.075, 0.085, 0.19), coral, 0.032, 3), (0, 0.03, -0.1), (-0.2, 0, 0))
    put(tube("Guard", [(0, 0.07, 0.0), (0, 0.08, -0.06), (0, 0.13, -0.09), (0, 0.175, -0.055), (0, 0.18, 0.02)], 0.012, teal, res=2))
    put(rbox("Lever", (0.022, 0.02, 0.06), sun, 0.008, 2), (0, 0.105, -0.045), (0.25, 0, 0))
    put(rbox("Magazine", (0.08, 0.125, 0.2), orange, 0.03, 3), (0, -0.19, -0.1), (0.1, 0, 0))
    for z in (-0.06, -0.11, -0.16):
        for s in (-1, 1):
            put(rbox("Notch", (0.012, 0.08, 0.018), cream, 0.006, 1), (s * 0.038, -0.19 + 0.1 * (z + 0.1), z), (0.1, 0, 0))
    for s in (-1, 1):
        put(slab("Badge", [rounded(star(0.052, 0.53), 0.01, 2)], 0.018, sun, 0.006, 1), (s * 0.064, -0.225, 0.085), (0, 0, s * math.pi / 2))
    # The dial, leaning toward your eye.
    dial = empty("Dial", (0, -0.115, 0.232), rot=(-0.5, 0, 0), parent=root, coll=coll)
    on = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): place(ob, loc, rot, dial, coll)
    on(rbox("DialFoot", (0.09, 0.07, 0.09), teal, 0.03, 3), (0, 0.045, -0.03))
    on(rcyl("DialCase", 0.075, 0.055, violet, 0.018, 28, 3), (0, 0.03, 0.02), (math.pi / 2, 0, 0))
    on(torus("DialRim", 0.066, 0.011, sun, 28, 8), (0, -0.026, 0.02), (math.pi / 2, 0, 0))
    on(rcyl("DialFace", 0.06, 0.006, cream, 0.002, 28, 1), (0, -0.022, 0.02), (math.pi / 2, 0, 0))
    loop = [(0.036 * math.sin(t) / (1 + math.cos(t) ** 2) * 1.12, 0, 0.044 * math.sin(t) * math.cos(t) / (1 + math.cos(t) ** 2)) for t in [2 * math.pi * i / 28 for i in range(28)]]
    on(tube("Endless", loop, 0.0062, ink, cyclic=True, res=1, smooth=False), (0, -0.03, 0.02))
    empty("Aperture", (0, 0.5, 0.1), parent=root, coll=coll)  # darts leave from here
    return root


def build_dart(name="Dart"):
    """A foam dart along +Y with its soft tip at the origin. One colour layer, so all of them are one draw."""
    foam = labyrinth.tint(lathe("Foam", [(0, -0.17), (0.02, -0.17), (0.022, -0.165), (0.022, -0.03), (0, -0.03)], None, 9), "#ff8a2b")
    tip = labyrinth.tint(lathe("Tip", [(0, -0.035), (0.025, -0.035), (0.0265, -0.02), (0.02, -0.004), (0, 0)], None, 9), "#2f7fd6")
    for ob in (foam, tip):
        ob.data.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    dart = labyrinth.join(name, [foam, tip])
    dart.data.materials.clear()
    dart.data.materials.append(material("printed", "#ffffff", 0.7))
    return kit.shade(dart, 40)


def build_button(coll=None, name="Button"):
    """The gold button that ends a round: a star on a wooden plate, facing -Y, its middle at the origin.
    Child: Push, which goes in along +Y."""
    root = empty(name, coll=coll)
    up = (math.pi / 2, 0, 0)  # turns +Z to -Y
    ply, cream = kit.wood("train_wood", "#f0c58b", "#c98f50", 1.0), plastic("home_cream", CREAM)
    place(rbox("Plate", (0.98, 0.09, 0.98), ply, 0.045, 3), (0, -0.045, 0), parent=root, coll=coll)
    place(torus("Collar", 0.36, 0.055, plastic("train_violet", VIOLET), 44, 10), (0, -0.1, 0), up, root, coll)
    for x in (-0.4, 0.4):
        for z in (-0.4, 0.4):
            place(rcyl("Screw", 0.04, 0.03, cream, 0.012, 16, 2), (x, -0.085, z), up, root, coll)
    gold = material("button_gold", "#ffab00", 0.32, coat=0.5)
    push = empty("Push", (0, -0.09, 0), parent=root, coll=coll)
    place(rcyl("Disc", 0.31, 0.14, gold, 0.05, 44, 4), (0, 0, 0), up, push, coll)
    place(slab("PushStar", [rounded(star(0.21, 0.55), 0.055, 3)], 0.05, cream, 0.013, 2), (0, -0.145, 0), parent=push, coll=coll)
    return root
