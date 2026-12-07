import type { Vec2 } from './collision'
import type { Maze } from './generate'

/**
 * Cell centres, in world metres, of the unique route through a perfect maze from the
 * first cell (0, 0) to the last cell (width − 1, height − 1).
 */
export function solveMaze(maze: Maze, cellSize: number): Vec2[] {
  const key = (x: number, z: number) => z * maze.width + x
  const from = new Map<number, number>()
  const queue: [number, number][] = [[0, 0]]
  from.set(key(0, 0), -1)
  while (queue.length) {
    const [x, z] = queue.shift()!
    const c = maze.cells[z][x]
    const next: [boolean, number, number][] = [
      [c.n, x, z - 1], [c.s, x, z + 1], [c.e, x + 1, z], [c.w, x - 1, z],
    ]
    for (const [wall, nx, nz] of next) {
      if (!wall && !from.has(key(nx, nz))) { from.set(key(nx, nz), key(x, z)); queue.push([nx, nz]) }
    }
  }

  const path: Vec2[] = []
  for (let k = key(maze.width - 1, maze.height - 1); k !== -1; k = from.get(k)!) {
    path.push({ x: ((k % maze.width) + 0.5) * cellSize, z: (Math.floor(k / maze.width) + 0.5) * cellSize })
  }
  return path.reverse()
}
