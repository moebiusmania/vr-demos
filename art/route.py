"""The toy train's route through the bedroom: the one place that says where the track runs.

Each point is x, y, z in real room metres, as in room.py, and the train's pace there in VR metres
per second. A smooth closed curve passes near the points, not through them. Plain Python, so the
route can be drawn and checked without Blender.
"""
import math

SCALE = 16  # as in room.py: VR metres per room metre
STEP = 0.5  # VR metres between samples, about

ROUTE = [
    # The station on the rug, facing the window. The ride starts at the first point.
    (0.10, -0.42, 0.040, 1.6), (0.10, -0.15, 0.040, 1.6), (0.10, 0.12, 0.040, 2.2), (0.12, 0.38, 0.045, 2.6),
    # Round to the teddy.
    (0.28, 0.62, 0.07, 3.0), (0.47, 0.84, 0.07, 3.0), (0.47, 1.14, 0.06, 2.8), (0.27, 1.40, 0.07, 2.6),
    # Up the books to the bed.
    (-0.05, 1.55, 0.14, 2.2), (-0.40, 1.60, 0.31, 1.9), (-0.75, 1.61, 0.49, 1.9), (-1.10, 1.62, 0.66, 1.9), (-1.42, 1.62, 0.78, 2.0),
    # Over the quilt.
    (-1.74, 1.55, 0.77, 2.6), (-1.95, 1.32, 0.70, 3.2), (-1.98, 1.08, 0.90, 2.6), (-1.96, 0.86, 0.68, 3.6), (-1.92, 0.62, 0.92, 2.2), (-1.85, 0.42, 1.02, 1.7),
    # Off the end, into the teepee and out of its side.
    (-1.74, 0.20, 0.90, 4.0), (-1.62, -0.06, 0.52, 7.0), (-1.51, -0.36, 0.16, 9.0), (-1.45, -0.70, 0.05, 9.0), (-1.47, -1.08, 0.06, 7.5),
    (-1.42, -1.45, 0.06, 6.5), (-1.18, -1.78, 0.06, 6.5),
    # Hops along the wall with the door.
    (-0.84, -2.00, 0.10, 6.5), (-0.52, -2.08, 0.34, 4.0), (-0.20, -2.10, 0.06, 6.5), (0.14, -2.08, 0.30, 4.0), (0.48, -2.00, 0.06, 6.0), (0.80, -1.78, 0.07, 5.5),
    # Up and over the station to the desk.
    (0.94, -1.44, 0.18, 4.4), (0.92, -1.08, 0.44, 3.4), (0.74, -0.70, 0.66, 2.8), (0.44, -0.32, 0.74, 2.6), (0.10, 0.04, 0.60, 3.6), (-0.24, 0.40, 0.62, 3.8),
    (-0.54, 0.78, 0.82, 3.0), (-0.76, 1.20, 0.96, 2.4), (-0.76, 1.66, 0.99, 2.2), (-0.52, 2.06, 0.97, 2.4),
    # Along the window.
    (-0.12, 2.22, 0.95, 2.4), (0.28, 2.24, 0.95, 2.2), (0.68, 2.24, 0.96, 2.1), (1.06, 2.20, 1.02, 2.1), (1.42, 2.06, 1.08, 2.0),
    # Down between the shelf and the teddy.
    (1.70, 1.80, 1.02, 3.2), (1.81, 1.48, 0.70, 6.0), (1.81, 1.12, 0.30, 8.5), (1.78, 0.76, 0.08, 9.0), (1.64, 0.40, 0.06, 7.5), (1.36, 0.14, 0.16, 5.0),
    # The big climb, past the teddy's ear and up to the planets.
    (1.02, 0.10, 0.38, 3.0), (0.77, 0.34, 0.62, 2.2), (0.72, 0.70, 0.86, 2.0), (0.70, 1.08, 1.11, 2.0), (0.50, 1.40, 1.36, 2.0), (0.14, 1.52, 1.61, 2.0),
    (-0.22, 1.42, 1.83, 1.9), (-0.50, 1.16, 2.00, 1.7), (-0.68, 0.84, 2.09, 1.3), (-0.76, 0.50, 2.12, 0.9), (-0.77, 0.18, 2.08, 1.0),
    # All the way down.
    (-0.76, -0.08, 1.88, 4.0), (-0.73, -0.36, 1.46, 8.0), (-0.68, -0.68, 0.92, 11.0), (-0.58, -1.02, 0.38, 13.5), (-0.42, -1.34, 0.08, 14.0),
    (-0.16, -1.60, 0.10, 13.0), (0.20, -1.72, 0.30, 11.0), (0.58, -1.80, 0.54, 9.0), (0.96, -1.92, 0.76, 7.0), (1.34, -2.00, 0.90, 5.4),
    # One and a half times round the rocket.
    (1.72, -2.00, 0.95, 4.8), (2.12, -1.82, 0.93, 4.8), (2.28, -1.38, 0.90, 4.8), (2.12, -0.94, 0.86, 4.8), (1.72, -0.76, 0.81, 4.8), (1.32, -0.94, 0.76, 4.8),
    (1.16, -1.38, 0.71, 4.8), (1.32, -1.82, 0.67, 4.8), (1.72, -2.00, 0.63, 4.8), (2.12, -1.82, 0.60, 4.8), (2.28, -1.38, 0.57, 4.8), (2.12, -0.94, 0.52, 4.8), (1.72, -0.80, 0.42, 4.8),
    # Home.
    (1.28, -0.66, 0.26, 4.8), (0.88, -0.74, 0.10, 4.2), (0.50, -0.88, 0.04, 3.2), (0.20, -0.74, 0.04, 2.0),
]

# The toy of it that stands in the hub, in metres of the real train: a flat stretch in front, a hill behind.
MINI = [(5.4 * math.cos(a), 3.9 * math.sin(a), z, v) for a, z, v in (
    (math.radians(30 * i - 90), z, v) for i, (z, v) in enumerate((
        (0.5, 3.0), (0.5, 2.6), (0.9, 2.2), (2.0, 1.8), (3.6, 1.6), (4.9, 1.4), (5.0, 1.8), (3.4, 3.6), (1.4, 5.0), (0.7, 4.6), (0.9, 4.0), (0.6, 3.6))))]


def spline(u, points, scale):
    """Position plus pace, with first and second derivatives (uniform cubic B-spline)."""
    n = len(points)
    i = int(math.floor(u))
    t = u - i
    p = [points[(i + k - 1) % n] for k in range(4)]
    w = ((1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6)
    d = (-(1 - t) ** 2 / 2, (3 * t ** 2 - 4 * t) / 2, (-3 * t ** 2 + 2 * t + 1) / 2, t ** 2 / 2)
    dd = (1 - t, 3 * t - 2, 1 - 3 * t, t)
    k = (scale, scale, scale, 1)
    return tuple([sum(q[j] * f for q, f in zip(p, c)) * k[j] for j in range(4)] for c in (w, d, dd))


def samples(points=ROUTE, scale=SCALE):
    """Evenly spaced dicts along the loop: at (x, y, z), pace, bank in radians (right side down).
    Returns them with the length of the loop."""
    fine, dist = 64, [0.0]
    pts = [spline(i / fine, points, scale)[0] for i in range(len(points) * fine + 1)]
    for a, b in zip(pts, pts[1:]):
        dist.append(dist[-1] + math.dist(a[:3], b[:3]))
    count = round(dist[-1] / STEP)
    out, j = [], 0
    for i in range(count):
        s = dist[-1] * i / count
        while dist[j + 1] < s:
            j += 1
        u = (j + (s - dist[j]) / (dist[j + 1] - dist[j])) / fine
        p, d, dd = spline(u, points, scale)
        flat = math.hypot(d[0], d[1])
        turn = (d[0] * dd[1] - d[1] * dd[0]) / max(flat, 1e-6) ** 3  # 1 / radius seen from above; left is positive
        out.append(dict(at=tuple(p[:3]), pace=p[3], bank=math.atan(-turn * p[3] ** 2 / 9.8), turn=turn))
    # Rails can't twist suddenly, and past some 32 degrees a wooden train would fall over.
    reach = 6
    banks = [max(-0.56, min(0.56, 1.2 * o["bank"])) for o in out]
    for i, o in enumerate(out):
        w = [reach + 1 - abs(k) for k in range(-reach, reach + 1)]
        o["bank"] = sum(banks[(i + k) % count] * f for k, f in zip(range(-reach, reach + 1), w)) / sum(w)
    return out, dist[-1]


def axes(out, i):
    """Unit vectors at sample i: ahead, right and up of the track, banking included."""
    a, b = out[i - 1]["at"], out[(i + 1) % len(out)]["at"]
    f = [q - p for p, q in zip(a, b)]
    k = math.hypot(*f)
    f = [c / k for c in f]
    h = math.hypot(f[0], f[1])
    right = [f[1] / h, -f[0] / h, 0.0]
    up = [right[1] * f[2], -right[0] * f[2], right[0] * f[1] - right[1] * f[0]]
    c, s = math.cos(out[i]["bank"]), math.sin(out[i]["bank"])
    return f, [r * c - u * s for r, u in zip(right, up)], [u * c + r * s for r, u in zip(right, up)]
