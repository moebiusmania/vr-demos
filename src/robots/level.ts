import type { Wall } from '../maze/generate'
import data from './level.json'

/** Seen from above; x1 < x2 and z1 < z2. */
export interface Rect { x1: number; x2: number; z1: number; z2: number }
export interface Box extends Rect { y1: number; y2: number }
/** from, to: along the wall, in the direction the wall runs. */
export interface Opening { from: number; to: number; y1: number; y2: number; door?: boolean }

interface Level {
  start: { x: number; z: number }
  /** A later floor lies on top of the earlier ones, even when it is lower: the pit is a hole in the big room. */
  floors: (Rect & { name: string; y: number })[]
  /** from, to: height at the low and the high end along x or z. */
  ramps: (Rect & { along: string; from: number; to: number })[]
  walls: (Wall & { openings: Opening[] })[]
  blocks: Box[]
  door: { x: number; z1: number; z2: number; height: number }
  button: { x: number; y: number; z: number }
  sign: { x: number; y: number; z: number }
  /** Where the picture of the far room was taken from. */
  middle: { x: number; z: number }
  /** Where the fort stands in the bedroom, for the scripts in art/. */
  room: { x: number; y: number; yaw: number }
}

/** The cardboard fort, in metres. y = 0 is the floor of the corridor. art/fort.py builds it from the same file. */
export const LEVEL: Level = data
/** The floor of the bedroom around the fort. */
export const OUTSIDE = -0.45
export const WALL_TOP = 2.5
export const THICKNESS = 0.2

/** The shutter, which hangs in front of the wall while it is shut. */
export const SHUTTER: Box = {
  x1: LEVEL.door.x + THICKNESS / 2, x2: LEVEL.door.x + THICKNESS / 2 + 0.12,
  z1: LEVEL.door.z1, z2: LEVEL.door.z2, y1: 0, y2: LEVEL.door.height,
}

const within = (r: Rect, x: number, z: number) => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2
const tops = LEVEL.floors.toReversed()

/** Height of the floor or ramp here, without the blocks on it. */
export function groundAt(x: number, z: number): number {
  const ramp = LEVEL.ramps.find(r => within(r, x, z))
  if (ramp) {
    const up = ramp.along === 'x' ? (x - ramp.x1) / (ramp.x2 - ramp.x1) : (z - ramp.z1) / (ramp.z2 - ramp.z1)
    return ramp.from + up * (ramp.to - ramp.from)
  }
  return tops.find(f => within(f, x, z))?.y ?? OUTSIDE
}

/** Top of the block that lies here, if any. */
export function blockAt(x: number, z: number): number | null {
  return LEVEL.blocks.find(b => within(b, x, z))?.y2 ?? null
}

/** What stops the visitor: walls with their gaps, and the doorway while it is shut. */
export function solidWalls(doorOpen: boolean): Wall[] {
  return LEVEL.walls.flatMap(wall => {
    const { x1, z1, x2, z2 } = wall
    const door = wall.openings.find(o => o.door)
    if (!door) return [{ x1, z1, x2, z2 }]
    const piece = (from: number, to: number): Wall => x1 === x2 ? { x1, x2, z1: from, z2: to } : { z1, z2, x1: from, x2: to }
    const [start, end] = x1 === x2 ? [z1, z2] : [x1, x2]
    // The sides stop short of the doorway by half a thickness, which is what a wall adds at its ends.
    const sides = [piece(start, door.from - THICKNESS / 2), piece(door.to + THICKNESS / 2, end)]
    if (doorOpen) return sides
    const x = (SHUTTER.x1 + SHUTTER.x2) / 2
    return [...sides, { x1: x, x2: x, z1: door.from, z2: door.to }]
  })
}

/** What stops a dart: walls around their openings, blocks, and the door while it is shut. */
export function dartBoxes(doorOpen: boolean): Box[] {
  const half = THICKNESS / 2
  const walls = LEVEL.walls.flatMap(({ x1, z1, x2, z2, openings }) => {
    const [start, end] = x1 === x2 ? [z1, z2] : [x1, x2]
    const piece = (from: number, to: number, y1: number, y2: number): Box =>
      x1 === x2 ? { x1: x1 - half, x2: x1 + half, z1: from, z2: to, y1, y2 } : { z1: z1 - half, z2: z1 + half, x1: from, x2: to, y1, y2 }
    const boxes: Box[] = []
    let at = start - half
    for (const o of openings.toSorted((a, b) => a.from - b.from)) {
      boxes.push(piece(at, o.from, OUTSIDE, WALL_TOP), piece(o.from, o.to, OUTSIDE, o.y1), piece(o.from, o.to, o.y2, WALL_TOP))
      at = o.to
    }
    return [...boxes, piece(at, end + half, OUTSIDE, WALL_TOP)]
  })
  return [...walls, ...LEVEL.blocks, ...doorOpen ? [] : [SHUTTER]]
}
