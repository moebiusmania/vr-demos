import { describe, expect, test } from 'bun:test'
import { moveWithCollision } from '../src/maze/collision'
import { generateMaze, neighbours, startYaw, wallSegments, type Maze } from '../src/maze/generate'
import { mulberry32 } from '../src/maze/rng'
import { cellsInSight } from '../src/maze/sight'
import { solveMaze } from '../src/maze/solve'
import { Autowalk, turnBetween } from '../src/maze/walker'

const SIZE = 10, CELL = 2
const maze = generateMaze(SIZE, SIZE, mulberry32(42))

describe('generateMaze', () => {
  test('is perfect: every cell reachable through exactly cells - 1 passages', () => {
    const seen = new Set(['0,0']), queue: [number, number][] = [[0, 0]]
    let passages = 0
    for (const [x, z] of queue) {
      for (const [nx, nz] of neighbours(maze, x, z)) {
        passages++
        if (!seen.has(`${nx},${nz}`)) { seen.add(`${nx},${nz}`); queue.push([nx, nz]) }
      }
    }
    expect(seen.size).toBe(SIZE * SIZE)
    expect(passages / 2).toBe(SIZE * SIZE - 1)
  })
  test('keeps the border closed and neighbours in agreement', () => {
    for (let i = 0; i < SIZE; i++) {
      expect(maze.cells[0][i].n && maze.cells[SIZE - 1][i].s && maze.cells[i][0].w && maze.cells[i][SIZE - 1].e).toBe(true)
      for (let j = 0; j < SIZE - 1; j++) {
        expect(maze.cells[i][j].e).toBe(maze.cells[i][j + 1].w)
        expect(maze.cells[j][i].s).toBe(maze.cells[j + 1][i].n)
      }
    }
  })
  test('corridors are long enough to look around before the next turn', () => {
    let cells = 0, corridors = 0
    for (let seed = 0; seed < 300; seed++) {
      const route = solveMaze(generateMaze(SIZE, SIZE, mulberry32(seed)), CELL)
      const turns = route.filter((p, i) => i > 1 && (p.x === route[i - 1].x) !== (route[i - 1].x === route[i - 2].x)).length
      cells += route.length - 1
      corridors += turns + 1
    }
    expect(cells / corridors).toBeGreaterThan(3)
  })
  test('the seed decides the maze', () => {
    expect(generateMaze(SIZE, SIZE, mulberry32(42))).toEqual(maze)
    expect(generateMaze(SIZE, SIZE, mulberry32(43))).not.toEqual(maze)
  })
})

describe('wallSegments', () => {
  const walls = wallSegments(maze, CELL)
  test('lists each standing wall once', () => {
    const inner = 2 * SIZE * (SIZE - 1) - (SIZE * SIZE - 1)
    expect(walls.length).toBe(inner + 4 * SIZE)
    expect(new Set(walls.map(w => JSON.stringify(w))).size).toBe(walls.length)
  })
  test('segments are axis-aligned, one cell long and inside the maze', () => {
    for (const w of walls) {
      expect(Math.abs(w.x2 - w.x1) + Math.abs(w.z2 - w.z1)).toBe(CELL)
      expect(w.x1 === w.x2 || w.z1 === w.z2).toBe(true)
      expect(Math.min(w.x1, w.z1)).toBeGreaterThanOrEqual(0)
      expect(Math.max(w.x2, w.z2)).toBeLessThanOrEqual(SIZE * CELL)
    }
  })
})

describe('startYaw', () => {
  const withSouth = (s: boolean): Maze => ({ width: 1, height: 1, cells: [[{ n: true, w: true, s, e: !s }]] })
  test('faces +z when south is open, +x otherwise', () => {
    expect(startYaw(withSouth(false))).toBeCloseTo(Math.PI)
    expect(startYaw(withSouth(true))).toBeCloseTo(-Math.PI / 2)
  })
})

describe('solveMaze', () => {
  const route = solveMaze(maze, CELL)
  test('runs from the first cell centre to the last, one open cell at a time', () => {
    expect(route[0]).toEqual({ x: 1, z: 1 })
    expect(route.at(-1)).toEqual({ x: 19, z: 19 })
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1], route[i]].map(p => [(p.x - 1) / CELL, (p.z - 1) / CELL])
      expect(neighbours(maze, a[0], a[1])).toContainEqual([b[0], b[1]])
    }
  })
})

describe('moveWithCollision', () => {
  const walls = [{ x1: 2, z1: 0, x2: 2, z2: 2 }]
  const R = 0.3, T = 0.2
  test('moves freely, stops at a wall and slides along it', () => {
    expect(moveWithCollision({ x: 1, z: 1 }, { x: 0.1, z: 0 }, walls, R, T)).toEqual({ x: 1.1, z: 1 })
    const slid = moveWithCollision({ x: 1.55, z: 1 }, { x: 0.1, z: 0.1 }, walls, R, T)
    expect(slid.x).toBe(1.55)
    expect(slid.z).toBeCloseTo(1.1)
  })
  test('never passes through at the largest step the app takes', () => {
    let p = { x: 1, z: 1 }
    for (let i = 0; i < 20; i++) p = moveWithCollision(p, { x: 0.2, z: 0 }, walls, R, T)
    expect(p.x).toBeLessThan(2 - T / 2 - R + 1e-9)
  })
})

describe('cellsInSight', () => {
  /** Walk a ray through the maze in tiny steps until a wall stops it. */
  function lookAlong(m: Maze, from: { x: number; z: number }, angle: number, hit: Set<number>) {
    let cx = Math.floor(from.x / CELL), cz = Math.floor(from.z / CELL)
    for (let d = 0; ; d += 0.01) {
      const nx = Math.floor((from.x + Math.cos(angle) * d) / CELL), nz = Math.floor((from.z + Math.sin(angle) * d) / CELL)
      if (nx !== cx && nz !== cz) return // slipped exactly through a corner
      if ((nx !== cx || nz !== cz) && !neighbours(m, cx, cz).some(([x, z]) => x === nx && z === nz)) return
      ;[cx, cz] = [nx, nz]
      hit.add(cz * m.width + cx)
    }
  }
  test('finds everything that rays from the eye can reach, and little else', () => {
    const rng = mulberry32(5)
    let extra = 0, total = 0
    for (let i = 0; i < 40; i++) {
      const m = generateMaze(SIZE, SIZE, mulberry32(i))
      const from = { x: 0.3 + rng() * (SIZE * CELL - 0.6), z: 0.3 + rng() * (SIZE * CELL - 0.6) }
      const reached = new Set<number>()
      for (let a = 0; a < 720; a++) lookAlong(m, from, (a / 720) * 2 * Math.PI, reached)
      const seen = cellsInSight(m, CELL, from)
      for (const cell of reached) expect(seen).toContain(cell)
      extra += [...seen].filter(c => !reached.has(c)).length
      total += seen.size
    }
    expect(extra / total).toBeLessThan(0.05)
  })
  test('works while standing exactly on a cell border', () => {
    for (const [nx, nz] of neighbours(maze, 0, 0)) {
      const seen = cellsInSight(maze, CELL, { x: 1 + nx, z: 1 + nz })
      expect(seen).toContain(0)
      expect(seen).toContain(nz * SIZE + nx)
    }
  })
})

describe('Autowalk', () => {
  test('turnBetween takes the short way round', () => {
    expect(turnBetween(3, -3)).toBeCloseTo(2 * Math.PI - 6)
    expect(turnBetween(0, Math.PI)).toBeCloseTo(Math.PI)
    expect(turnBetween(0.5, 0.2)).toBeCloseTo(-0.3)
  })
  test('reaches the goal without touching a wall', () => {
    const walls = wallSegments(maze, CELL), route = solveMaze(maze, CELL)
    const walker = new Autowalk(route, 2, Math.PI)
    let pose = { x: 1, z: 1, yaw: startYaw(maze) }
    for (let i = 0; i < 60 * 300; i++) {
      const next = walker.step(pose, 1 / 60)
      const delta = { x: next.x - pose.x, z: next.z - pose.z }
      const free = moveWithCollision(pose, delta, walls, 0.3, 0.2)
      expect(free.x).toBeCloseTo(next.x)
      expect(free.z).toBeCloseTo(next.z)
      pose = next
      if (Math.hypot(pose.x - 19, pose.z - 19) < 0.8) return
    }
    throw new Error('never arrived')
  })
})
