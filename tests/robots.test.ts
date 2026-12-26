import { describe, expect, test } from 'bun:test'
import { blockAt, dartBoxes, groundAt, LEVEL, solidWalls, type Box } from '../src/robots/level'

const contains = (b: Box, x: number, y: number, z: number) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2 && z > b.z1 && z < b.z2

describe('the fort', () => {
  test('goes down from the start, and down again in the middle of the big room', () => {
    expect(groundAt(LEVEL.start.x, LEVEL.start.z)).toBe(0.45)
    expect(groundAt(0, -2.6)).toBeCloseTo(0.225)
    expect(groundAt(0, -8)).toBe(0)
    expect(groundAt(1, -20)).toBe(0)
    expect(groundAt(-3, -19)).toBe(-0.45)
    expect(groundAt(LEVEL.button.x + 0.5, LEVEL.button.z)).toBe(0)
    expect(groundAt(-8, -5)).toBe(-0.45) // the bedroom floor outside
  })
  test('has no hole: every edge of a floor is a wall or the next floor', () => {
    const walls = solidWalls(false)
    const walled = (x: number, z: number) => walls.some(w =>
      x > Math.min(w.x1, w.x2) - 0.11 && x < Math.max(w.x1, w.x2) + 0.11 && z > Math.min(w.z1, w.z2) - 0.11 && z < Math.max(w.z1, w.z2) + 0.11)
    const floored = (x: number, z: number) => LEVEL.floors.some(f => x > f.x1 && x < f.x2 && z > f.z1 && z < f.z2)
    const open: string[] = []
    for (const f of LEVEL.floors) {
      for (let x = f.x1 + 0.05; x < f.x2; x += 0.1) for (const z of [f.z1 - 0.05, f.z2 + 0.05]) if (!walled(x, z) && !floored(x, z)) open.push(`${f.name} ${x.toFixed(2)},${z}`)
      for (let z = f.z1 + 0.05; z < f.z2; z += 0.1) for (const x of [f.x1 - 0.05, f.x2 + 0.05]) if (!walled(x, z) && !floored(x, z)) open.push(`${f.name} ${x},${z.toFixed(2)}`)
    }
    expect(open).toEqual([])
  })
  test('only the doorway changes when the door opens', () => {
    const { x, z1, z2 } = LEVEL.door
    const across = (open: boolean) => solidWalls(open).filter(w => w.x1 === x && w.x2 === x && Math.min(w.z1, w.z2) < (z1 + z2) / 2 && Math.max(w.z1, w.z2) > (z1 + z2) / 2)
    expect(across(false).length).toBe(1)
    expect(across(true).length).toBe(0)
    expect(solidWalls(false).length - solidWalls(true).length).toBe(1)
  })
  test('darts fly through the gaps, and nothing else', () => {
    const boxes = dartBoxes(false)
    const at = (x: number, y: number, z: number) => boxes.some(b => contains(b, x, y, z))
    const wall = LEVEL.walls.find(w => w.openings.length === 3)!
    for (const gap of wall.openings) {
      const middle = (gap.from + gap.to) / 2
      expect(at(wall.x1, 1.3, middle)).toBe(false)
      expect(at(wall.x1, 0.3, middle)).toBe(true) // below
      expect(at(wall.x1, 2.3, middle)).toBe(true) // above
    }
    const [first, second] = wall.openings.toSorted((a, b) => a.from - b.from)
    expect(at(wall.x1, 1.3, (first.to + second.from) / 2)).toBe(true)
    const door = [LEVEL.door.x, 1, (LEVEL.door.z1 + LEVEL.door.z2) / 2] as const
    expect(at(...door)).toBe(true)
    expect(dartBoxes(true).some(b => contains(b, ...door))).toBe(false)
  })
  test('blocks are low enough to jump on, and stop darts', () => {
    expect(LEVEL.blocks.length).toBe(6)
    for (const b of LEVEL.blocks) {
      const x = (b.x1 + b.x2) / 2, z = (b.z1 + b.z2) / 2
      expect(blockAt(x, z)).toBe(0.4)
      expect(groundAt(x, z)).toBe(0) // the floor under it
      expect(dartBoxes(true).some(box => contains(box, x, 0.2, z))).toBe(true)
    }
    expect(blockAt(0, -4)).toBe(null)
  })
})
