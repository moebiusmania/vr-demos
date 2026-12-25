import { neighbours, type Maze, type Vec2 } from './generate'

/** Cell centres, in metres, along the only route from the first cell to the last. */
export function solveMaze(maze: Maze, cell: number): Vec2[] {
  const key = (x: number, z: number) => z * maze.width + x
  const cameFrom = new Map<number, number>([[key(0, 0), -1]])
  const queue: [number, number][] = [[0, 0]]
  for (const [x, z] of queue) {
    for (const [nx, nz] of neighbours(maze, x, z)) {
      if (cameFrom.has(key(nx, nz))) continue
      cameFrom.set(key(nx, nz), key(x, z))
      queue.push([nx, nz])
    }
  }

  const route: Vec2[] = []
  for (let k = key(maze.width - 1, maze.height - 1); k !== -1; k = cameFrom.get(k)!) {
    route.push({ x: ((k % maze.width) + 0.5) * cell, z: (Math.floor(k / maze.width) + 0.5) * cell })
  }
  return route.reverse()
}
