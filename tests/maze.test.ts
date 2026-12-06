import { describe, expect, test } from 'bun:test'
import { mulberry32 } from '../src/maze/rng'
import { generateMaze, wallSegments, type Maze } from '../src/maze/generate'

const W = 10
const H = 10

function reachable(maze: Maze): number {
  const seen = new Set<string>(['0,0'])
  const queue: [number, number][] = [[0, 0]]
  while (queue.length) {
    const [x, z] = queue.shift()!
    const c = maze.cells[z][x]
    const next: [boolean, number, number][] = [
      [c.n, x, z - 1], [c.s, x, z + 1], [c.e, x + 1, z], [c.w, x - 1, z],
    ]
    for (const [wall, nx, nz] of next) {
      const key = `${nx},${nz}`
      if (!wall && !seen.has(key)) { seen.add(key); queue.push([nx, nz]) }
    }
  }
  return seen.size
}

function openPassages(maze: Maze): number {
  let n = 0
  for (let z = 0; z < maze.height; z++)
    for (let x = 0; x < maze.width; x++) {
      if (!maze.cells[z][x].e) n++
      if (!maze.cells[z][x].s) n++
    }
  return n
}

describe('generateMaze', () => {
  const maze = generateMaze(W, H, mulberry32(42))

  test('every cell reachable', () => {
    expect(reachable(maze)).toBe(W * H)
  })
  test('perfect maze: passages = cells - 1', () => {
    expect(openPassages(maze)).toBe(W * H - 1)
  })
  test('outer border closed', () => {
    for (let x = 0; x < W; x++) {
      expect(maze.cells[0][x].n).toBe(true)
      expect(maze.cells[H - 1][x].s).toBe(true)
    }
    for (let z = 0; z < H; z++) {
      expect(maze.cells[z][0].w).toBe(true)
      expect(maze.cells[z][W - 1].e).toBe(true)
    }
  })
  test('neighbour walls agree', () => {
    for (let z = 0; z < H; z++)
      for (let x = 0; x < W - 1; x++) expect(maze.cells[z][x].e).toBe(maze.cells[z][x + 1].w)
  })
  test('same seed → same maze, different seed → different', () => {
    expect(generateMaze(W, H, mulberry32(42))).toEqual(maze)
    expect(generateMaze(W, H, mulberry32(43))).not.toEqual(maze)
  })
})

describe('wallSegments', () => {
  test('one segment per closed wall, shared walls once', () => {
    const maze = generateMaze(W, H, mulberry32(7))
    const internalClosed = (W - 1) * H + W * (H - 1) - (W * H - 1)
    const border = 2 * W + 2 * H
    expect(wallSegments(maze, 2).length).toBe(internalClosed + border)
  })
  test('segments are axis-aligned, cell-sized, inside bounds', () => {
    for (const s of wallSegments(generateMaze(W, H, mulberry32(7)), 2)) {
      expect(s.x1 === s.x2 || s.z1 === s.z2).toBe(true)
      expect(Math.abs(s.x2 - s.x1) + Math.abs(s.z2 - s.z1)).toBe(2)
      for (const v of [s.x1, s.x2, s.z1, s.z2]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(20) }
    }
  })
})
