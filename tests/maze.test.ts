import { describe, expect, test } from 'bun:test'
import { mulberry32 } from '../src/maze/rng'
import { generateMaze, wallSegments, type Maze } from '../src/maze/generate'
import { solveMaze } from '../src/maze/solve'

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

import { moveWithCollision } from '../src/maze/collision'
import { readInput, toWorldDelta } from '../src/maze/input'

describe('moveWithCollision', () => {
  // Single wall along x = 2, from z = 0 to z = 2.
  const walls = [{ x1: 2, z1: 0, x2: 2, z2: 2 }]
  const R = 0.3, T = 0.2

  test('free move passes through', () => {
    expect(moveWithCollision({ x: 1, z: 1 }, { x: 0.1, z: 0 }, walls, R, T)).toEqual({ x: 1.1, z: 1 })
  })
  test('blocked moving straight into wall', () => {
    const p = moveWithCollision({ x: 1.55, z: 1 }, { x: 0.1, z: 0 }, walls, R, T)
    expect(p.x).toBe(1.55)
  })
  test('slides along wall on diagonal input', () => {
    const p = moveWithCollision({ x: 1.55, z: 1 }, { x: 0.1, z: 0.1 }, walls, R, T)
    expect(p.x).toBe(1.55)
    expect(p.z).toBeCloseTo(1.1)
  })
  test('no tunnelling with max step (2 m/s × 0.1 s) repeated', () => {
    let p = { x: 1, z: 1 }
    for (let i = 0; i < 20; i++) p = moveWithCollision(p, { x: 0.2, z: 0 }, walls, R, T)
    expect(p.x).toBeLessThan(2 - T / 2 - R + 1e-9)
  })
})

describe('readInput', () => {
  const none: (null)[] = []
  test('W forward, S back, A/D strafe, arrows too', () => {
    expect(readInput(new Set(['KeyW']), none, 0.15)).toEqual({ strafe: 0, forward: 1 })
    expect(readInput(new Set(['ArrowDown']), none, 0.15)).toEqual({ strafe: 0, forward: -1 })
    expect(readInput(new Set(['KeyA']), none, 0.15)).toEqual({ strafe: -1, forward: 0 })
    expect(readInput(new Set(['ArrowRight']), none, 0.15)).toEqual({ strafe: 1, forward: 0 })
  })
  test('diagonal W+D has magnitude ≤ 1', () => {
    const { strafe, forward } = readInput(new Set(['KeyW', 'KeyD']), none, 0.15)
    expect(Math.hypot(strafe, forward)).toBeCloseTo(1)
  })
  test('stick within deadzone → zero', () => {
    expect(readInput(new Set(), [{ connected: true, axes: [0.1, -0.05] }], 0.15)).toEqual({ strafe: 0, forward: 0 })
  })
  test('stick up = forward; null and disconnected pads ignored', () => {
    const r = readInput(new Set(), [null, { connected: false, axes: [1, 0] }, { connected: true, axes: [0, -1] }], 0.15)
    expect(r.strafe).toBeCloseTo(0)
    expect(r.forward).toBeCloseTo(1)
  })
})

describe('toWorldDelta', () => {
  test('yaw 0 forward → −Z', () => {
    const d = toWorldDelta({ strafe: 0, forward: 1 }, 0, 2, 0.5)
    expect(d.x).toBeCloseTo(0); expect(d.z).toBeCloseTo(-1)
  })
  test('yaw π/2 forward → −X; strafe right → −Z', () => {
    const f = toWorldDelta({ strafe: 0, forward: 1 }, Math.PI / 2, 2, 0.5)
    expect(f.x).toBeCloseTo(-1); expect(f.z).toBeCloseTo(0)
    const s = toWorldDelta({ strafe: 1, forward: 0 }, Math.PI / 2, 2, 0.5)
    expect(s.x).toBeCloseTo(0); expect(s.z).toBeCloseTo(-1)
  })
})

import { startYaw } from '../src/maze/generate'

describe('startYaw', () => {
  const open = (s: boolean, e: boolean): Maze => ({
    width: 2, height: 2,
    cells: [[{ n: true, w: true, s, e }, { n: true, w: !e, s: true, e: true }], [{ n: !s, w: true, s: true, e: true }, { n: true, w: true, s: true, e: true }]],
  })
  test('faces +Z (yaw π) when the south passage is open', () => {
    expect(startYaw(open(false, true))).toBeCloseTo(Math.PI)
  })
  test('faces +X (yaw −π/2) when only east is open', () => {
    expect(startYaw(open(true, false))).toBeCloseTo(-Math.PI / 2)
  })
})

describe('solveMaze', () => {
  const cell = 2
  const maze = generateMaze(W, H, mulberry32(7))
  const path = solveMaze(maze, cell)

  test('runs from first to last cell centre', () => {
    expect(path[0]).toEqual({ x: cell / 2, z: cell / 2 })
    expect(path.at(-1)).toEqual({ x: (W - 0.5) * cell, z: (H - 0.5) * cell })
  })

  test('moves one open cell at a time', () => {
    const walls = wallSegments(maze, cell)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBe(cell)
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
      const blocked = walls.some(w => Math.min(w.x1, w.x2) <= mid.x && mid.x <= Math.max(w.x1, w.x2)
        && Math.min(w.z1, w.z2) <= mid.z && mid.z <= Math.max(w.z1, w.z2))
      expect(blocked).toBe(false)
    }
  })
})
