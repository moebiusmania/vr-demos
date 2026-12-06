export interface CellWalls { n: boolean; e: boolean; s: boolean; w: boolean }

export interface Maze {
  width: number
  height: number
  /** cells[z][x]; true = wall present on that side. */
  cells: CellWalls[][]
}

/** Axis-aligned wall segment in world metres. */
export interface Wall { x1: number; z1: number; x2: number; z2: number }

type Side = keyof CellWalls
const STEPS: [Side, Side, number, number][] = [
  ['n', 's', 0, -1], ['s', 'n', 0, 1], ['e', 'w', 1, 0], ['w', 'e', -1, 0],
]

/** Perfect maze via iterative recursive backtracker, starting at (0, 0). */
export function generateMaze(width: number, height: number, rng: () => number): Maze {
  const cells = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ n: true, e: true, s: true, w: true })))
  const visited = cells.map(row => row.map(() => false))
  const stack: [number, number][] = [[0, 0]]
  visited[0][0] = true

  while (stack.length) {
    const [x, z] = stack[stack.length - 1]
    const options = STEPS.filter(([, , dx, dz]) => {
      const nx = x + dx, nz = z + dz
      return nx >= 0 && nz >= 0 && nx < width && nz < height && !visited[nz][nx]
    })
    if (!options.length) { stack.pop(); continue }
    const [side, opposite, dx, dz] = options[Math.floor(rng() * options.length)]
    cells[z][x][side] = false
    cells[z + dz][x + dx][opposite] = false
    visited[z + dz][x + dx] = true
    stack.push([x + dx, z + dz])
  }
  return { width, height, cells }
}

/** Closed walls as segments; each shared wall once (north + west of every cell, plus east/south borders). */
export function wallSegments(maze: Maze, cellSize: number): Wall[] {
  const walls: Wall[] = []
  for (let z = 0; z < maze.height; z++) {
    for (let x = 0; x < maze.width; x++) {
      const c = maze.cells[z][x]
      const x0 = x * cellSize, z0 = z * cellSize, x1 = x0 + cellSize, z1 = z0 + cellSize
      if (c.n) walls.push({ x1: x0, z1: z0, x2: x1, z2: z0 })
      if (c.w) walls.push({ x1: x0, z1: z0, x2: x0, z2: z1 })
      if (c.e && x === maze.width - 1) walls.push({ x1: x1, z1: z0, x2: x1, z2: z1 })
      if (c.s && z === maze.height - 1) walls.push({ x1: x0, z1: z1, x2: x1, z2: z1 })
    }
  }
  return walls
}

/** Yaw (A-Frame convention, forward = −Z at 0) that faces an open passage out of cell (0, 0). */
export function startYaw(maze: Maze): number {
  return maze.cells[0][0].s ? -Math.PI / 2 : Math.PI
}
