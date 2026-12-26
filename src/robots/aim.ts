import type { Vector3 } from 'three'
import { groundAt, LEVEL, OUTSIDE, type Box } from './level'

export const RANGE = 45 // m
const FORGIVING = 0.06 // m a robot is wider and taller than it looks
const HELP = 0.12 // rad to either side in which a robot is found without head tracking

/** Something that stands on y. */
export interface Target { x: number; y: number; z: number; radius: number; height: number }
/** robot: which one is hit, or -1. distance: m to the point that is hit. */
export interface Aim { distance: number; robot: number }

/** Where a ray enters a box, or Infinity. 0 when it starts inside. */
function intoBox(from: Vector3, way: Vector3, b: Box): number {
  let near = 0, far = Infinity
  for (const [start, step, low, high] of [[from.x, way.x, b.x1, b.x2], [from.y, way.y, b.y1, b.y2], [from.z, way.z, b.z1, b.z2]]) {
    if (Math.abs(step) < 1e-9) {
      if (start < low || start > high) return Infinity
      continue
    }
    const a = (low - start) / step, c = (high - start) / step
    near = Math.max(near, Math.min(a, c))
    far = Math.min(far, Math.max(a, c))
  }
  return near <= far ? near : Infinity
}

/** Where a ray enters an upright cylinder, or Infinity. */
function intoRobot(from: Vector3, way: Vector3, t: Target): number {
  const x = from.x - t.x, z = from.z - t.z, radius = t.radius + FORGIVING
  const low = t.y - FORGIVING, high = t.y + t.height + FORGIVING
  let near = 0, far = Infinity
  const a = way.x ** 2 + way.z ** 2, b = x * way.x + z * way.z, c = x * x + z * z - radius * radius
  if (a < 1e-9) {
    if (c > 0) return Infinity
  } else {
    const root = b * b - a * c
    if (root < 0) return Infinity
    near = Math.max(near, (-b - Math.sqrt(root)) / a)
    far = (-b + Math.sqrt(root)) / a
  }
  if (Math.abs(way.y) < 1e-9) return from.y >= low && from.y <= high && near <= far ? near : Infinity
  const up = (low - from.y) / way.y, down = (high - from.y) / way.y
  near = Math.max(near, Math.min(up, down))
  far = Math.min(far, Math.max(up, down))
  return near <= far ? near : Infinity
}

/** Where a ray comes down on a level floor: the one that is really there at that spot. */
function ontoFloor(from: Vector3, way: Vector3): number {
  if (way.y > -1e-6) return Infinity
  let nearest = Infinity
  for (const height of new Set([...LEVEL.floors.map(f => f.y), OUTSIDE])) {
    const t = (height - from.y) / way.y
    if (t >= 0 && t < nearest && groundAt(from.x + t * way.x, from.z + t * way.z) >= height - 1e-6) nearest = t
  }
  for (const r of LEVEL.ramps) {
    const slope = (r.to - r.from) / (r.along === 'x' ? r.x2 - r.x1 : r.z2 - r.z1)
    const [run, start] = r.along === 'x' ? [way.x, from.x - r.x1] : [way.z, from.z - r.z1]
    const t = (r.from + slope * start - from.y) / (way.y - slope * run)
    const x = from.x + t * way.x, z = from.z + t * way.z
    if (t >= 0 && t < nearest && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) nearest = t
  }
  return nearest
}

/**
 * What the middle of the view is on. helped: without head tracking you cannot look up or down, so a
 * robot to the front is found whatever its height, as long as nothing hides it.
 */
export function aim(eye: Vector3, gaze: Vector3, boxes: readonly Box[], robots: readonly Target[], helped: boolean): Aim {
  const solid = (way: Vector3) => Math.min(RANGE, ontoFloor(eye, way), ...boxes.map(b => intoBox(eye, way, b)))
  let found: Aim = { robot: -1, distance: solid(gaze) }
  robots.forEach((r, i) => {
    const distance = intoRobot(eye, gaze, r)
    if (distance < found.distance) found = { robot: i, distance }
  })
  if (!helped || found.robot >= 0) return found

  let nearest = Infinity
  robots.forEach((r, i) => {
    const middle = eye.clone().set(r.x, r.y + r.height / 2, r.z).sub(eye)
    const across = Math.hypot(middle.x, middle.z), ahead = Math.hypot(gaze.x, gaze.z)
    if (across < 1e-6 || ahead < 1e-6) return
    const aside = Math.acos(Math.min(1, (middle.x * gaze.x + middle.z * gaze.z) / (across * ahead)))
    if (aside > HELP) return
    const way = middle.normalize(), distance = intoRobot(eye, way, r)
    if (distance >= nearest || distance > solid(way)) return
    nearest = distance
    found = { robot: i, distance }
  })
  return found
}

/** Whether something is close enough to touch, and looked at. helped: facing it is enough. */
export function touches(eye: Vector3, gaze: Vector3, box: Box, reach: number, helped: boolean): boolean {
  if (!helped) return intoBox(eye, gaze, box) <= reach
  const level = eye.clone().setY((box.y1 + box.y2) / 2), way = gaze.clone().setY(0)
  return way.lengthSq() > 1e-6 && intoBox(level, way.normalize(), box) <= reach
}
