import { neighbours, type Maze, type Vec2 } from './generate'

const EDGE = 1e-3 // keeps the eye clear of cell borders, where a passage has no width

/** > 0 when b lies counterclockwise of a. */
const cross = (a: Vec2, b: Vec2) => a.x * b.z - a.z * b.x

/**
 * The cells that can be seen, even partly, from a point in the maze, as z * width + x.
 * Looks through one passage after another, narrowing the view to what each one leaves open.
 * Passages count as wide as the cell, a little wider than they are, which leaves room for two eyes.
 */
export function cellsInSight(maze: Maze, cell: number, from: Vec2): Set<number> {
  const inside = (v: number, count: number) => {
    const index = Math.max(0, Math.min(count - 1, Math.floor(v / cell)))
    return { index, at: Math.max(index * cell + EDGE, Math.min(v, (index + 1) * cell - EDGE)) }
  }
  const x = inside(from.x, maze.width), z = inside(from.z, maze.height)
  const seen = new Set<number>()

  const visit = (cx: number, cz: number, cameFrom: number, right: Vec2 | null, left: Vec2 | null) => {
    seen.add(cz * maze.width + cx)
    for (const [nx, nz] of neighbours(maze, cx, cz)) {
      if (nz * maze.width + nx === cameFrom) continue
      // The two ends of the passage, seen from the eye.
      const px = Math.max(cx, nx) * cell - x.at, pz = Math.max(cz, nz) * cell - z.at
      let a: Vec2 = { x: px, z: pz }
      let b: Vec2 = nx === cx ? { x: px + cell, z: pz } : { x: px, z: pz + cell }
      if (cross(a, b) < 0) [a, b] = [b, a]
      if (right && cross(right, a) < 0) a = right
      if (left && cross(b, left) < 0) b = left
      if (cross(a, b) > 0) visit(nx, nz, cz * maze.width + cx, a, b)
    }
  }
  visit(x.index, z.index, -1, null, null)
  return seen
}
