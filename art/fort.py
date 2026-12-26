"""Robot tag: a cardboard fort on the bedroom floor, and the toys you find in it.

The fort is built from src/robots/level.json, the same file the app walks through. Its light and
colour are baked into one texture, like the train ride's. The blaster, its darts and the gold
button are live.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import kit
import labyrinth
import ride
import room
import sets
import studio
from kit import ball, cardboard, circle, empty, lathe, material, place, plastic, rbox, rcyl, rect, rounded, slab, star, torus, tube

LEVEL = json.load(open(os.path.join(os.path.dirname(kit.HERE), "src", "robots", "level.json")))
THICK, TOP, GROUND = 0.2, 2.5, -0.45  # as in src/robots/level.ts
LIFT = 0.03  # the lowest paper lies this far above the floorboards
EYES = (1.6, 2.15, 2.55)  # above the floor: standing, jumping, jumping on a block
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


# ---------------------------------------------------------------- fort

# The level's x and z are the app's: z grows toward you, so it is -y here.
FACING = {"+z": 0, "+x": math.pi / 2, "-z": math.pi, "-x": -math.pi / 2}
# One colour to a room: on the walls, along their foot, and on the floor.
WALLS = dict(start="#f9dcdc", corridor="#d3eee1", big="#d6e6f8", last="#e0d6f5")
FEET = dict(start="#f39aa2", corridor="#69c4aa", big="#76aeea", last="#a488de")
FLOORS = dict(start="#f1dfc4", corridor="#f3e9d4", big="#bfe0b4", pit="#58aee6", last="#bba8ea")


def paper(color):
    return material("paper_" + color[1:], color, 0.9)


def wax(color):
    return material("drawn_" + color[1:], color, 0.7)


def on(s, x, z, toward, y=0.0):
    """An empty on a wall: X runs along the wall, Z is up, and what faces -Y faces `toward`."""
    return empty("On", (x, -z, y), rot=(0, 0, FACING[toward]), parent=s.root, coll=s.coll)


def crate(s, name, x1, x2, z1, z2, y1, y2, mat, r=0.03):
    return s.put(rbox(name, (x2 - x1, z2 - z1, y2 - y1), mat, r, 2), ((x1 + x2) / 2, -(z1 + z2) / 2, (y1 + y2) / 2), parent=s.root)


def floor_at(x, z):
    found = [f for f in LEVEL["floors"] if f["x1"] <= x <= f["x2"] and f["z1"] <= z <= f["z2"]]
    return found[-1] if found else None


def height_at(x, z):
    for r in LEVEL["ramps"]:
        if r["x1"] <= x <= r["x2"] and r["z1"] <= z <= r["z2"]:
            up = (x - r["x1"]) / (r["x2"] - r["x1"]) if r["along"] == "x" else (z - r["z1"]) / (r["z2"] - r["z1"])
            return r["from"] + up * (r["to"] - r["from"])
    f = floor_at(x, z)
    return f["y"] if f else GROUND


def floors(s):
    """All floors as one surface, with the sides of every step in it."""
    names = [f["name"] for f in LEVEL["floors"]]
    xs = sorted({v for f in LEVEL["floors"] for v in (f["x1"], f["x2"])})
    zs = sorted({v for f in LEVEL["floors"] for v in (f["z1"], f["z2"])})
    middle = lambda a, i: (a[i] + a[i + 1]) / 2 if 0 <= i < len(a) - 1 else 1e3
    bm = bmesh.new()

    def quad(points, normal, m):
        f = bm.faces.new([bm.verts.new((x, -z, y)) for x, y, z in points])
        f.normal_update()
        if f.normal.dot(Vector(normal)) < 0:
            f.normal_flip()
        f.material_index = m

    for i in range(len(xs) - 1):
        for k in range(len(zs) - 1):
            f = floor_at(middle(xs, i), middle(zs, k))
            if not f:
                continue
            (x1, x2), (z1, z2), y = xs[i:i + 2], zs[k:k + 2], f["y"]
            quad([(x1, y, z1), (x2, y, z1), (x2, y, z2), (x1, y, z2)], (0, 0, 1), names.index(f["name"]))
            for di, dk, a, b, n in ((-1, 0, (x1, z1), (x1, z2), (-1, 0, 0)), (1, 0, (x2, z1), (x2, z2), (1, 0, 0)), (0, -1, (x1, z1), (x2, z1), (0, 1, 0)), (0, 1, (x1, z2), (x2, z2), (0, -1, 0))):
                other = floor_at(middle(xs, i + di), middle(zs, k + dk))
                low = other["y"] if other else GROUND
                if low < y - 1e-6:
                    quad([(a[0], low, a[1]), (b[0], low, b[1]), (b[0], y, b[1]), (a[0], y, a[1])], n, len(names))
    ob = kit.mesh_object("Floor", bm, None, smooth=False)
    for n in names:
        ob.data.materials.append(paper(FLOORS[n]))
    ob.data.materials.append(cardboard())
    s.put(ob, parent=s.root)


def pieces(wall):
    """The solid parts of a wall around its openings, as in dartBoxes() in src/robots/level.ts."""
    upright = wall["x1"] == wall["x2"]
    start, end = (wall["z1"], wall["z2"]) if upright else (wall["x1"], wall["x2"])
    h = THICK / 2
    box = lambda a, b, y1, y2: (wall["x1"] - h, wall["x1"] + h, a, b, y1, y2) if upright else (a, b, wall["z1"] - h, wall["z1"] + h, y1, y2)
    out, at = [], start - h
    for o in sorted(wall["openings"], key=lambda o: o["from"]):
        out += [box(at, o["from"], GROUND, TOP), box(o["from"], o["to"], GROUND, o["y1"]), box(o["from"], o["to"], o["y2"], TOP)]
        at = o["to"]
    return [p for p in [*out, box(at, end + h, GROUND, TOP)] if min(p[1] - p[0], p[3] - p[2], p[5] - p[4]) > 0.01]


def walls(s, r, detail):
    """Panels cut from boxes, taped together, with stacked wooden blocks at the corners."""
    boards = [cardboard(), cardboard("cardboard_pale", "#d9aa70"), cardboard("cardboard_deep", "#bd8a55")]
    tapes = [material("tape_set", "#f3e3b4", 0.35), paper("#ffb4a8"), paper("#a9dfd6"), paper("#c9b4ec")]
    for wall in LEVEL["walls"]:
        for x1, x2, z1, z2, y1, y2 in pieces(wall):
            along = x2 - x1 > z2 - z1
            length = max(x2 - x1, z2 - z1)
            n = max(1, round(length / 2.4)) if detail and y2 - y1 > 2 else 1
            cuts = [0, *sorted((i + r.uniform(-0.14, 0.14)) / n for i in range(1, n)), 1]
            for a, b in zip(cuts, cuts[1:]):
                span = (x1 + a * length, x1 + b * length, z1, z2) if along else (x1, x2, z1 + a * length, z1 + b * length)
                crate(s, "Panel", *span, y1, y2, r.choice(boards), 0.022)
                for side in (-1, 1) if detail else ():  # coloured paper, with the board showing round it
                    x, z = (sum(span[:2]) / 2, z1 + THICK / 2 + side * THICK / 2) if along else (x1 + THICK / 2 + side * THICK / 2, sum(span[2:]) / 2)
                    here = floor_at(x + (0 if along else side * 0.3), z + (side * 0.3 if along else 0))
                    if here:
                        foot, wide = max(y1, here["y"]), (span[1] - span[0] if along else span[3] - span[2]) - 0.1
                        k = on(s, x, z, ("+z" if side > 0 else "-z") if along else ("+x" if side > 0 else "-x"))
                        s.put(rbox("Sheet", (wide, 0.012, y2 - foot - 0.1), paper(WALLS[here["name"]]), 0), (0, 0, (y2 + foot) / 2), (0, r.uniform(-0.006, 0.006), 0), k)
            for c in cuts[1:-1]:
                for side in (-1, 1):
                    x, z = (x1 + c * length, (z1 + z2) / 2 + side * THICK / 2) if along else ((x1 + x2) / 2 + side * THICK / 2, z1 + c * length)
                    k = on(s, x, z, ("+z" if side > 0 else "-z") if along else ("+x" if side > 0 else "-x"))
                    for y in (0.95 + r.uniform(-0.15, 0.15), 1.95 + r.uniform(-0.15, 0.15)):
                        s.put(rbox("Tape", (0.42, 0.02, 0.15), r.choice(tapes), 0.006, 2), (0, 0, y), (0, r.uniform(-0.12, 0.12), 0), k)
    corners = sorted({(w["x" + e], w["z" + e]) for w in LEVEL["walls"] for e in "12"} | {(-2.0, -2.0), (2.0, -2.0), (-11.0, -15.5), (-11.0, -21.5)})
    ply = kit.wood("fort_ply", "#f0c58b", "#c98f50", 1.0)
    paint = [plastic("toy_" + c[1:], c) for c in (CORAL, BLUE, "#4cc38a", VIOLET, ORANGE, TEAL)]
    for i, (x, z) in enumerate(corners):
        if detail:
            for k in range(5):
                y = GROUND + 0.6 * k
                s.put(rbox("PostBlock", (0.4, 0.4, 0.6), ply if k % 2 else paint[(i + k) % len(paint)], 0.035, 3), (x, -z, y + 0.3), (0, 0, r.uniform(-0.03, 0.03)), s.root)
        else:
            crate(s, "Post", x - 0.2, x + 0.2, z - 0.2, z + 0.2, GROUND, TOP + 0.05, ply)
        s.put(lathe("PostCap", [(0, 0), (0.17, 0), (0.19, 0.03), (0.19, 0.08), (0.13, 0.2), (0.05, 0.3), (0, 0.32)], paint[(i + 3) % len(paint)], 28), (x, -z, TOP + 0.05), parent=s.root)


def steps(s):
    colours = [plastic("toy_" + c[1:], c) for c in (ORANGE, "#ff8fb0", CORAL)]
    for r in LEVEL["ramps"]:
        low, n = min(r["from"], r["to"]), 3
        for k in range(n):
            a, b = k / n, (k + 1) / n
            y = r["from"] + (a + b) / 2 * (r["to"] - r["from"])
            span = lambda lo, hi: (lo + a * (hi - lo), lo + b * (hi - lo))
            x, z = (span(r["x1"], r["x2"]), (r["z1"], r["z2"])) if r["along"] == "x" else ((r["x1"], r["x2"]), span(r["z1"], r["z2"]))
            crate(s, "Step", *x, *z, low - 0.02, y, colours[k], 0.03)


def low_blocks(s, detail):
    for i, b in enumerate(LEVEL["blocks"]):
        c = ("#8a63d2", CORAL, "#4cc38a", ORANGE, BLUE, "#ff8fb0")[i % 6]
        crate(s, "Block", b["x1"], b["x2"], b["z1"], b["z2"], b["y1"], b["y2"], plastic("toy_" + c[1:], c), 0.05)
        if not detail:
            continue
        w, d, x, z = b["x2"] - b["x1"], b["z2"] - b["z1"], (b["x1"] + b["x2"]) / 2, (b["z1"] + b["z2"]) / 2
        cream = plastic("home_cream", CREAM)
        s.put(slab("BlockTop", [rect(w - 0.2, d - 0.2, 0.08)], 0.03, cream, 0.01, 2), (x, -z, b["y2"]), (-math.pi / 2, 0, 0), s.root)
        s.put(slab("BlockStar", [rounded(star(min(w, d) * 0.3, 0.55), 0.05, 3)], 0.04, plastic("toy_" + c[1:], c), 0.01, 2), (x, -z, b["y2"] + 0.01), (-math.pi / 2, 0, 0.3 * i), s.root)
        for toward, wide in (("+z", w), ("-z", w), ("+x", d), ("-x", d)):
            px = x + {"+x": w / 2, "-x": -w / 2}.get(toward, 0)
            pz = z + {"+z": d / 2, "-z": -d / 2}.get(toward, 0)
            s.put(slab("BlockSide", [rect(wide - 0.22, 0.2, 0.05)], 0.02, cream, 0.008, 2), (0, 0, 0.2), parent=on(s, px, pz, toward))


def door(s, detail):
    """A shutter of cardboard in front of the doorway, which slides up between two rulers."""
    d = LEVEL["door"]
    x, z, wide = d["x"] + THICK / 2, (d["z1"] + d["z2"]) / 2, d["z2"] - d["z1"]
    out = [crate(s, "DoorPanel", x, x + 0.12, d["z1"] + 0.005, d["z2"] - 0.005, 0.01, d["height"] + 0.02, cardboard("cardboard_pale", "#d9aa70"), 0.025)]
    ruler, ink = kit.wood("ruler", "#ffdf9a", "#e9b866", 1.0), material("robot_ink", INK, 0.45)
    for side in (-1, 1):
        at = z + side * (wide / 2 + 0.08)
        crate(s, "Ruler", x, x + 0.14, at - 0.08, at + 0.08, 0, 2 * d["height"] + 0.2, ruler, 0.02)
        if detail:
            k = on(s, x + 0.14, at, "+x")
            for i in range(1, 42):
                w = 0.11 if i % 5 == 0 else 0.06
                s.put(rbox("Tick", (w, 0.008, 0.014), ink, 0), (side * (0.08 - w / 2), 0, 0.1 * i), parent=k)
    if detail:
        k = on(s, x + 0.12, z, "+x")
        add = lambda ob, loc=(0, 0, 0), rot=(0, 0, 0): out.append(s.put(ob, loc, rot, k))
        add(slab("DoorPaint", [rect(wide - 0.22, d["height"] - 0.24, 0.12)], 0.02, paper("#ff8f5a"), 0.008, 2), (0, 0, d["height"] / 2))
        for i in range(2):  # it goes up
            v = 1.42 + 0.27 * i
            add(tube("Chevron", [(-0.42, 0, v - 0.2), (0, 0, v + 0.08), (0.42, 0, v - 0.2)], 0.045, wax(CREAM), res=2, smooth=False), (0, -0.01, 0))
        add(torus("TabRim", 0.23, 0.035, plastic("home_cream", CREAM), 40, 8), (0, -0.015, 0.8), (math.pi / 2, 0, 0))
        add(rcyl("Tab", 0.2, 0.06, plastic("button_gold", "#ffab00"), 0.02, 40, 3), (0, 0, 0.8), (math.pi / 2, 0, 0))
        add(slab("TabUp", [rounded([(0, 0.11), (0.11, -0.01), (0.045, -0.01), (0.045, -0.1), (-0.045, -0.1), (-0.045, -0.01), (-0.11, -0.01)], 0.02, 2)], 0.02, plastic("home_cream", CREAM), 0.005, 1), (0, -0.066, 0.8))
    return out


def drawings(s, r):
    """Paper and crayon on the walls and floors. Flat: the app only has them as a picture."""
    ink = "#5a4668"

    def line(k, points, color, r=0.026, closed=False, bent=True):
        s.put(tube("Drawn", [(x, 0, z) for x, z in points], r, wax(color), closed, 1, bent), parent=k)

    layer = [0]

    def cut(k, outline, color, x=0.0, z=0.0, turn=0.0, lift=0.0):
        layer[0] = (layer[0] + 1) % 12  # no two pieces that overlap may lie in one plane
        s.put(slab("Cut", [outline], 0.02, paper(color), 0.004, 1), (x, -lift - 0.004 - 0.0009 * layer[0], z), (0, turn, 0), k)

    def flat(x, z, turn=0.0):
        """Lying on the floor; its Z points ahead."""
        return empty("Flat", (x, -z, height_at(x, z)), rot=(-math.pi / 2, 0, turn), parent=s.root, coll=s.coll)

    def band(x, z, toward, wide, color, y=0.0, high=0.42):
        n = max(3, round(wide / 0.5))
        top = [(wide / 2 - wide * i / (4 * n), high + 0.07 * math.sin(i * math.pi / 2)) for i in range(4 * n + 1)]
        cut(on(s, x, z, toward, y), [(-wide / 2, 0), (wide / 2, 0), *top], color)

    band(0, 1.9, "-z", 4.7, FEET["start"], 0.45)
    band(-2.4, 0, "+x", 3.7, FEET["start"], 0.45)
    band(2.4, 0, "-x", 3.7, FEET["start"], 0.45)
    band(-1.9, -7.5, "+x", 10.7, FEET["corridor"])
    band(1.9, -7.5, "-x", 10.7, FEET["corridor"])
    band(-6.5, -13.1, "-z", 8.7, FEET["big"])
    band(2.9, -18.5, "-x", 10.7, FEET["big"])
    band(-4, -23.9, "+z", 13.7, FEET["big"])
    band(-10.9, -15.25, "+x", 4.0, FEET["big"])
    band(-10.9, -21.75, "+x", 4.0, FEET["big"])
    band(-14, -15.6, "-z", 5.6, FEET["last"])
    band(-14, -21.4, "+z", 5.6, FEET["last"])
    band(-16.9, -18.5, "+x", 5.6, FEET["last"])
    band(-11.1, -16.55, "-x", 1.6, FEET["last"])
    band(-11.1, -20.45, "-x", 1.6, FEET["last"])

    # Start: a sunny day behind you, a rocket and bricks beside you.
    k = on(s, 0, 1.9, "-z", 0.45)
    cut(k, circle(0.34, n=32), "#ffb27a", 1.3, 1.45)
    for i in range(10):
        a = 2 * math.pi * i / 10
        line(k, [(1.3 + 0.44 * math.cos(a), 1.45 + 0.44 * math.sin(a)), (1.3 + 0.58 * math.cos(a), 1.45 + 0.58 * math.sin(a))], ORANGE, 0.03, bent=False)
    cut(k, rounded([(-1.7, 0.5), (-0.5, 0.5), (-0.5, 1.15), (-1.7, 1.15)], 0.05), "#a8c8ee")
    cut(k, rounded([(-1.95, 1.12), (-0.25, 1.12), (-1.1, 1.72)], 0.06), "#ff8f82")
    cut(k, rect(0.26, 0.42, 0.05), "#fff3dc", -1.1, 0.73, lift=0.012)
    k = on(s, 2.4, 0, "-x", 0.45)
    cut(k, rounded([(-0.24, 0.75), (0.24, 0.75), (0.27, 1.25), (0, 1.8), (-0.27, 1.25)], 0.09), "#fff3dc")
    for side in (-1, 1):
        cut(k, rounded([(side * 0.22, 0.72), (side * 0.5, 0.62), (side * 0.27, 1.12)], 0.04), "#ff8f82", lift=0.004)
        for x, z in ((0.95, 1.55), (1.35, 0.95)):
            cut(k, rounded(star(0.13, 0.55), 0.03, 2), "#c9b4ec", side * x, z, 0.3 * side)
    cut(k, circle(0.11, n=24), "#7cc4ee", 0, 1.28, lift=0.012)
    k = on(s, -2.4, 0, "+x", 0.45)
    for row in range(3):
        for i in range(4):
            x, z = -1.3 + 0.8 * i + (0.35 if row % 2 else 0), 0.75 + 0.42 * row
            if x < 1.6:
                line(k, [(x - 0.33, z - 0.15), (x + 0.33, z - 0.15), (x + 0.33, z + 0.15), (x - 0.33, z + 0.15)], CORAL, 0.02, True, False)

    # Corridor: robots on the march, the way you are going (on this wall, ahead is to the right).
    k = on(s, 1.9, -7.5, "-x")
    for i, c in enumerate(("#8a63d2", "#2f7fd6", "#0f9d8f", "#ff5b4a")):
        x, h = -4.0 + 2.4 * i, (1.0, 1.35, 0.85, 1.2)[i]
        w = 0.42 * h
        box = lambda x0, x1, z0, z1: [(x + a * w, 0.62 + b * h) for a, b in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
        line(k, box(-0.5, 0.5, 0.18, 0.62), c, 0.026, True, False)
        line(k, box(-0.42, 0.42, 0.68, 1.02), c, 0.026, True, False)
        for side in (-1, 1):
            line(k, [(x + side * 0.24 * w, 0.62 + 0.18 * h), (x + side * 0.24 * w + 0.1 * h * (side > 0), 0.62)], c, 0.026, bent=False)
            line(k, [(x + side * 0.5 * w, 0.62 + 0.5 * h), (x + side * 0.85 * w, 0.62 + (0.32 if side < 0 else 0.6) * h)], c, 0.026, bent=False)
            cut(k, circle(0.055 * h, n=16), ink, x + side * 0.17 * w, 0.62 + 0.86 * h, lift=0.004)
        line(k, [(x, 0.62 + 1.02 * h), (x, 0.62 + 1.14 * h)], c, 0.02, bent=False)
    for z in (-4.4, -6.2, -8.0, -9.8, -11.6):  # this way
        cut(flat(0, z), rounded([(0, 0.42), (0.36, 0.02), (0.13, 0.02), (0.13, -0.4), (-0.13, -0.4), (-0.13, 0.02), (-0.36, 0.02)], 0.05, 3), "#ffb27a")

    # Big room: a paper town far ahead, a rainbow in the sun, clouds beside the door.
    k = on(s, -4, -23.9, "+z")
    tints = ("#ff8f82", "#ffd9b8", "#c9b4ec", "#7cc4ee", "#ffb27a", "#a9dfd6", "#ffb4c8")
    for i in range(12):
        x, w, h = -5.9 + 1.08 * i, 0.9 + r.uniform(-0.1, 0.12), r.uniform(1.0, 1.75)
        roof = i % 3
        top = [(w / 2, h), (-w / 2, h)] if roof == 0 else [(w / 2 + 0.08, h), (0, h + 0.42), (-w / 2 - 0.08, h)] if roof == 1 else [(w / 2 * math.cos(a), h + w / 2 * math.sin(a)) for a in [math.pi * j / 10 for j in range(11)]]
        cut(k, [(-w / 2, 0.35), (w / 2, 0.35), *top], tints[i % len(tints)], x, 0, lift=0.004 * (i % 2))
        for j in range(2):
            cut(k, rect(0.2, 0.26, 0.05), "#fff3dc", x + (j - 0.5) * 0.36, h - 0.28, lift=0.014)
    k = on(s, 2.9, -18.4, "-x")
    for i, c in enumerate(("#ff8f82", "#ffb27a", "#ffe3a0", "#a9dfa0", "#7cc4ee", "#c9b4ec")):
        a = 1.95 - 0.2 * i
        cut(k, [(a * math.cos(t), 0.45 + a * math.sin(t)) for t in [math.pi * j / 28 for j in range(29)]], c, 0, 0, lift=0.003 * i)
    cut(k, [(0.75 * math.cos(t), 0.45 + 0.75 * math.sin(t)) for t in [math.pi * j / 20 for j in range(21)]], "#d9aa70", lift=0.02)

    def cloud(k, x, z, size, color="#f4f8ff"):
        for dx, dz, q in ((-0.42, 0, 0.26), (0, 0.12, 0.36), (0.42, 0, 0.28), (0.05, -0.05, 0.3)):
            cut(k, circle(q * size, n=24), color, x + dx * size, z + dz * size, lift=0.003 * abs(dx))

    k = on(s, -10.9, -18.5, "+x")
    cloud(k, 3.3, 1.55, 1.2)
    cloud(k, -3.3, 1.7, 1.3)
    k = on(s, -6.5, -13.1, "-z")
    for i in range(6):  # flowers, as tall as you
        x, h, c = -3.6 + 1.4 * i, r.uniform(0.95, 1.6), ("#ff8f82", "#c9b4ec", "#ffb27a", "#ffb4c8")[i % 4]
        line(k, [(x, 0.4), (x + 0.06, 0.4 + h * 0.4), (x, 0.4 + h)], "#4cc38a", 0.03)
        for j in range(6):
            a = 2 * math.pi * j / 6
            cut(k, circle(0.12, n=16), c, x + 0.17 * math.cos(a), 0.4 + h + 0.17 * math.sin(a))
        cut(k, circle(0.1, n=16), "#fff3dc", x, 0.4 + h, lift=0.012)

    # Sunken middle: a paper pond.
    for i, (x, z) in enumerate(((-6.0, -20.2), (-3.4, -19.9), (-1.6, -18.9), (-5.4, -18.4), (-3.7, -18.0), (-1.7, -17.0), (-6.4, -16.7))):
        line(flat(x, z), [(-0.45 + 0.15 * j, 0.07 * math.sin(j * math.pi / 2)) for j in range(7)], "#f4f8ff", 0.024)
        if i % 2:
            k = flat(x + 0.4, z + 0.75, 0.7 * i)
            cut(k, [(0.26 * math.cos(a), 0.15 * math.sin(a)) for a in [2 * math.pi * j / 20 for j in range(20)]], ("#ffb27a", "#ff8f82")[i % 4 // 2])
            cut(k, rounded([(0.2, 0), (0.42, 0.15), (0.42, -0.15)], 0.03, 2), ("#ffb27a", "#ff8f82")[i % 4 // 2])
            cut(k, circle(0.025, n=10), ink, -0.13, 0.04, lift=0.012)

    # Last room: night, for sleepy robots.
    for x, z, toward in ((-14, -15.6, "-z"), (-14, -21.4, "+z")):
        k = on(s, x, z, toward)
        for i in range(7):
            cut(k, rounded(star(r.uniform(0.1, 0.19), 0.55), 0.03, 2), ("#fff3dc", "#ffd9b8", "#b9d6f5")[i % 3], -2.4 + 0.8 * i, 1.0 + 0.95 * r.random(), r.uniform(-0.4, 0.4))
    k = on(s, -16.9, -18.5, "+x")
    for side in (-1, 1):
        cut(k, rounded(star(0.24, 0.55), 0.05, 2), "#fff3dc", side * 1.55, 1.5, 0.2 * side)
        cut(k, rounded(star(0.13, 0.55), 0.03, 2), "#b9d6f5", side * 2.15, 1.0, -0.3 * side)
    k = flat(LEVEL["button"]["x"] + 1.5, LEVEL["button"]["z"])
    cut(k, circle(0.85, n=40), "#fff3dc")
    cut(k, rounded(star(0.7, 0.55), 0.12, 3), "#ffb27a", lift=0.012)


def build_fort(s, detail=True):
    """The whole fort. Without detail only what needs a shape of its own; the rest is painted on.
    Returns the parts of the door, which moves."""
    r = kit.rnd(8)
    floors(s)
    walls(s, r, detail)
    steps(s)
    low_blocks(s, detail)
    at = LEVEL["sign"]
    words = "Put the robots to sleep!\nStick or hold: walk\nTrigger or tap: shoot\nA: jump or open"
    sets.sign(s, s.root, words if detail else "", "#0f9d8f", (at["x"], -at["z"] - 0.15, at["y"] + 0.06), 4.72, 1.24, 0.25, posts=(CORAL, BLUE))
    if detail:
        drawings(s, r)
    return door(s, detail)


def stand():
    """The spot in the bedroom."""
    at = LEVEL["room"]
    return sets.Set(room.stage("Robots", at["x"], at["y"], (LIFT - GROUND) / room.SCALE, math.radians(at["yaw"])))


def set_up():
    """The fort in the bedroom, with its button; the live robots come later."""
    s = stand()
    build_fort(s)
    b = LEVEL["button"]
    button = build_button(s.coll)
    button.parent, button.location, button.rotation_euler = s.root, (b["x"], -b["z"], b["y"]), (0, 0, FACING["+x"])
    return s


# ---------------------------------------------------------------- light

def eyes():
    """Where the visitor's eyes can be, in the fort's own metres."""
    out = []
    for i in range(-19, 5):
        for k in range(-28, 3):
            x, z = 0.9 * (i + 0.5 * (k % 2)), 0.9 * k
            if floor_at(x, z) and all(not (w["x1"] - 0.38 < x < w["x2"] + 0.38 and w["z1"] - 0.38 < z < w["z2"] + 0.38) for w in LEVEL["walls"]):
                out += [(x, -z, height_at(x, z) + h) for h in EYES]
    return np.array(out)


def simple_parts():
    """Room and fort in simple shapes, in the room's place: (name, mesh). The fort comes last."""
    out = ride.simple_room(lambda: room.light_room("early", room.build()[1]))
    for name, me in out:
        if name == "Backdrop":  # in tiles, or the piece behind the window would go unnoticed
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=23, use_grid_fill=True)
            bm.to_mesh(me)
            bm.free()
    with ride.simple_shapes(sys.modules[__name__]):
        s = stand()
        moving = {o.name for o in build_fort(s, detail=False)}
    bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type in {"MESH", "CURVE"} and o.name != "Words"]
    door_, level = [o for o in obs if o.name in moving], [o for o in obs if o.name not in moving]
    out += [(name, ride.joined(name, group).data) for name, group in (("Level", level), ("Door", door_))]
    for _, me in out:
        me.materials.clear()
    at = s.root.matrix_world.copy()
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    return out, at


def part(ob, name, wanted):
    """The faces of ob whose part number is wanted."""
    me = ob.data.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    number = bm.faces.layers.int["part"]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not wanted(f[number])], context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.name = name
    return kit.link(bpy.data.objects.new(name, me))


def underside(door):
    """Close the shutter from below, in the colour of its edge. While it is shut nobody can see that
    face, so it was dropped; once it hangs overhead everybody can."""
    bm = bmesh.new()
    bm.from_mesh(door.data)
    uv = bm.loops.layers.uv.active
    edge = max((f for f in bm.faces if abs(f.normal.y) > 0.9), key=lambda f: f.calc_area())
    spot = sum((l[uv].uv for l in edge.loops), Vector((0, 0))) / len(edge.loops)
    lo, hi = (Vector(c(v.co[k] for v in bm.verts) for k in range(3)) for c in (min, max))
    face = bm.faces.new([bm.verts.new((x, y, lo.z)) for x, y in ((lo.x, lo.y), (lo.x, hi.y), (hi.x, hi.y), (hi.x, lo.y))])
    for l in face.loops:
        l[uv].uv = spot
    bm.to_mesh(door.data)
    bm.free()


def build(folder, pictures, sizes, samples):
    """The fort, and the bedroom as far as it can be seen from there, each with its colour and light
    baked into one picture. Returns the objects for robots-level.glb."""
    parts, at = simple_parts()
    n = len(parts) - 2
    low = ride.prune(parts, np.array([at @ Vector(e) for e in eyes()]), edges=lambda i: i < n)
    lows = [part(low, "Fort", lambda i: i >= n), part(low, "Around", lambda i: i < n)]
    bpy.data.objects.remove(low)
    # Words need more of the picture than walls do.
    sign, back, sharp = LEVEL["sign"], at.inverted(), lows[0].data.attributes.new("sharp", "FLOAT", "FACE").data
    for f in lows[0].data.polygons:
        c, facing = back @ f.center, back.to_3x3() @ f.normal
        sharp[f.index].value = 3.0 if facing.y < -0.9 * facing.length and c.z > sign["y"] - 0.5 and abs(c.y + sign["z"]) < 0.3 else 1.0
    for ob, size in zip(lows, sizes):
        ride.unwrap(ob, size)
    store = os.path.join(folder, "simple-fort.blend")
    bpy.data.libraries.write(store, set(lows))

    kit.reset()
    _, coll = room.build()
    set_up()
    room.light_room("early", coll)
    for ob in bpy.data.objects:  # stands in for the shine that a bake leaves out
        if ob.type == "LIGHT" and ob.name.startswith(("Fill", "Ceiling")):
            ob.data.energy *= ride.SOFTER
    bpy.context.view_layer.update()
    ride.fused("Everything", [o for o in bpy.data.objects if o.type in {"MESH", "CURVE"} and not o.name.startswith(("Backdrop", "Hill", "Cloud"))])
    ride.matte()
    studio.setup(bpy.context.scene, 64, 64, samples)
    out = []
    for name, picture, size in zip(("Fort", "Around"), pictures, sizes):
        with bpy.data.libraries.load(store) as (source, target):
            target.objects = [name]
        low = kit.link(target.objects[0])
        ride.paint_room(low, picture, size, samples)
        low.data.materials.clear()
        low.data.materials.append(material("painted_" + name.lower(), "#ffffff", 1.0))
        low.data.transform(at.inverted())
        made = [part(low, "Level", lambda i: i == n), part(low, "Door", lambda i: i > n)] if name == "Fort" else [part(low, "Room", lambda i: True)]
        bpy.data.objects.remove(low)
        if name == "Fort":
            underside(made[1])
        for ob in made:
            for a in [a.name for a in ob.data.attributes if a.name in {"part", "near", "sharp"}]:
                ob.data.attributes.remove(ob.data.attributes[a])
        pieces = [*ride.cells(made[0], made[0].name, 9.0 if name == "Fort" else 26.0), *made[1:]]
        for ob in pieces:  # out of the way: they no longer stand in the fort's place, and would shade the room
            bpy.context.scene.collection.objects.unlink(ob)
        out += pieces
    for ob in out:
        kit.link(ob)
        ob.data.calc_loop_triangles()
    print("triangles", {o.name: len(o.data.loop_triangles) for o in out})
    return out
