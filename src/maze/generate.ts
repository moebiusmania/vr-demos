export interface Vec2 { x: number; z: number }

/** true = there is a wall on that side of the cell. North is -z, east is +x. */
export interface Cell { n: boolean; e: boolean; s: boolean; w: boolean }

export interface Maze {
  width: number
  height: number
  /** cells[z][x] */
  cells: Cell[][]
}

/** Axis-aligned wall segment in metres. */
export interface Wall { x1: number; z1: number; x2: number; z2: number }

const STEPS: { side: keyof Cell; opposite: keyof Cell; dx: number; dz: number }[] = [
  { side: 'n', opposite: 's', dx: 0, dz: -1 },
  { side: 's', opposite: 'n', dx: 0, dz: 1 },
  { side: 'e', opposite: 'w', dx: 1, dz: 0 },
  { side: 'w', opposite: 'e', dx: -1, dz: 0 },
]

/** The cells you can walk to from (x, z). */
export function neighbours(maze: Maze, x: number, z: number): [number, number][] {
  return STEPS.filter(s => !maze.cells[z][x][s.side]).map(s => [x + s.dx, z + s.dz])
}

/** Corridors run at least this many cells before they turn, where there is room. */
const MIN_CORRIDOR = 4

/** Depth-first carving from (0, 0). Exactly one route joins any two cells. */
export function generateMaze(width: number, height: number, rng: () => number): Maze {
  const cells = Array.from({ length: height }, () =>
    Array.from({ length: width }, (): Cell => ({ n: true, e: true, s: true, w: true })))
  const visited = new Set([0])
  // Each cell with the step that led into it, and how many cells in a row went that way.
  const stack: { x: number; z: number; way?: (typeof STEPS)[number]; run: number }[] = [{ x: 0, z: 0, run: 0 }]

  while (stack.length) {
    const { x, z, way, run } = stack[stack.length - 1]
    const open = STEPS.filter(({ dx, dz }) => {
      const nx = x + dx, nz = z + dz
      return nx >= 0 && nz >= 0 && nx < width && nz < height && !visited.has(nz * width + nx)
    })
    if (!open.length) {
      stack.pop()
      continue
    }
    const next = way && run < MIN_CORRIDOR && open.includes(way) ? way : open[Math.floor(rng() * open.length)]
    const { side, opposite, dx, dz } = next
    cells[z][x][side] = false
    cells[z + dz][x + dx][opposite] = false
    visited.add((z + dz) * width + x + dx)
    stack.push({ x: x + dx, z: z + dz, way: next, run: next === way ? run + 1 : 1 })
  }
  return { width, height, cells }
}

/** Every standing wall once: north and west of each cell, plus the east and south borders. */
export function wallSegments(maze: Maze, cell: number): Wall[] {
  const walls: Wall[] = []
  maze.cells.forEach((row, z) => row.forEach((c, x) => {
    const x1 = x * cell, z1 = z * cell, x2 = x1 + cell, z2 = z1 + cell
    if (c.n) walls.push({ x1, z1, x2, z2: z1 })
    if (c.w) walls.push({ x1, z1, x2: x1, z2 })
    if (c.e && x === maze.width - 1) walls.push({ x1: x2, z1, x2, z2 })
    if (c.s && z === maze.height - 1) walls.push({ x1, z1: z2, x2, z2 })
  }))
  return walls
}

/** Yaw that faces an open passage out of cell (0, 0); yaw 0 looks along -z. */
export function startYaw(maze: Maze): number {
  return maze.cells[0][0].s ? -Math.PI / 2 : Math.PI
}
